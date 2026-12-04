import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import PizZip from 'pizzip';
import type { Response as SuperTestResponse } from 'supertest';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { convertMergeFields, docxText } from '../src/core/index.js';
import { createTestApp, signIn } from './helpers.js';

const ROWS = [
  ['Объект', 'Школа'],
  ['АКТ о приемке выполненных работ № 1', '30.04.2025', null, '01.04.2025', '30.04.2025'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Отделка'],
  ['Помещение'],
  ['ГЭСН11-01-011-01', 'Устройство стяжки', '100 м2', 0.1, 1000, 100],
  ['ГЭСН15-01-019-05', 'Штукатурка стен', '100 м2', 0.2, 2000, 400],
];

const workbookBuffer = () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ROWS), 'Смета');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

const field = (name: string) =>
  `<w:p><w:fldSimple w:instr="MERGEFIELD &quot;${name}&quot;"><w:r><w:t>старое</w:t></w:r></w:fldSimple></w:p>`;

/** Вымышленный шаблон: поля слияния, которые конвертер должен заменить тегами. */
function fictionalTemplate(): Buffer {
  const document = [
    '<w:p><w:r><w:t>Объект: {objectName}</w:t></w:r></w:p>',
    field('M__АОСР'),
    field('Наименование_работ_'),
    field('Наименование_примененных_материалов_1_ст'),
    field('Начало_работ'),
    field('СНиП'),
    field('Последующая_работа'),
    '<w:p><w:r><w:t>Представитель: {customerRepresentative}</w:t></w:r></w:p>',
    '<w:p><w:r><w:t>Подпись: {contractorSignature}</w:t></w:r></w:p>',
  ].join('');
  const zip = new PizZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${document}<w:sectPr/></w:body></w:document>`,
  );
  return zip.generate({ type: 'nodebuffer' }) as Buffer;
}

const longMaterials = Array.from({ length: 14 }, (_, i) => ({
  positionId: `material-${i}`,
  name: `Материал с длинным наименованием ${i + 1} для проверки переноса строк в третьем пункте акта`,
  code: `ФСБЦ-${i}`,
  unit: 'м2',
  qty: i + 1,
}));

const binaryParser = (
  res: SuperTestResponse,
  callback: (error: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

describe('Выгрузка АОСР в Word (e2e)', () => {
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
    await prisma.objectRepresentative.deleteMany();
    await prisma.representativeDocument.deleteMany();
    await prisma.representative.deleteMany();
    await prisma.constructionObject.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.documentTemplate.deleteMany();
    await Promise.all([
      ...imports.map((i) => files.remove(i.fileKey).catch(() => undefined)),
      ...templates.map((t) => files.remove(t.fileKey).catch(() => undefined)),
    ]);
    await app.close();
  });

  it('собирает акт по шаблону, подставляет шапку и блокирует правки', async () => {
    const { agent } = await signIn(app);
    const customer = await agent
      .post('/api/organizations')
      .send({
        name: 'ГКУ «Пример»',
        kind: 'customer',
        inn: '1234567894',
        ogrn: '1157746000004',
      })
      .expect(201);
    const contractor = await agent
      .post('/api/organizations')
      .send({
        name: 'ООО «Ромашка»',
        kind: 'contractor',
        inn: '9876543210',
        ogrn: '1027700000008',
      })
      .expect(201);
    const rep = await agent
      .post('/api/representatives')
      .send({
        fullName: 'Иванов И.И.',
        position: 'Прораб',
        organizationId: contractor.body.id,
      })
      .expect(201);
    const document = await agent
      .post(`/api/representatives/${rep.body.id}/documents`)
      .send({
        kind: 'order',
        number: '7',
        issuedAt: '2025-01-10',
        validFrom: '2025-01-01',
        validTo: '2025-12-31',
      })
      .expect(201);
    expect(document.status).toBe(201);

    const object = await agent
      .post('/api/objects')
      .send({
        name: 'Школа на 100 мест',
        address: 'г. Пример, ул. Вымышленная, д. 1',
        institutionType: 'ГКУ',
        contractType: 'Договор подряда',
        contractNumber: 'Д-001',
        contractDate: '2025-03-01',
        customerId: customer.body.id,
        contractorId: contractor.body.id,
      })
      .expect(201);
    const importRes = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета' }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    const importId = importRes.body.id as string;
    await agent
      .patch(`/api/imports/${importId}/object`)
      .send({ objectId: object.body.id })
      .expect(200);
    await agent
      .put(`/api/objects/${object.body.id}/representatives`)
      .send({
        assignments: [
          { role: 'contractor', representativeId: rep.body.id },
          { role: 'customer_control', representativeId: rep.body.id },
        ],
      })
      .expect(200);
    await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1 })
      .expect(201);

    const acts = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    await agent
      .patch(`/api/acts/${acts[0].id}`)
      .send({ materials: longMaterials, subsequent: 'Последующая вымышленная работа' })
      .expect(200);

    const uploaded = await agent
      .post('/api/templates')
      .attach('file', fictionalTemplate(), 'template.docx')
      .expect(201);
    expect(uploaded.body.unknown).toEqual([]);

    // Предпросмотр с правками из формы: документ меняется, в базе — ничего
    const draft = await agent
      .post(`/api/imports/${importId}/acts/${acts[0].id}/preview`)
      .send({ works: 'Черновое наименование работ', subsequent: null })
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const draftText = docxText(new PizZip(draft.body).file('word/document.xml')?.asText() ?? '');
    expect(draftText).toContain('Черновое наименование работ');
    expect(draftText).not.toContain('Последующая вымышленная работа');
    const untouched = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    expect(untouched[0].works).toBe(acts[0].works);
    expect(untouched[0].exportedAt).toBeNull();

    const exported = await agent
      .get(`/api/imports/${importId}/acts/${acts[0].id}/docx`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const text = docxText(new PizZip(exported.body).file('word/document.xml')?.asText() ?? '');
    expect(text).toContain('Школа на 100 мест');
    expect(text).toContain('ООО «Ромашка»');
    expect(text).toContain('Иванов И.И.');
    expect(text).toContain('приказ № 7');
    expect(text).toContain(longMaterials.at(-1)?.name ?? '');
    expect(text).toContain('Последующая вымышленная работа');
    // Все теги подставлены, служебный текст о документах в акт не попадает
    expect(text).not.toMatch(/\{[A-Za-z]+\}/);
    expect(text).not.toContain('не действует');

    const after = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    expect(after.find((act: { id: string }) => act.id === acts[0].id).exportedAt).toBeTruthy();
    await agent.patch(`/api/acts/${acts[0].id}`).send({ works: 'Нельзя' }).expect(409);

    // Остальные акты не заблокированы: даты расставляются только невыгруженным
    const exportedDate = after.find((act: { id: string }) => act.id === acts[0].id).startDate;
    const redated = await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1, startDate: '2025-04-28' })
      .expect(201);
    expect(redated.body.assigned).toBe(1);
    const final = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    expect(final.find((act: { id: string }) => act.id === acts[0].id).startDate).toBe(exportedDate);
    expect(final.find((act: { id: string }) => act.id === acts[1].id).startDate).toBe('2025-04-28');
  });

  it('собирает пакет на 250 актов быстрее 10 секунд', async () => {
    const { agent } = await signIn(app);
    const importRow = await prisma.import.findFirst({ orderBy: { createdAt: 'desc' } });
    if (!importRow) throw new Error('Нет импорта для теста');
    await prisma.act.createMany({
      data: Array.from({ length: 250 }, (_, i) => ({
        importId: importRow.id,
        objectId: importRow.objectId,
        workPositionId: `bulk-${i}`,
        number: `B${i + 1}`,
        works: `Вымышленная работа ${i + 1}`,
        materials: [],
        standards: 'СП 1',
        status: 'ready',
        notes: [],
        manualMaterials: {},
        order: 1000 + i,
      })),
    });

    const started = Date.now();
    const result = await agent
      .post(`/api/imports/${importRow.id}/acts/export`)
      .send({ combined: true })
      .buffer(true)
      .parse(binaryParser)
      .expect(201);
    const elapsed = Date.now() - started;
    expect(elapsed).toBeLessThan(10_000);

    const zip = new PizZip(result.body);
    const entries = Object.keys(zip.files).filter((name) => name.endsWith('.docx'));
    expect(entries.length).toBeGreaterThanOrEqual(250);
    expect(entries).toContain('АОСР — общий документ.docx');
    // Разрыв страницы — свойством первого абзаца акта, без лишнего пустого абзаца
    const combinedFile = zip.file('АОСР — общий документ.docx');
    if (!combinedFile) throw new Error('Нет общего документа');
    const combinedXml =
      new PizZip(combinedFile.asNodeBuffer()).file('word/document.xml')?.asText() ?? '';
    expect(combinedXml.match(/<w:pageBreakBefore\/>/g)?.length).toBe(entries.length - 2);
    expect(combinedXml).not.toContain('<w:br w:type="page"/>');
    const exported = await prisma.act.count({
      where: { importId: importRow.id, exportedAt: { not: null } },
    });
    expect(exported).toBeGreaterThanOrEqual(250);
  });
});

const realTemplate = resolve(process.cwd(), '../../АОСР Мичан.doc');

describe.skipIf(!existsSync(realTemplate) || process.platform !== 'darwin')(
  'Реальный шаблон заказчика',
  () => {
    it('конвертер находит поля слияния в реальном .doc', () => {
      const buffer = execFileSync('textutil', ['-convert', 'docx', '-stdout', realTemplate], {
        maxBuffer: 20 * 1024 * 1024,
      });
      const xml = new PizZip(buffer).file('word/document.xml')?.asText() ?? '';
      const converted = convertMergeFields(xml);
      expect(converted.fields.length).toBeGreaterThan(0);
      expect(converted.xml).toContain('{works}');
    });
  },
);
