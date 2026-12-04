import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import PizZip from 'pizzip';
import type { Response as SuperTestResponse } from 'supertest';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { actDate, docxText, matchActs, materialsText } from '../src/core/index.js';
import { createTestApp, signIn } from './helpers.js';

const ROOT = resolve(process.cwd(), '../..');
const KS2 = resolve(ROOT, 'СМР_Новомичанский_СДК_Version_1_7_Version_2_5_Акт_по_форме_КС_2.xlsx');
const AUTOFILL = resolve(ROOT, 'Копия автозаполнение Мичан изм 1.xlsx');
const TEMPLATE = resolve(process.cwd(), 'templates/aosr.docx');

const ready = existsSync(KS2) && existsSync(AUTOFILL) && existsSync(TEMPLATE);

const binaryParser = (
  res: SuperTestResponse,
  callback: (error: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

type Autofill = {
  number: string;
  date: string;
  works: string;
  materials: string;
  scheme: string;
  standards: string;
  subsequent: string;
};

const readAutofill = (): Autofill[] => {
  const wb = XLSX.read(readFileSync(AUTOFILL), { type: 'buffer' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.работы, {
    header: 1,
    defval: '',
    raw: false,
  }) as string[][];
  const text = (value: unknown) => String(value ?? '').trim();
  return rows
    .slice(1)
    .map((row) => ({
      number: text(row[0]),
      date: text(row[1]),
      works: text(row[4]),
      subsequent: text(row[5]),
      scheme: text(row[6]),
      materials: text(row[7]),
      standards: text(row[10]),
    }))
    .filter((row) => row.works);
};

/**
 * Приёмка этапа 9: полный путь на реальном КС-2. Файлы заказчика читаются только из
 * папки уровнем выше; в git их нет. Без файлов тест пропускается.
 */
describe.skipIf(!ready)('Сквозная приёмка на реальном КС-2 (файлы заказчика)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let files: FilesService;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
    files = app.get(FilesService);
  });

  afterAll(async () => {
    const imports = await prisma.import.findMany({ select: { fileKey: true } });
    const templates = await prisma.documentTemplate.findMany({ select: { fileKey: true } });
    await prisma.act.deleteMany();
    await prisma.import.deleteMany();
    await prisma.qualityDocument.deleteMany();
    await prisma.referenceWork.deleteMany();
    await prisma.documentTemplate.deleteMany();
    await prisma.objectRepresentative.deleteMany();
    await prisma.representativeDocument.deleteMany();
    await prisma.representative.deleteMany();
    await prisma.constructionObject.deleteMany();
    await prisma.organization.deleteMany();
    await Promise.all([
      ...imports.map((row) => files.remove(row.fileKey).catch(() => undefined)),
      ...templates.map((row) => files.remove(row.fileKey).catch(() => undefined)),
    ]);
    await app.close();
  });

  it('проходит импорт → акты → даты → качество → Трансмет → Word → журнал → реестр → Excel', async () => {
    const { agent } = await signIn(app);
    const contractor = await agent
      .post('/api/organizations')
      .send({
        name: 'ООО «Приёмочный исполнитель»',
        kind: 'contractor',
        sro: 'СРО №TEST-0001',
      })
      .expect(201);
    const rep = await agent
      .post('/api/representatives')
      .send({ fullName: 'Иванов И.И.', position: 'Прораб', organizationId: contractor.body.id })
      .expect(201);
    const object = await agent
      .post('/api/objects')
      .send({
        name: 'Приёмочный объект',
        contractType: 'Договор подряда',
        contractNumber: 'ТЕСТ-01',
        contractDate: '2025-04-01',
        contractorId: contractor.body.id,
      })
      .expect(201);
    await agent
      .put(`/api/objects/${object.body.id}/representatives`)
      .send({ assignments: [{ role: 'contractor', representativeId: rep.body.id }] })
      .expect(200);

    const wb = XLSX.read(readFileSync(KS2), { type: 'buffer' });
    const sheetName = wb.SheetNames[0];
    const imported = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName }))
      .attach('file', readFileSync(KS2), 'ks2.xlsx')
      .expect(201);
    const importId = imported.body.id as string;
    await agent
      .patch(`/api/imports/${importId}/object`)
      .send({ objectId: object.body.id })
      .expect(200);

    const details = (await agent.get(`/api/imports/${importId}`).expect(200)).body as {
      positionsCount: number;
      works: number;
      materials: number;
      negative: number;
      corrections: number;
      costSum: number;
      positions: { kind: string; code: string; name: string; unit: string }[];
    };
    expect(details.positionsCount).toBe(95);
    expect(details.works).toBe(42);
    expect(details.materials).toBe(50);
    expect(details.negative).toBe(7);
    expect(details.corrections).toBe(3);
    expect(details.costSum).toBe(1838006.88);

    const acts = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as {
      id: string;
      number: string;
      works: string;
      startDate: string | null;
      endDate: string | null;
      materials: { name: string }[];
    }[];
    expect(acts).toHaveLength(42);
    const overview = await agent.get(`/api/imports/${importId}/acts/overview`).expect(200);
    expect(overview.body.unlinkedMaterials).toHaveLength(0);

    const dates = await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 2, startDate: '2025-04-01' })
      .expect(201);
    expect(dates.body).toMatchObject({ assigned: 42, unassigned: 0 });
    const dated = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as {
      id: string;
      startDate: string;
      endDate: string;
    }[];
    for (const act of dated) {
      expect(act.startDate >= '2025-04-01' && act.endDate <= '2025-04-30').toBe(true);
    }

    const beforeQuality = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as {
      id: string;
      works: string;
      materials: { name: string }[];
      scheme: string | null;
      standards: string;
      subsequent: string | null;
    }[];

    const quality = await agent.get(`/api/imports/${importId}/quality`).expect(200);
    const material = quality.body.materials.find(
      (row: { name: string; actsCount: number }) => row.actsCount > 0,
    ) as { name: string } | undefined;
    expect(material).toBeDefined();
    if (!material) throw new Error('В импорте нет материала для проверки качества');
    const qualityDoc = await agent
      .post('/api/quality-documents')
      .send({
        name: 'Приёмочный документ качества',
        keywords: [material.name.split(/\s+/)[0]],
        actText: 'Документ качества (приёмочный тест)',
      })
      .expect(201);
    const applied = await agent
      .post(`/api/imports/${importId}/quality/apply`)
      .send({ items: [{ name: material.name, documentId: qualityDoc.body.id }] })
      .expect(201);
    expect(applied.body.materialsUpdated).toBeGreaterThan(0);

    const work = details.positions.find((position) => position.kind === 'work');
    expect(work).toBeDefined();
    if (!work) throw new Error('В импорте нет работы для Трансмета');
    await agent
      .post('/api/reference-works/import')
      .send({
        quarter: '2025-Q2',
        rows: [{ code: work.code, name: work.name, unit: work.unit }],
      })
      .expect(201);
    const suggestions = await agent
      .get(`/api/imports/${importId}/reference-suggestions?quarter=2025-Q2`)
      .expect(200);
    expect(suggestions.body.suggestions.length).toBeGreaterThan(0);

    const template = await agent
      .post('/api/templates')
      .attach('file', readFileSync(TEMPLATE), 'aosr.docx')
      .expect(201);
    await agent.patch(`/api/templates/${template.body.id}/default`).expect(200);
    const word = await agent
      .get(`/api/imports/${importId}/acts/${dated[0].id}/preview`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(word.body.subarray(0, 2).toString()).toBe('PK');
    const documentXml = new PizZip(word.body).file('word/document.xml')?.asText() ?? '';
    const text = docxText(documentXml);
    expect(text).not.toMatch(/\{[A-Za-z]+\}/);

    const journal = await agent.get(`/api/imports/${importId}/journal?group=act`).expect(200);
    expect(journal.body.rows).toHaveLength(42);
    const registry = await agent.get(`/api/imports/${importId}/registry`).expect(200);
    expect(registry.body.rows[0]).toMatchObject({ kind: 'sro' });
    expect(registry.body.rows).toHaveLength(43);
    expect(registry.body.rows[1].actDate).toBe(actDate(dated[0]));

    const merge = await agent
      .get(`/api/imports/${importId}/merge/export`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const mergeWb = XLSX.read(merge.body, { type: 'buffer' });
    const mergeRows = XLSX.utils.sheet_to_json(mergeWb.Sheets.работы, {
      header: 1,
    }) as unknown[][];
    expect(mergeRows).toHaveLength(43);
    expect(mergeRows[0]).toHaveLength(11);
    expect(String(mergeRows[0][4])).toBe('Наименование работ ');
    expect(String(mergeRows[0][7])).toHaveLength(1511);

    // Сверка с «Копией автозаполнения»: число строк, пара длинных п.3 и поля.
    const rows = readAutofill();
    const matched = matchActs(beforeQuality, rows);
    expect(matched.filter((index) => index >= 0).length).toBeGreaterThanOrEqual(20);

    // Длинный п.3 (> 255 символов) уходит в Excel для слияния целиком, без обрезки
    const finalActs = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as {
      number: string;
      materials: { name: string; qualityText?: string }[];
    }[];
    const longActs = finalActs.filter((act) => materialsText(act.materials).length > 255);
    expect(longActs.length).toBeGreaterThanOrEqual(2);
    for (const act of longActs) {
      const row = mergeRows.find((line) => String(line[0]) === act.number);
      expect(String(row?.[7])).toBe(materialsText(act.materials));
    }
    // В образце заказчика тоже есть п.3 длиннее 255 символов — в одной колонке
    expect(rows.some((row) => row.materials.length > 255)).toBe(true);
  });
});
