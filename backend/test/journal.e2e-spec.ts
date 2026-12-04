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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Журнал работ и реестр ИД (e2e)', () => {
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

  it('строит журнал по дням и актам, реестр и выгружает Excel на 250 актах', async () => {
    const { agent } = await signIn(app);
    const contractor = await agent
      .post('/api/organizations')
      .send({
        name: 'ООО «Исполнитель»',
        kind: 'contractor',
        inn: '9876543210',
        ogrn: '1027700000008',
        sro: 'СРО №0000.00-2000-7700000016-С-000',
      })
      .expect(201);
    const rep = await agent
      .post('/api/representatives')
      .send({
        fullName: 'Иванов И.И.',
        position: 'Прораб',
        signatureText: 'Прораб Иванов И.И.',
        organizationId: contractor.body.id,
      })
      .expect(201);
    const object = await agent
      .post('/api/objects')
      .send({
        name: 'Школа на 100 мест',
        address: 'г. Пример, ул. Вымышленная, д. 1',
        contractType: 'Договор субподряда',
        contractNumber: '13',
        contractDate: '2025-03-31',
        copies: 5,
        contractorId: contractor.body.id,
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
      .put(`/api/objects/${object.body.id}/representatives`)
      .send({
        assignments: [{ role: 'contractor', representativeId: rep.body.id }],
      })
      .expect(200);
    await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1 })
      .expect(201);

    const base = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as {
      id: string;
      number: string;
      startDate: string;
      works: string;
    }[];
    expect(base).toHaveLength(3);
    await prisma.act.createMany({
      data: Array.from({ length: 250 - base.length }, (_, i) => ({
        importId,
        objectId: object.body.id,
        workPositionId: `bulk-${i}`,
        number: String(base.length + i + 1),
        works: `Вымышленная работа ${i + 1}`,
        materials: [],
        standards: '',
        status: 'ready',
        notes: [],
        manualMaterials: {},
        order: base.length + i,
        startDate: new Date('2025-05-05T00:00:00.000Z'),
        endDate: new Date('2025-05-05T00:00:00.000Z'),
      })),
    });

    const started = Date.now();
    const byAct = await agent.get(`/api/imports/${importId}/journal?group=act`).expect(200);
    expect(byAct.body.rows).toHaveLength(250);
    expect(byAct.body.representative).toBe('Прораб Иванов И.И.');
    expect(byAct.body.withoutDate).toBe(0);
    expect(Date.now() - started).toBeLessThan(10_000);

    const byDay = await agent.get(`/api/imports/${importId}/journal?group=day`).expect(200);
    expect(byDay.body.rows).toHaveLength(4);
    const bulkDay = byDay.body.rows.find((row: { date: string }) => row.date === '2025-05-05') as
      | { actCount: number; works: string }
      | undefined;
    expect(bulkDay?.actCount).toBe(247);
    expect(bulkDay?.works).toContain('Вымышленная работа 1');
    expect(byDay.body.rows[0].actNumbers).toEqual([base[0].number]);

    // Правка акта сразу видна: журнал не копия
    const edited = 'Обновлённая работа из акта';
    await agent.patch(`/api/acts/${base[0].id}`).send({ works: edited }).expect(200);
    const after = await agent.get(`/api/imports/${importId}/journal?group=act`).expect(200);
    expect(
      after.body.rows.find((row: { actNumbers: string[] }) =>
        row.actNumbers.includes(base[0].number),
      ).works,
    ).toBe(edited);
    await sleep(5);

    const registry = await agent.get(`/api/imports/${importId}/registry`).expect(200);
    expect(registry.body.sro).toContain('СРО №0000');
    expect(registry.body.rows).toHaveLength(251);
    expect(registry.body.rows[0]).toMatchObject({
      kind: 'sro',
      name: 'СРО №0000.00-2000-7700000016-С-000',
      copies: 1,
      sheets: 3,
    });
    expect(registry.body.rows[1]).toMatchObject({
      kind: 'act',
      number: 2,
      copies: 1,
      sheets: 1,
      actNumber: base[0].number,
    });
    expect(registry.body.rows[1].name).toContain(`АОСР №${base[0].number} от `);
    expect(registry.body.rows[1].name).toContain(' на Обновлённая работа из акта');

    const journalFile = await agent
      .get(`/api/imports/${importId}/journal/export?group=day`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const journalWb = XLSX.read(journalFile.body, { type: 'buffer' });
    expect(journalWb.SheetNames).toEqual(['Лист2']);
    const journalRows = XLSX.utils.sheet_to_json(journalWb.Sheets['Лист2'], {
      header: 1,
    }) as unknown[][];
    expect(journalRows[0][0]).toContain('№№');
    expect(journalRows[2][0]).toBe(1);
    // Дата — настоящая дата Excel (число), как в листе заказчика
    expect(typeof journalRows[2][1]).toBe('number');
    expect(String(journalRows[2][2])).toContain(edited);

    const registryFile = await agent
      .get(`/api/imports/${importId}/registry/export`)
      .buffer(true)
      .parse(binaryParser)
      .expect(200);
    const registryWb = XLSX.read(registryFile.body, { type: 'buffer' });
    expect(registryWb.SheetNames).toEqual(['реестр']);
    const registryRows = XLSX.utils.sheet_to_json(registryWb.Sheets.реестр, {
      header: 1,
    }) as unknown[][];
    expect(registryRows[5]).toEqual(['№ п/п', 'Наименование работ', 'Кол. Экз', 'Кол.листов']);
    expect(registryRows[6][1]).toContain('СРО №0000');
    expect(registryRows[7][2]).toBe(1);
    expect(registryRows[7][3]).toBe(1);
    expect(String(registryRows[7][1])).toContain('Обновлённая работа из акта');
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});
