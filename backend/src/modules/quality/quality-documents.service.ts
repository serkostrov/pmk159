import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { decodeUploadName } from '../../common/files/file-name.js';
import { FilesService } from '../../common/files/files.service.js';
import {
  contains,
  expiryBounds,
  nullsLast,
  orderBy,
  pageArgs,
  paged,
  words,
} from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  type ActMaterialDto,
  type ImportQualityReport,
  type Page,
  PDF_MAX_BYTES,
  type QualityApply,
  type QualityApplyResult,
  type QualityDocumentDto,
  type QualityDocumentInput,
  type QualityListQuery,
  type QualityValidity,
} from '../../contracts/index.js';
import { findQualityCandidates, qualityDocumentLabel } from '../../core/index.js';
import type { Prisma, QualityDocument } from '../../generated/prisma/client.js';

const isoDate = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
const dbDate = (value: string | null | undefined) =>
  value === null ? null : value ? new Date(`${value}T00:00:00.000Z`) : undefined;

const toDto = (row: QualityDocument): QualityDocumentDto => ({
  id: row.id,
  name: row.name,
  keywords: row.keywords,
  actText: row.actText,
  kind: row.kind as QualityDocumentDto['kind'],
  number: row.number,
  documentDate: isoDate(row.documentDate),
  validUntil: isoDate(row.validUntil),
  note: row.note,
  pdfFileName: row.pdfFileName,
  pdfSize: row.pdfSize,
  hasPdf: Boolean(row.pdfFileKey),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Срок действия на сегодня; «истекает» — в ближайшие 30 дней. */
function validityWhere(validity: QualityValidity): Prisma.QualityDocumentWhereInput {
  const { today, soon } = expiryBounds();
  switch (validity) {
    case 'unlimited':
      return { validUntil: null };
    case 'expired':
      return { validUntil: { lt: today } };
    case 'expiring':
      return { validUntil: { gte: today, lte: soon } };
    case 'valid':
      return { OR: [{ validUntil: null }, { validUntil: { gte: today } }] };
  }
}

@Injectable()
export class QualityDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  async list(): Promise<QualityDocumentDto[]> {
    const rows = await this.prisma.qualityDocument.findMany({ orderBy: { name: 'asc' } });
    return rows.map(toDto);
  }

  /** Страница справочника: поиск по названию, номеру, тексту для акта, примечанию и ключевым словам. */
  async page(query: QualityListQuery): Promise<Page<QualityDocumentDto>> {
    const where: Prisma.QualityDocumentWhereInput = {
      kind: query.kind,
      pdfFileKey: query.pdf === 'with' ? { not: null } : query.pdf === 'without' ? null : undefined,
      AND: [
        ...words(query.q).map((w) => ({
          OR: [
            { name: contains(w) },
            { number: contains(w) },
            { actText: contains(w) },
            { note: contains(w) },
            { keywords: { has: w.toLowerCase() } },
          ],
        })),
        ...(query.validity ? [validityWhere(query.validity)] : []),
      ],
    };
    const sort = query.sort ?? 'name';
    const dir = query.dir ?? (sort === 'updatedAt' ? 'desc' : 'asc');
    const order: Prisma.QualityDocumentOrderByWithRelationInput =
      sort === 'number' || sort === 'validUntil' ? { [sort]: nullsLast(dir) } : { [sort]: dir };
    return paged(
      query,
      this.prisma.qualityDocument.count({ where }),
      this.prisma.qualityDocument.findMany({
        where,
        orderBy: orderBy(order, dir) as Prisma.QualityDocumentOrderByWithRelationInput[],
        ...pageArgs(query),
      }),
      toDto,
    );
  }

  async create(input: QualityDocumentInput): Promise<QualityDocumentDto> {
    const row = await this.prisma.qualityDocument.create({
      data: {
        name: input.name,
        keywords: input.keywords,
        actText: input.actText ?? null,
        kind: input.kind,
        number: input.number ?? null,
        documentDate: dbDate(input.documentDate),
        validUntil: dbDate(input.validUntil),
        note: input.note ?? null,
      },
    });
    return toDto(row);
  }

  async update(id: string, input: QualityDocumentInput): Promise<QualityDocumentDto> {
    await this.ensureExists(id);
    const row = await this.prisma.qualityDocument.update({
      where: { id },
      data: {
        name: input.name,
        keywords: input.keywords,
        actText: input.actText ?? null,
        kind: input.kind,
        number: input.number ?? null,
        documentDate: dbDate(input.documentDate),
        validUntil: dbDate(input.validUntil),
        note: input.note ?? null,
      },
    });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.prisma.qualityDocument.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Документ качества не найден');
    await this.prisma.qualityDocument.delete({ where: { id } });
    if (row.pdfFileKey) await this.files.remove(row.pdfFileKey).catch(() => undefined);
  }

  async attachPdf(id: string, file: Express.Multer.File | undefined): Promise<QualityDocumentDto> {
    const row = await this.prisma.qualityDocument.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Документ качества не найден');
    if (!file) throw new BadRequestException('Нет файла PDF');
    if (file.size > PDF_MAX_BYTES) throw new BadRequestException('PDF больше 10 МБ');
    const signature = file.buffer.subarray(0, 5).toString('latin1');
    if (signature !== '%PDF-') throw new BadRequestException('Нужен файл PDF');
    const pdfFileKey = await this.files.save('quality', file.buffer);
    const updated = await this.prisma.qualityDocument.update({
      where: { id },
      data: {
        pdfFileKey,
        pdfFileName: decodeUploadName(file.originalname).slice(0, 300),
        pdfMime: 'application/pdf',
        pdfSize: file.size,
      },
    });
    if (row.pdfFileKey) await this.files.remove(row.pdfFileKey).catch(() => undefined);
    return toDto(updated);
  }

  async readPdf(id: string) {
    const row = await this.prisma.qualityDocument.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Документ качества не найден');
    if (!row.pdfFileKey) throw new NotFoundException('У документа нет PDF');
    return {
      fileName: row.pdfFileName ?? `document-${id}.pdf`,
      body: await this.files.read(row.pdfFileKey),
    };
  }

  /** Материалы импорта, кандидаты и документы — для экрана применения. */
  async importReport(importId: string): Promise<ImportQualityReport> {
    const [acts, rows] = await Promise.all([
      this.prisma.act.findMany({
        where: { importId },
        select: { materials: true, exportedAt: true },
      }),
      this.prisma.qualityDocument.findMany({ orderBy: { name: 'asc' } }),
    ]);
    const documents = rows.map(toDto);
    const byName = new Map<string, { actsCount: number; exportedCount: number }>();
    for (const act of acts) {
      const seen = new Set<string>();
      for (const material of act.materials as ActMaterialDto[]) {
        if (seen.has(material.name)) continue;
        seen.add(material.name);
        const current = byName.get(material.name) ?? { actsCount: 0, exportedCount: 0 };
        current.actsCount++;
        if (act.exportedAt) current.exportedCount++;
        byName.set(material.name, current);
      }
    }
    const materials = [...byName.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'ru'))
      .map(([name, counts]) => ({
        name,
        ...counts,
        candidates: findQualityCandidates(name, documents).map((candidate) => candidate.document),
      }));
    return {
      importId,
      materials,
      documents,
      missing: materials.filter((material) => material.candidates.length === 0).length,
    };
  }

  /**
   * Применение документов к актам. Выгруженные акты не трогаем и честно считаем,
   * сколько пропущено. Материалы ищутся по исходному имени, а не по тексту документа.
   */
  async apply(importId: string, body: QualityApply): Promise<QualityApplyResult> {
    const acts = await this.prisma.act.findMany({
      where: { importId },
      orderBy: [{ order: 'asc' }, { number: 'asc' }],
    });
    const ids = [
      ...new Set(body.items.map((item) => item.documentId).filter((id): id is string => !!id)),
    ];
    const documents = await this.prisma.qualityDocument.findMany({
      where: { id: { in: ids } },
    });
    const byId = new Map(documents.map((document) => [document.id, document]));
    if (documents.length !== ids.length) {
      throw new BadRequestException('Документ качества не найден');
    }

    const items = new Map(body.items.map((item) => [item.name, item.documentId]));
    const found = new Set<string>();
    let updatedActs = 0;
    let skippedExported = 0;
    let materialsUpdated = 0;
    const updates: { id: string; materials: ActMaterialDto[] }[] = [];

    for (const act of acts) {
      const materials = act.materials as ActMaterialDto[];
      let changed = false;
      const next = materials.map((material) => {
        if (!items.has(material.name)) return material;
        found.add(material.name);
        if (act.exportedAt) return material;
        const documentId = items.get(material.name) ?? null;
        if (!documentId) {
          if (material.qualityDocumentId === undefined && material.qualityText === undefined) {
            return material;
          }
          materialsUpdated++;
          changed = true;
          const { qualityDocumentId: _id, qualityText: _text, ...rest } = material;
          return rest;
        }
        const document = byId.get(documentId);
        if (!document) return material;
        const qualityText =
          document.actText?.trim() ||
          `${material.name} (${qualityDocumentLabel({
            kind: document.kind,
            number: document.number,
            date: isoDate(document.documentDate),
          })})`;
        if (material.qualityDocumentId === documentId && material.qualityText === qualityText) {
          return material;
        }
        materialsUpdated++;
        changed = true;
        return { ...material, qualityDocumentId: documentId, qualityText };
      });
      // Пропущенный выгруженный акт — только тот, где есть выбранные материалы
      if (act.exportedAt && materials.some((material) => items.has(material.name))) {
        skippedExported++;
      }
      if (changed) {
        updatedActs++;
        updates.push({ id: act.id, materials: next });
      }
    }
    // Одной транзакцией: при сбое посередине не остаётся наполовину применённых документов
    if (updates.length) {
      await this.prisma.$transaction(
        updates.map((update) =>
          this.prisma.act.update({
            where: { id: update.id },
            data: { materials: update.materials },
          }),
        ),
      );
    }

    return {
      updatedActs,
      skippedExported,
      materialsUpdated,
      notFound: [...items.keys()].filter((name) => !found.has(name)),
    };
  }

  private async ensureExists(id: string) {
    const row = await this.prisma.qualityDocument.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Документ качества не найден');
  }
}
