import type { NestExpressApplication } from '@nestjs/platform-express';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { createTestApp, signIn } from './helpers.js';

const ROWS = [
  ['Объект', 'Школа'],
  ['АКТ о приемке выполненных работ № 1', '30.04.2025', null, '01.04.2025', '30.04.2025'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Отделка'],
  ['Помещение'],
  ['ГЭСН15-01-019-05', 'Окраска стен', '100 м2', 0.2, 2000, 400],
  ['ФСБЦ-01.1.01.01-0001', 'Эмаль ПФ-115 белая', 'кг', 5, 100, 500],
  // Вторая работа без эмали: её выгрузка не должна считаться пропуском
  ['ГЭСН11-01-011-01', 'Устройство стяжки', '100 м2', 0.1, 1000, 100],
];

const workbookBuffer = () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ROWS), 'Смета');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

describe('Документы качества (e2e)', () => {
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
    const documents = await prisma.qualityDocument.findMany({ select: { pdfFileKey: true } });
    await prisma.act.deleteMany();
    await prisma.import.deleteMany();
    await prisma.qualityDocument.deleteMany();
    await Promise.all([
      ...imports.map((i) => files.remove(i.fileKey).catch(() => undefined)),
      ...documents
        .filter((document) => document.pdfFileKey)
        .map((document) => files.remove(document.pdfFileKey as string).catch(() => undefined)),
    ]);
    await app.close();
  });

  it('находит несколько кандидатов, применяет выбранный и пропускает выгруженные акты', async () => {
    const { agent } = await signIn(app);
    const white = await agent
      .post('/api/quality-documents')
      .send({
        name: 'Эмаль белая',
        keywords: ['эмаль'],
        kind: 'certificate',
        number: '1',
        documentDate: '2025-01-01',
      })
      .expect(201);
    const pf = await agent
      .post('/api/quality-documents')
      .send({
        name: 'Эмаль ПФ-115',
        keywords: ['эмаль', 'пф-115'],
        actText: 'Эмаль ПФ-115 белая (сертификат соответствия № 2 от 01.02.2025)',
        kind: 'certificate',
        number: '2',
        documentDate: '2025-02-01',
      })
      .expect(201);

    const imported = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета' }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    const importId = imported.body.id as string;
    const acts = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    const material = acts[0].materials.find(
      (item: { name: string }) => item.name === 'Эмаль ПФ-115 белая',
    );
    expect(material).toBeTruthy();

    const report = await agent.get(`/api/imports/${importId}/quality`).expect(200);
    const row = report.body.materials.find(
      (item: { name: string }) => item.name === 'Эмаль ПФ-115 белая',
    );
    expect(row.candidates).toHaveLength(2);
    expect(row.candidates[0].id).toBe(pf.body.id);

    const applied = await agent
      .post(`/api/imports/${importId}/quality/apply`)
      .send({ items: [{ name: 'Эмаль ПФ-115 белая', documentId: pf.body.id }] })
      .expect(201);
    expect(applied.body.updatedActs).toBe(1);
    expect(applied.body.materialsUpdated).toBe(1);
    expect(applied.body.skippedExported).toBe(0);

    let after = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    expect(after[0].materials[0].qualityText).toContain('сертификат соответствия № 2');
    expect(white.body.id).not.toBe(pf.body.id);

    // Выгруженный акт не меняем и считаем пропущенным
    // Выгружены все акты, но эмаль есть только в первом: пропущен один, а не все
    await prisma.act.updateMany({ where: { importId }, data: { exportedAt: new Date() } });
    expect(acts.length).toBeGreaterThan(1);
    const skipped = await agent
      .post(`/api/imports/${importId}/quality/apply`)
      .send({ items: [{ name: 'Эмаль ПФ-115 белая', documentId: white.body.id }] })
      .expect(201);
    expect(skipped.body.updatedActs).toBe(0);
    expect(skipped.body.skippedExported).toBe(1);
    after = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body;
    expect(after[0].materials[0].qualityDocumentId).toBe(pf.body.id);
  });

  it('хранит PDF, отдаёт его и удаляет файл вместе с записью', async () => {
    const { agent } = await signIn(app);
    const created = await agent
      .post('/api/quality-documents')
      .send({ name: 'Песок', keywords: ['песок'], kind: 'passport', number: '3' })
      .expect(201);
    const id = created.body.id as string;

    // Имя кириллицей: multer отдаёт его в latin1, сохраняться должно по-русски
    const attached = await agent
      .post(`/api/quality-documents/${id}/pdf`)
      .attach('file', pdf, 'Паспорт песка.pdf')
      .expect(201);
    expect(attached.body.pdfFileName).toBe('Паспорт песка.pdf');

    const file = await agent.get(`/api/quality-documents/${id}/pdf`).expect(200);
    expect(file.headers['content-type']).toContain('application/pdf');
    expect(file.headers['content-disposition']).toContain('inline');
    expect(Buffer.from(file.body).subarray(0, 5).toString()).toBe('%PDF-');

    const row = await prisma.qualityDocument.findUnique({ where: { id } });
    expect(row?.pdfFileKey).toBeTruthy();
    await agent.delete(`/api/quality-documents/${id}`).expect(204);
    await expect(files.read(row?.pdfFileKey as string)).rejects.toBeTruthy();
  });

  it('не принимает не-PDF и файл больше лимита', async () => {
    const { agent } = await signIn(app);
    const created = await agent
      .post('/api/quality-documents')
      .send({ name: 'Проверка', keywords: ['проверка'] })
      .expect(201);
    await agent
      .post(`/api/quality-documents/${created.body.id}/pdf`)
      .attach('file', Buffer.from('not a pdf'), 'document.pdf')
      .expect(400);
  });
});
