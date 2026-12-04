import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Response as SuperTestResponse } from 'supertest';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { MERGE_HEADERS } from '../src/core/index.js';
import { createTestApp, signIn } from './helpers.js';

const ROWS = [
  ['Объект', 'Школа'],
  ['АКТ о приемке выполненных работ № 1', '30.04.2025', null, '01.04.2025', '30.04.2025'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Отделка'],
  ['Помещение'],
  ['ГЭСН11-01-011-01', 'Работа А', '100 м2', 0.1, 1000, 100],
  ['ГЭСН15-01-019-05', 'Работа Б', '100 м2', 0.2, 2000, 400],
  ['ГЭСН15-01-019-06', 'Работа В', '100 м2', 0.3, 3000, 900],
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

const autofill = resolve(process.cwd(), '../../Копия автозаполнение Мичан изм 1.xlsx');

describe('Excel для слияния Word (e2e)', () => {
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
    await prisma.objectRepresentative.deleteMany();
    await prisma.representativeDocument.deleteMany();
    await prisma.representative.deleteMany();
    await prisma.constructionObject.deleteMany();
    await prisma.organization.deleteMany();
    await Promise.all(imports.map((i) => files.remove(i.fileKey).catch(() => undefined)));
    await app.close();
  });

  it('собирает лист «работы»: даты текстом, п.3 на две колонки, заголовки как у заказчика', async () => {
    const { agent } = await signIn(app);
    const object = await agent
      .post('/api/objects')
      .send({
        name: 'Школа на 100 мест',
        contractType: 'Договор подряда',
        contractNumber: 'Д-001',
        contractDate: '2025-03-01',
      })
      .expect(201);
    const imported = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета' }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    const importId = imported.body.id as string;
    await agent
      .patch(`/api/imports/${importId}/object`)
      .send({ objectId: object.body.id })
      .expect(200);
    await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1 })
      .expect(201);

    const acts = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as {
      id: string;
      number: string;
      works: string;
    }[];
    const longMaterial = `${'Материал с длинным наименованием '.repeat(10)}`.slice(0, 300);
    const startDate = '2025-04-07';
    const endDate = '2025-04-14';
    await agent
      .patch(`/api/acts/${acts[0].id}`)
      .send({
        startDate,
        endDate,
        materials: [
          {
            positionId: 'material-1',
            name: longMaterial,
            code: 'ФСБЦ-1',
            unit: 'м2',
            qty: 1,
          },
        ],
        subsequent: 'Последующая вымышленная работа',
        scheme: 'Исполнительная схема № 1',
        standards: 'СП 1',
      })
      .expect(200);

    const exported = await agent
      .get(`/api/imports/${importId}/merge/export`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    expect(exported.headers['content-disposition']).toContain('Excel');

    const wb = XLSX.read(exported.body, { type: 'buffer' });
    expect(wb.SheetNames).toEqual(['работы']);
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.работы, { header: 1 }) as unknown[][];
    expect(rows).toHaveLength(4);

    const headers = rows[0].map(String);
    expect(headers[0]).toBe('№ АОСР');
    expect(headers[4]).toBe('Наименование работ ');
    expect(headers).toEqual([...MERGE_HEADERS]);
    expect(headers[7]).toHaveLength(1511);

    const row = rows[1].map(String);
    expect(row[0]).toBe(acts[0].number);
    expect(row[1]).toBe('14.04.2025г');
    expect(row[2]).toBe('07.04.2025г');
    expect(row[3]).toBe('14.04.2025г');
    expect(row[4]).toBe(acts[0].works[0].toUpperCase() + acts[0].works.slice(1));
    expect(row[5]).toBe('Последующая вымышленная работа');
    expect(row[6]).toBe('Исполнительная схема № 1');
    // п.3 длиннее 255 символов целиком в одной колонке: второго поля в шаблоне нет
    expect(row[7]).toBe(longMaterial);
    expect(row[8]).toBe('Договор подряда №Д-001 от 1 марта 2025г');
    expect(row[10]).toBe('СП 1');
  });
});

/**
 * Приёмка этапа 8: заголовки сверяются с реальным файлом заказчика.
 * Файл читается только из ../../; без него тест пропускается, данные в тест не попадают.
 */
describe.skipIf(!existsSync(autofill))('Заголовки «Копии автозаполнения»', () => {
  it('все заголовки совпадают дословно, лишних колонок нет', () => {
    const wb = XLSX.read(readFileSync(autofill), { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.работы, {
      header: 1,
      defval: '',
    }) as string[][];
    const customer = rows[0].map(String);
    expect([...MERGE_HEADERS]).toEqual(customer.slice(0, MERGE_HEADERS.length));
    expect(customer.slice(MERGE_HEADERS.length).filter(Boolean)).toEqual([]);
  });
});
