import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { createTestApp, signIn } from './helpers.js';

const ROWS = [
  ['Объект', 'Школа № 5'],
  ['АКТ о приемке выполненных работ № 1', '30.04.2025', null, '01.04.2025', '30.04.2025'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Полы'],
  ['Кухня'],
  ['ГЭСН11-01-011-01', 'Работа А', '100 м2', 0.1, 1000, 100],
  ['ФСБЦ-01.1.01.01-0001', 'Материал А', 'м2', 1, 10, 10],
  ['ГЭСН11-01-047-01', 'Работа Б', '100 м2', 0.2, 2000, 400],
  ['ФСБЦ-01.1.01.01-0002', 'Материал Б', 'м2', 2, 20, 40],
  ['ГЭСН15-01-019-05', 'Работа В', '100 м2', 0.3, 3000, 900],
  ['ФСБЦ-01.1.01.01-0003', 'Материал В', 'м2', 3, 30, 90],
  ['Итого по смете', null, null, null, null, 1540],
];

function workbookBuffer(): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ROWS), 'Смета');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

async function upload(agent: ReturnType<typeof request.agent>) {
  const res = await agent
    .post('/api/imports')
    .field('payload', JSON.stringify({ sheetName: 'Смета' }))
    .attach('file', workbookBuffer(), 'smeta.xlsx')
    .expect(201);
  return res.body as { id: string };
}

