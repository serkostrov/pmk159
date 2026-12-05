import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { createTestApp, signIn } from './helpers.js';

/** Синтетическая смета: те же заголовки, что у файлов заказчика, но без его данных. */
const ROWS = [
  ['ЛОКАЛЬНЫЙ СМЕТНЫЙ РАСЧЕТ № 02-01'],
  ['Объект', 'Школа № 5, капитальный ремонт'],
  [],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Кровля'],
  ['ГЭСН12-01-013-03', 'Утепление покрытий плитами', '100 м2', 1.2, 9000, 10800],
  ['ФСБЦ-12.2.05.08-1000', 'Плиты теплоизоляционные', 'м3', 12.24, 4000, 48960],
  ['Итого по смете', null, null, null, null, 59760],
];

function workbookBuffer(): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ROWS), 'Смета');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

const upload = (agent: ReturnType<typeof request.agent>, buffer = workbookBuffer()) =>
  agent
    .post('/api/imports')
    .field('payload', JSON.stringify({ sheetName: 'Смета' }))
    .attach('file', buffer, 'smeta.xlsx');

describe('Импорт сметы / КС-2 и профили разметки (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let files: FilesService;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
    files = app.get(FilesService);
  });

  afterAll(async () => {
    const rows = await prisma.import.findMany({ select: { fileKey: true } });
    await prisma.import.deleteMany();
    await prisma.importProfile.deleteMany();
    await prisma.constructionObject.deleteMany({ where: { name: 'Объект для загрузки КС-2' } });
    await Promise.all(rows.map((r) => files.remove(r.fileKey).catch(() => undefined)));
    await app.close();
  });

  it('без входа закрыто', async () => {
    await request(app.getHttpServer()).get('/api/imports').expect(401);
    await upload(request.agent(app.getHttpServer())).expect(401);
  });

  it('нечитаемый файл — 400 с понятным текстом', async () => {
    const { agent } = await signIn(app);
    const res = await upload(agent, Buffer.from('не Excel')).expect(400);
    expect(res.body.message).toMatch(/Не удалось прочитать/);
  });

  it('загружает смету: позиции, сумма и итоговая строка', async () => {
    const { agent } = await signIn(app);
    const res = await upload(agent).expect(201);
    const details = res.body;

    expect(details).toMatchObject({
      fileName: 'smeta.xlsx',
      kind: 'estimate',
      sheetName: 'Смета',
      positionsCount: 2,
      works: 1,
      materials: 1,
      corrections: 0,
      costSum: 59760,
      totalMatch: { label: 'Итого по смете', value: 59760 },
      header: { start: 3, end: 3, dataStart: 4 },
      meta: { kind: 'estimate', object: 'Школа № 5, капитальный ремонт' },
    });
    expect(details.mapping).toMatchObject({ code: 0, name: 1, unit: 2, qty: 3, price: 4, cost: 5 });
    expect(details.positions[0]).toMatchObject({
      kind: 'work',
      code: 'ГЭСН12-01-013-03',
      unit: '100 м2',
      qty: 1.2,
      cost: 10800,
      section: 'Раздел 1. Кровля',
    });

    const list = await agent.get('/api/imports').expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ id: details.id, positionsCount: 2, works: 1 });

    const one = await agent.get(`/api/imports/${details.id}`).expect(200);
    expect(one.body.positions).toHaveLength(2);

    const file = await agent.get(`/api/imports/${details.id}/file`).expect(200);
    expect(file.headers['content-disposition']).toMatch(/smeta\.xlsx/);
  });

  it('сохраняет профиль, обновляет его и применяет к новой загрузке', async () => {
    const { agent } = await signIn(app);
    const { body: first } = await upload(agent).expect(201);

    const profilePayload = {
      name: 'Смета школы',
      sheetName: first.sheetName,
      fingerprint: first.fingerprint,
      header: first.header,
      headerAnchor: first.header.start,
      mapping: first.mapping,
      rowRules: [{ text: 'утепление', kind: 'section' }],
    };
    const saved = await agent.post('/api/import-profiles').send(profilePayload).expect(201);
    expect(saved.body).toMatchObject({
      name: 'Смета школы',
      fingerprint: first.fingerprint,
      rowRules: [{ text: 'утепление', kind: 'section' }],
    });

    const again = await agent
      .post('/api/import-profiles')
      .send({ ...profilePayload, name: 'Смета школы (обновлено)' })
      .expect(201);
    expect(again.body.id).toBe(saved.body.id);

    const profiles = await agent.get('/api/import-profiles').expect(200);
    expect(profiles.body).toHaveLength(1);
    expect(profiles.body[0].name).toBe('Смета школы (обновлено)');

    const renamed = await agent
      .patch(`/api/import-profiles/${saved.body.id}`)
      .send({ name: 'Кровля' })
      .expect(200);
    expect(renamed.body.name).toBe('Кровля');

    const res = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета', profileId: saved.body.id }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    expect(res.body.profile).toEqual({ id: saved.body.id, name: 'Кровля' });

    await agent.delete(`/api/import-profiles/${saved.body.id}`).expect(204);
    expect((await agent.get('/api/import-profiles').expect(200)).body).toHaveLength(0);
  });

  it('без обязательных колонок или позиций импорт не сохраняется', async () => {
    const { agent } = await signIn(app);
    const before = (await agent.get('/api/imports').expect(200)).body.length;
    const missing = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета', mapping: { name: 1 } }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(400);
    expect(missing.body.message).toMatch(/Не размечены колонки: Шифр/);

    const outside = await agent
      .post('/api/imports')
      .field(
        'payload',
        JSON.stringify({ sheetName: 'Смета', header: { start: 500, end: 500, dataStart: 501 } }),
      )
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(400);
    expect(outside.body.message).toMatch(/за пределами листа/);
    expect((await agent.get('/api/imports').expect(200)).body).toHaveLength(before);
  });

  it('удаление импорта убирает запись и файл', async () => {
    const { agent } = await signIn(app);
    const { body } = await upload(agent).expect(201);
    await agent.delete(`/api/imports/${body.id}`).expect(204);
    await agent.get(`/api/imports/${body.id}`).expect(404);
    const list = await agent.get('/api/imports').expect(200);
    expect(list.body.map((i: { id: string }) => i.id)).not.toContain(body.id);
  });

  it('привязывает к объекту прямо при загрузке, неизвестный объект — 400', async () => {
    const { agent } = await signIn(app);
    const object = await agent
      .post('/api/objects')
      .send({ name: 'Объект для загрузки КС-2', copies: 4 })
      .expect(201);
    const bound = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета', objectId: object.body.id }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    expect(bound.body.objectId).toBe(object.body.id);

    // Акты, построенные из импорта, получают тот же объект
    const acts = await agent.get(`/api/imports/${bound.body.id}/acts`).expect(200);
    expect(acts.body.length).toBeGreaterThan(0);
    expect(acts.body.every((a: { objectId: string | null }) => a.objectId === object.body.id)).toBe(
      true,
    );

    const before = (await agent.get('/api/imports').expect(200)).body.length;
    const missing = await agent
      .post('/api/imports')
      .field(
        'payload',
        JSON.stringify({ sheetName: 'Смета', objectId: '00000000-0000-4000-8000-000000000000' }),
      )
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(400);
    expect(missing.body.message).toMatch(/Объект не найден/);
    expect((await agent.get('/api/imports').expect(200)).body).toHaveLength(before);
  });
});
