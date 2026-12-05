import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { audit } from '../../common/audit/audit.context.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { ActMaterialDto, ActUpdate } from '../../contracts/index.js';
import { activeDocument, documentLabel, formatDateRu, materialsText } from '../../core/index.js';
import type {
  Act,
  ConstructionObject,
  Organization,
  Representative,
  RepresentativeDocument,
} from '../../generated/prisma/client.js';
import { TemplatesService } from './templates.service.js';

type RepRow = {
  role: string;
  representative: Representative & { documents: RepresentativeDocument[] };
};

type ObjectRow = ConstructionObject & {
  customer: Organization | null;
  generalContractor: Organization | null;
  contractor: Organization | null;
  designer: Organization | null;
  representatives: RepRow[];
};

export type ExportFile = { buffer: Buffer; fileName: string };

const objectInclude = {
  customer: true,
  generalContractor: true,
  contractor: true,
  designer: true,
  representatives: {
    include: { representative: { include: { documents: true } } },
  },
} as const;

const isoDate = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

const ruDate = (value: Date | null) => formatDateRu(isoDate(value));

const sanitize = (value: string) =>
  value
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/** «СРО: …», если в тексте СРО ещё не назван — иначе выходило «СРО: СРО: …». */
const sroText = (sro: string | null) => {
  const text = sro?.trim();
  if (!text) return '';
  return /^(а?сро(?=[\s:.,«"]|$)|саморегулир)/i.test(text) ? text : `СРО: ${text}`;
};

/** Телефон как в шаблоне заказчика: «тел./факс (843) …», если подписи ещё нет. */
const phoneText = (phone: string | null) => {
  const text = phone?.trim();
  if (!text) return '';
  return /[а-яa-z]/i.test(text) ? text : `тел./факс ${text}`;
};

const orgText = (org: Organization | null, institutionType?: string | null) => {
  if (!org) return '';
  const name =
    institutionType && !org.name.toLowerCase().startsWith(institutionType.toLowerCase())
      ? `${institutionType} ${org.name}`
      : org.name;
  return [
    name,
    org.inn ? `ИНН ${org.inn}` : '',
    org.ogrn ? `ОГРН ${org.ogrn}` : '',
    org.address ?? '',
    sroText(org.sro),
    phoneText(org.phone),
  ]
    .filter(Boolean)
    .join(', ');
};

@Injectable()
export class ExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly templates: TemplatesService,
  ) {}

  /**
   * Один акт. `draft` — несохранённые правки из формы: предпросмотр показывает документ
   * таким, каким он станет после «Сохранить», ничего не записывая в базу.
   */
  async single(
    importId: string,
    actId: string,
    mark = true,
    draft?: ActUpdate,
  ): Promise<ExportFile> {
    const { acts, object } = await this.load(importId, [actId]);
    const saved = acts[0];
    if (!saved) throw new NotFoundException('Акт не найден в этом импорте');
    const act = draft ? withDraft(saved, draft) : saved;
    const template = await this.templates.buffer();
    const buffer = this.render(template, this.dataOf(act, object));
    if (mark) {
      await this.markExported([act.id]);
      const ctx = audit();
      if (ctx) {
        ctx.summary = `Выгружен акт №${act.number}`;
        ctx.changes = { numbers: [act.number as unknown] };
        ctx.importId = importId;
        ctx.entityId = act.id;
      }
    }
    return { buffer, fileName: `${this.fileBase(act)}.docx` };
  }

  async package(
    importId: string,
    actIds: string[] | undefined,
    combined: boolean,
  ): Promise<ExportFile> {
    const { acts, object } = await this.load(importId, actIds);
    if (!acts.length) throw new BadRequestException('Нет актов для выгрузки');
    const template = await this.templates.buffer();
    const rendered = acts.map((act) => ({
      act,
      buffer: this.render(template, this.dataOf(act, object)),
    }));

    const zip = new PizZip();
    const used = new Set<string>();
    for (const item of rendered) {
      let name = `${this.fileBase(item.act)}.docx`;
      let n = 2;
      while (used.has(name)) name = `${this.fileBase(item.act)} (${n++}).docx`;
      used.add(name);
      zip.file(name, item.buffer);
    }
    if (combined && rendered.length > 1) {
      zip.file('АОСР — общий документ.docx', mergeDocxBodies(rendered.map((item) => item.buffer)));
    }
    await this.markExported(acts.map((act) => act.id));
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Выгружены акты: №${acts.map((a) => a.number).join(', ')}`;
      ctx.changes = { numbers: acts.map((a) => a.number as unknown) };
      ctx.importId = importId;
    }
    return {
      buffer: zip.generate({ type: 'nodebuffer' }) as Buffer,
      fileName: `АОСР_${acts.length}_актов.zip`,
    };
  }

  private async load(importId: string, actIds?: string[]) {
    const [importRow, acts] = await Promise.all([
      this.prisma.import.findUnique({
        where: { id: importId },
        include: { object: { include: objectInclude } },
      }),
      this.prisma.act.findMany({
        where: {
          importId,
          ...(actIds?.length ? { id: { in: [...new Set(actIds)] } } : {}),
        },
        orderBy: [{ order: 'asc' }, { number: 'asc' }],
      }),
    ]);
    if (!importRow) throw new NotFoundException('Импорт не найден');
    return { acts, object: importRow.object as ObjectRow | null };
  }

  private render(template: Buffer, data: Record<string, string>): Buffer {
    const doc = new Docxtemplater(new PizZip(template), {
      paragraphLoop: true,
      linebreaks: true,
      nullGetter: () => '',
    });
    doc.render(data);
    return doc.getZip().generate({ type: 'nodebuffer' }) as Buffer;
  }

  private dataOf(act: Act, object: ObjectRow | null): Record<string, string> {
    // Дата акта — окончание работ, как «Дата АОСР» у заказчика
    const date = isoDate(act.endDate) ?? isoDate(act.startDate);
    const rep = (role: string) => this.representative(object, role, date);
    const customer = rep('customer_control');
    const builder = rep('builder');
    const builderControl = rep('builder_control');
    const designer = rep('designer');
    const contractor = rep('contractor');
    const other = rep('other');
    const materials = materialsText(act.materials as ActMaterialDto[]);
    const project = object
      ? [
          object.contractType,
          object.contractNumber ? `№ ${object.contractNumber}` : '',
          object.contractDate ? `от ${ruDate(object.contractDate)}` : '',
        ]
          .filter(Boolean)
          .join(' ')
      : '';

    return {
      // Наименование и адрес одной строкой: без объекта — пусто, без висящей запятой
      objectLine: [object?.name, object?.address].filter(Boolean).join(', '),
      objectName: object?.name ?? '',
      objectAddress: object?.address ?? '',
      customerOrganization: orgText(object?.customer ?? null, object?.institutionType),
      builderOrganization: orgText(object?.generalContractor ?? null),
      contractorOrganization: orgText(object?.contractor ?? null),
      customerRepresentative: customer.header,
      builderRepresentative: builder.header,
      builderControlRepresentative: builderControl.header,
      designerRepresentative: designer.header,
      contractorRepresentative: contractor.header,
      otherRepresentative: other.header,
      actNumber: act.number,
      actDate: formatDateRu(date),
      works: act.works,
      projectDocumentation: project,
      materials,
      scheme: act.scheme ?? '',
      startDate: formatDateRu(isoDate(act.startDate)),
      endDate: formatDateRu(isoDate(act.endDate)),
      standards: act.standards,
      subsequent: act.subsequent ?? '',
      additionalInfo: object?.additionalInfo ?? 'нет',
      copies: String(object?.copies ?? 4),
      appendices: act.scheme ?? '',
      customerSignature: customer.signature,
      builderSignature: builder.signature,
      builderControlSignature: builderControl.signature,
      contractorSignature: contractor.signature,
      otherSignature: other.signature,
    };
  }

  private representative(object: ObjectRow | null, role: string, date: string | null) {
    const assignment = object?.representatives.find((item) => item.role === role);
    if (!assignment) return { header: '', signature: '' };
    const person = assignment.representative;
    const document = activeDocument(
      person.documents.map((item) => ({
        kind: item.kind,
        number: item.number,
        issuedAt: isoDate(item.issuedAt),
        validFrom: isoDate(item.validFrom),
        validTo: isoDate(item.validTo),
      })),
      date,
    );
    // Нет действующего документа — реквизиты пустые: предупреждение видно в реестре,
    // а в официальный документ служебный текст не пишем
    const header = [person.headerText, document ? documentLabel(document) : '']
      .filter(Boolean)
      .join(', ');
    return { header, signature: person.signatureText };
  }

  private fileBase(act: Act) {
    return (
      sanitize(`АОСР №${act.number} ${act.works.split(',')[0] ?? ''}`) || `АОСР №${act.number}`
    );
  }

  private async markExported(ids: string[]) {
    if (!ids.length) return;
    await this.prisma.act.updateMany({
      where: { id: { in: ids }, exportedAt: null },
      data: { exportedAt: new Date() },
    });
  }
}

/** Акт с правками из формы поверх сохранённого — только для предпросмотра. */
function withDraft(act: Act, draft: ActUpdate): Act {
  const date = (value: string | null | undefined, current: Date | null) =>
    value === undefined ? current : value ? new Date(`${value}T00:00:00.000Z`) : null;
  return {
    ...act,
    number: draft.number ?? act.number,
    works: draft.works ?? act.works,
    materials: (draft.materials ?? act.materials) as Act['materials'],
    scheme: draft.scheme !== undefined ? draft.scheme : act.scheme,
    standards: draft.standards ?? act.standards,
    subsequent: draft.subsequent !== undefined ? draft.subsequent : act.subsequent,
    startDate: date(draft.startDate, act.startDate),
    endDate: date(draft.endDate, act.endDate),
  };
}

/** Общий docx: тела документов подряд с разрывом страницы, стили — из первого. */
function mergeDocxBodies(buffers: Buffer[]): Buffer {
  if (buffers.length === 1) return buffers[0];
  const base = new PizZip(buffers[0]);
  const baseXml = base.file('word/document.xml')?.asText();
  if (!baseXml) throw new BadRequestException('В шаблоне нет word/document.xml');
  const bodyMatch = baseXml.match(/<w:body>([\s\S]*)<\/w:body>/);
  if (!bodyMatch) throw new BadRequestException('В шаблоне нет тела документа');

  const parts: string[] = [];
  let sectPr = '';
  for (const [index, buffer] of buffers.entries()) {
    const xml = new PizZip(buffer).file('word/document.xml')?.asText();
    const match = xml?.match(/<w:body>([\s\S]*)<\/w:body>/);
    if (!match) continue;
    let body = match[1];
    const sect = body.match(/<w:sectPr[\s\S]*?<\/w:sectPr>\s*$/)?.[0] ?? '';
    if (index === 0 && sect) sectPr = sect;
    body = body.replace(/<w:sectPr[\s\S]*?<\/w:sectPr>\s*$/, '');
    // Разрыв — свойством первого абзаца, а не пустым абзацем: лишняя строка сдвинула бы акт
    // на вторую страницу
    if (index > 0) body = pageBreakBefore(body);
    parts.push(body);
  }
  // Функция, а не строка замены: «$&» и «$'» в тексте акта иначе раскрылись бы как шаблон
  base.file(
    'word/document.xml',
    baseXml.replace(bodyMatch[1], () => parts.join('') + sectPr),
  );
  return base.generate({ type: 'nodebuffer' }) as Buffer;
}

/** Первый абзац тела начинается с новой страницы. */
export function pageBreakBefore(body: string): string {
  const match = body.match(/<w:p(?:\s[^>]*)?>/);
  if (!match || match.index === undefined) return body;
  const start = match.index + match[0].length;
  const rest = body.slice(start);
  if (rest.startsWith('<w:pPr>') || rest.startsWith('<w:pPr ')) {
    // По схеме OOXML pageBreakBefore идёт после pStyle и keepNext/keepLines
    let close = rest.indexOf('>') + 1;
    for (const tag of ['pStyle', 'keepNext', 'keepLines']) {
      const own = rest.slice(close).match(new RegExp(`^<w:${tag}(?:\\s[^>]*)?/>`));
      if (own) close += own[0].length;
    }
    return `${body.slice(0, start)}${rest.slice(0, close)}<w:pageBreakBefore/>${rest.slice(close)}`;
  }
  return `${body.slice(0, start)}<w:pPr><w:pageBreakBefore/></w:pPr>${rest}`;
}
