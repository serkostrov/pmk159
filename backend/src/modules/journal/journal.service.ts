import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  ActDto,
  JournalDto,
  JournalGrouping,
  RegistryDto,
  RegistryRowDto,
} from '../../contracts/index.js';
import {
  actDate,
  actSpan,
  buildJournalGroups,
  formatDateRu,
  upperFirst,
} from '../../core/index.js';
import { ActsService } from '../acts/acts.service.js';
import { journalWorkbook, registryWorkbook } from './journal.xlsx.js';

type JournalFile = { buffer: Buffer; fileName: string };

const sourceOf = (act: ActDto) => ({
  id: act.id,
  number: act.number,
  works: act.works,
  startDate: act.startDate,
  endDate: act.endDate,
  order: act.order,
});

const contractText = (object: {
  contractType: string;
  contractNumber: string | null;
  contractDate: Date | null;
}): string =>
  [
    object.contractType,
    object.contractNumber ? `№ ${object.contractNumber}` : '',
    object.contractDate
      ? `от ${formatDateRu(object.contractDate.toISOString().slice(0, 10))}г`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

@Injectable()
export class JournalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly acts: ActsService,
  ) {}

  async journal(importId: string, grouping: JournalGrouping = 'day'): Promise<JournalDto> {
    const importRow = await this.load(importId);
    const acts = await this.acts.list(importId);
    const object = importRow.object;
    const contractor = object?.representatives.find((item) => item.role === 'contractor');
    const representative =
      contractor?.representative.signatureText || contractor?.representative.fullName || '';
    const warning = !object
      ? 'Импорт не привязан к объекту: шапка журнала пустая.'
      : !contractor
        ? 'В карточке объекта не назначен представитель «Лицо, выполнившее работы».'
        : null;
    const groups = buildJournalGroups(acts.map(sourceOf), grouping);
    const withoutDate = acts.filter((act) => !actSpan(act)).length;

    return {
      importId,
      grouping,
      objectName: object?.name ?? null,
      representative,
      warning,
      rows: groups.map((group, index) => ({
        number: index + 1,
        date: group.date,
        dateTo: group.dateTo,
        dateLabel:
          group.dateTo && group.dateTo !== group.date
            ? `${formatDateRu(group.date)}–${formatDateRu(group.dateTo)}`
            : formatDateRu(group.date),
        works: group.works,
        actNumbers: group.actNumbers,
        actCount: group.actCount,
      })),
      actsCount: acts.length,
      withoutDate,
    };
  }

  async registry(importId: string): Promise<RegistryDto> {
    const importRow = await this.load(importId);
    const acts = await this.acts.list(importId);
    const object = importRow.object;
    const contractor = object?.contractor ?? null;
    const sro = contractor?.sro ?? '';
    const warnings: string[] = [];
    if (!object) warnings.push('Импорт не привязан к объекту: шапка реестра пустая.');
    if (object && !contractor) warnings.push('В карточке объекта не указан исполнитель работ.');
    if (object && contractor && !sro) warnings.push('У исполнителя не заполнено СРО.');
    if (object && (!object.contractNumber || !object.contractDate)) {
      warnings.push('В карточке объекта не заполнены номер и дата договора.');
    }
    const withoutDate = acts.filter((act) => !actDate(act)).length;
    if (withoutDate) {
      warnings.push(`Без даты ${withoutDate} актов: в реестре дата не подставится.`);
    }

    const rows: RegistryRowDto[] = [];
    if (sro) {
      rows.push({
        number: 1,
        kind: 'sro',
        name: sro,
        copies: 1,
        sheets: 3,
        actId: null,
        actNumber: null,
        actDate: null,
        works: null,
      });
    }
    for (const act of acts) {
      // Дата — та же, что в шапке Word: окончание работ. Экземпляр в реестре один, как у заказчика
      const date = actDate(act);
      const works = upperFirst(act.works.trim());
      const name = `АОСР №${act.number}${date ? ` от ${formatDateRu(date)}г` : ''} на ${works}`;
      rows.push({
        number: rows.length + 1,
        kind: 'act',
        name,
        copies: 1,
        sheets: 1,
        actId: act.id,
        actNumber: act.number,
        actDate: date,
        works,
      });
    }

    return {
      importId,
      objectName: object?.name ?? null,
      objectAddress: object?.address ?? null,
      contractorName: contractor?.name ?? '',
      contract: object ? contractText(object) : '',
      sro,
      rows,
      actsCount: acts.length,
      warnings,
    };
  }

  async journalExport(importId: string, grouping: JournalGrouping): Promise<JournalFile> {
    const data = await this.journal(importId, grouping);
    return {
      buffer: await journalWorkbook(data),
      fileName: `Журнал работ (${grouping === 'day' ? 'по дням' : 'по актам'}).xlsx`,
    };
  }

  async registryExport(importId: string): Promise<JournalFile> {
    const data = await this.registry(importId);
    return { buffer: await registryWorkbook(data), fileName: 'Реестр ИД.xlsx' };
  }

  private async load(importId: string) {
    const row = await this.prisma.import.findUnique({
      where: { id: importId },
      include: {
        object: {
          include: {
            contractor: true,
            representatives: {
              include: { representative: true },
            },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Импорт не найден');
    return row;
  }
}