describe('Реестр актов: объединение, номера, даты (e2e)', () => {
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
    await Promise.all(imports.map((i) => files.remove(i.fileKey).catch(() => undefined)));
    await app.close();
  });

  it('объединяет акты: п.1, материалы, даты, ручные привязки и п.7 соседа', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    const [a, b, c] = acts;

    // Ручная привязка материала из третьего акта к первому (ручное действие ПТО)
    await agent
      .patch(`/api/imports/${id}/acts/materials`)
      .send({ positionId: c.materials[0].positionId, actId: a.id })
      .expect(200);

    await agent
      .patch(`/api/acts/${a.id}`)
      .send({ startDate: '2025-04-05', endDate: '2025-04-06' })
      .expect(200);
    await agent
      .patch(`/api/acts/${b.id}`)
      .send({ startDate: '2025-04-01', endDate: '2025-04-02' })
      .expect(200);

    // Сосед слева, который ссылался на первый акт
    await prisma.act.create({
      data: {
        importId: id,
        workPositionId: 'manual-previous',
        number: '0',
        works: 'Предыдущая работа',
        // п.7 — название работы без объёма, как его ставят правила связей
        subsequent: a.works.replace(/, [\d,]+\S*$/, ''),
        order: -1,
      },
    });

    const merged = await agent
      .post(`/api/imports/${id}/acts/merge`)
      .send({ actIds: [a.id, b.id] })
      .expect(201);
    const result = merged.body as Array<Record<string, unknown>>;
    const target = result.find((act) => act.id === a.id) as Record<string, unknown> | undefined;
    expect(target).toBeDefined();
    if (!target) throw new Error('Объединённого акта нет в ответе');

    expect(target.works).toBe(`${a.works}, ${b.works}`);
    expect((target.materials as unknown[]).length).toBe(3); // m1 + m2 + материал из C
    expect(target.startDate).toBe('2025-04-01');
    expect(target.endDate).toBe('2025-04-06');
    expect(result).toHaveLength(3); // предыдущий + объединённый + третий

    const previous = result.find((act) => act.works === 'Предыдущая работа');
    expect(previous).toBeDefined();
    expect(previous?.subsequent).toBe(`${a.works}, ${b.works}`);

    // Ручная привязка материала сохранилась в объединённом акте
    expect((target.materials as Array<{ positionId: string }>).map((m) => m.positionId)).toContain(
      c.materials[0].positionId,
    );
  });

  it('перенумеровывает только незафиксированные номера', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    const [a, b, c] = acts;

    await agent.patch(`/api/acts/${b.id}`).send({ number: '7', numberLocked: true }).expect(200);
    const renumbered = await agent
      .post(`/api/imports/${id}/acts/renumber`)
      .send({ start: 1 })
      .expect(201);
    const byId = Object.fromEntries(
      renumbered.body.map((act: { id: string; number: string }) => [act.id, act.number]),
    );
    expect(byId[a.id]).toBe('1');
    expect(byId[b.id]).toBe('7');
    expect(byId[c.id]).toBe('2');

    // Удаление первого: зафиксированный 7 остаётся, третий получает 1
    await agent.delete(`/api/acts/${a.id}`).expect(204);
    const after = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    const afterById = Object.fromEntries(
      after.map((act: { id: string; number: string }) => [act.id, act.number]),
    );
    expect(afterById[b.id]).toBe('7');
    expect(afterById[c.id]).toBe('1');
  });

  it('даты не выходят за период КС-2, режим и праздники учитываются', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const res = await agent
      .post(`/api/imports/${id}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 2 })
      .expect(201);
    expect(res.body).toMatchObject({
      assigned: 3,
      unassigned: 0,
      periodFrom: '2025-04-01',
      periodTo: '2025-04-30',
    });
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    for (const act of acts) {
      expect(act.startDate >= '2025-04-01' && act.startDate <= '2025-04-30').toBe(true);
      expect(act.endDate).toBe(act.startDate);
    }
    expect(acts.map((a: { startDate: string }) => a.startDate)).toEqual([
      '2025-04-01',
      '2025-04-01',
      '2025-04-02',
    ]);

    // Новая расстановка с поздним стартом: кому не хватило дней — без даты, а не со старой
    const late = await agent
      .post(`/api/imports/${id}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1, startDate: '2025-04-30' })
      .expect(201);
    expect(late.body).toMatchObject({ assigned: 1, unassigned: 2 });
    const after = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(after.map((a: { startDate: string | null }) => a.startDate)).toEqual([
      '2025-04-30',
      null,
      null,
    ]);
  });

  it('удалённые все акты не собираются заново сами — только «Пересобрать»', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    for (const act of acts) await agent.delete(`/api/acts/${act.id}`).expect(204);
    expect((await agent.get(`/api/imports/${id}/acts`).expect(200)).body).toEqual([]);
    const rebuilt = await agent.post(`/api/imports/${id}/acts/recreate`).expect(201);
    expect(rebuilt.body).toHaveLength(acts.length);
  });

  it('200+ актов: перенумерация и даты выдерживают объём', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const base = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    const extra = Array.from({ length: 247 }, (_, i) => ({
      importId: id,
      workPositionId: `manual-${i}`,
      number: String(i + 10),
      works: `Ручной акт ${i + 1}`,
      order: base.length + i,
      materials: [],
      standards: '',
      status: 'ready',
      notes: [],
      manualMaterials: {},
    }));
    await prisma.act.createMany({ data: extra });

    const renumbered = await agent
      .post(`/api/imports/${id}/acts/renumber`)
      .send({ start: 1 })
      .expect(201);
    expect(renumbered.body).toHaveLength(250);
    expect(
      renumbered.body
        .map((a: { number: string }) => a.number)
        .sort((x: string, y: string) => Number(x) - Number(y)),
    ).toEqual(Array.from({ length: 250 }, (_, i) => String(i + 1)));

    const dates = await agent
      .post(`/api/imports/${id}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 20 })
      .expect(201);
    expect(dates.body.assigned).toBe(250);
    expect(dates.body.unassigned).toBe(0);
    expect(dates.body.dates.length).toBeGreaterThan(10);
    const last = dates.body.dates.at(-1);
    expect(last <= '2025-04-30').toBe(true);
  });

  it('ручной акт создаётся и получает свободный номер', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    await agent.get(`/api/imports/${id}/acts`).expect(200);
    const created = await agent
      .post(`/api/imports/${id}/acts`)
      .send({ works: 'Дополнительный акт' })
      .expect(201);
    expect(created.body).toMatchObject({ works: 'Дополнительный акт', number: '4' });
  });

  it('журнал: правка акта — «было → стало», объединение и пересборка записаны', async () => {
    const { agent, user } = await signIn(app);
    const { id } = await upload(agent);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    const [a, b] = acts;
    await agent
      .patch(`/api/acts/${a.id}`)
      .send({ works: 'Новый п.1', startDate: '2025-04-02' })
      .expect(200);
    const update = await prisma.auditLog.findFirstOrThrow({
      where: { action: 'act.update', entityId: a.id },
    });
    expect(update.userId).toBe(user.id);
    expect(update.importId).toBe(id);
    expect(update.summary).toBe(`Акт №${a.number} — изменены: дата начала, п.1 работы`);
    expect(update.changes).toMatchObject({ works: [a.works, 'Новый п.1'] });

    await agent
      .post(`/api/imports/${id}/acts/merge`)
      .send({ actIds: [a.id, b.id] })
      .expect(201);
    await agent.post(`/api/imports/${id}/acts/recreate`).expect(201);
    const rows = await prisma.auditLog.findMany({
      where: { importId: id },
      orderBy: { createdAt: 'asc' },
    });
    expect(rows.map((r) => r.action)).toEqual(['act.update', 'act.merge', 'act.recreate']);
    expect(rows[1]?.summary).toBe('Объединены акты: 2 → 1');
  });
});
