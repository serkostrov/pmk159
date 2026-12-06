import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response as SuperTestResponse } from 'supertest';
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
  ['ГЭСН11-01-011-01', 'устройство стяжки', '100 м2', 0.1, 1000, 100],
];

const workbookBuffer = () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ROWS), 'Смета');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

const binaryParser = (
  res: SuperTestResponse,
  callback: (error: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

describe('Трансмет: кварталы и подсказки п.1 (e2e)', () => {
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
    await prisma.act.deleteMany();
    await prisma.import.deleteMany();
    await prisma.referenceWork.deleteMany();
    await Promise.all(imports.map((i) => files.remove(i.fileKey).catch(() => undefined)));
    await app.close();
  });

  it('импортирует кварталы, экспортирует и сравнивает изменения', async () => {
    const { agent } = await signIn(app);
    const q3 = [
      { code: '11-01-011-01', name: 'Устройство стяжки', unit: '100 м2' },
      { code: '15-01-019-05', name: 'Штукатурка стен', unit: '100 м2' },
    ];
    const q4 = [
      { code: '11-01-011-01', name: 'Устройство стяжки пола', unit: '100 м2' },
      { code: '15-01-019-05', name: 'Штукатурка стен', unit: '100 м2' },
      { code: '09-01-001-01', name: 'Монтаж каркаса', unit: 'т' },
    ];
    await agent
      .post('/api/reference-works/import')
      .send({ quarter: '2025-Q3', rows: q3 })
      .expect(201);
    await agent
      .post('/api/reference-works/import')
      .send({ quarter: '2025-Q4', rows: q4 })
      .expect(201);

    const quarters = await agent.get('/api/reference-works/quarters').expect(200);
    expect(quarters.body.map((row: { quarter: string }) => row.quarter)).toContain('2025-Q3');

    const exported = await agent
      .get('/api/reference-works/export?quarter=2025-Q4')
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const wb = XLSX.read(exported.body, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.Трансмет) as { Код: string }[];
    expect(rows).toHaveLength(3);

    const compare = await agent
      .get('/api/reference-works/compare?from=2025-Q3&to=2025-Q4')
      .expect(200);
    expect(compare.body.added.map((row: { code: string }) => row.code)).toEqual(['09-01-001-01']);
    expect(compare.body.removed).toEqual([]);
    expect(compare.body.changed).toHaveLength(1);
    expect(compare.body.changed[0].after.name).toBe('Устройство стяжки пола');
  });

  it('предлагает эталонное название для п.1 с сохранением объёма', async () => {
    const { agent } = await signIn(app);
    const imported = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета' }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    const importId = imported.body.id as string;
    const suggestions = await agent
      .get(`/api/imports/${importId}/reference-suggestions?quarter=2025-Q4`)
      .expect(200);
    expect(suggestions.body.quarter).toBe('2025-Q4');
    const item = suggestions.body.suggestions[0];
    expect(item.workCode).toContain('11-01-011-01');
    expect(item.candidates[0].name).toBe('Устройство стяжки пола');
    expect(item.candidates[0].suggestedWorks).toContain('10м2');
  });

  it('удаляет одну работу и квартал целиком', async () => {
    const { agent } = await signIn(app);
    const q4 = await agent.get('/api/reference-works?quarter=2025-Q4').expect(200);
    const target = q4.body.find((row: { code: string }) => row.code === '09-01-001-01');
    await agent.delete(`/api/reference-works/${target.id}`).expect(204);
    await agent.delete(`/api/reference-works/${target.id}`).expect(404);
    const after = await agent.get('/api/reference-works?quarter=2025-Q4').expect(200);
    expect(after.body).toHaveLength(2);

    const removed = await agent.delete('/api/reference-works/quarter?quarter=2025-Q3').expect(200);
    expect(removed.body.deleted).toBe(2);
    await agent.delete('/api/reference-works/quarter?quarter=2025-Q3').expect(404);
    const quarters = await agent.get('/api/reference-works/quarters').expect(200);
    expect(quarters.body.map((row: { quarter: string }) => row.quarter)).toEqual(['2025-Q4']);

    const log = await prisma.auditLog.findMany({
      where: { action: { in: ['reference.delete', 'reference.deleteQuarter'] } },
      orderBy: { createdAt: 'asc' },
    });
    expect(log.map((row) => row.summary)).toEqual([
      'Трансмет 2025-Q4: удалена работа 09-01-001-01',
      'Трансмет: удалён квартал 2025-Q3, работ: 2',
    ]);
  });
});
