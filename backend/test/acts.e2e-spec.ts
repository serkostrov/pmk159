import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { createTestApp, signIn } from './helpers.js';

/** Синтетическая КС-2: работы, поправка, материалы, замена, расходник. */
const ROWS = [
  ['ЛОКАЛЬНЫЙ СМЕТНЫЙ РАСЧЕТ № 02-01'],
  ['Объект', 'Школа № 5, капитальный ремонт'],
  [],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Полы'],
  ['Полы кухни'],
  ['ГЭСН11-01-011-01', 'Устройство стяжек: цементных толщиной 20 мм', '100 м2', 0.16, 9000, 1440],
  [
    'ГЭСН11-01-011-02',
    'На каждые 5 мм изменения толщины добавлять к норме 11-01-011-01',
    '100 м2',
    0.16,
    700,
    112,
  ],
  ['ФСБЦ-04.3.01.09-0015', 'Раствор готовый кладочный, цементный, М150', 'м3', 0.102, 3000, 306],
  ['ФСБЦ-04.3.01.09-0014', 'Раствор кладочный прежний', 'м3', -0.05, 3000, -150],
  ['ФСБЦ-01.7.17.06-0061', 'Круг алмазный отрезной сегментный', 'шт', 1, 500, 500],
  ['ГЭСН11-01-047-01', 'Устройство покрытий из плит керамогранитных', '100 м2', 0.072, 25000, 1800],
  ['ФСБЦ-06.2.05.03-0002', 'Плитка керамогранитная', 'м2', 7.344, 400, 2937.6],
  ['Итого по смете', null, null, null, null, 6945.6],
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

describe('Акты АОСР и правила (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.act.deleteMany();
    await prisma.import.deleteMany();
    await prisma.workLink.deleteMany();
    await prisma.placeRule.deleteMany();
    await prisma.spRule.deleteMany();
    await app.close();
  });

  it('без входа закрыто', async () => {
    await request(app.getHttpServer()).get('/api/imports/x/acts').expect(401);
  });

  it('акты собираются из позиций импорта: объём, материалы, поправка', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const res = await agent.get(`/api/imports/${id}/acts`).expect(200);
    const acts = res.body as Array<Record<string, unknown>>;

    expect(acts).toHaveLength(2);
    expect(acts[0]).toMatchObject({
      number: '1',
      works: 'устройство стяжек: цементных толщиной 20 мм, 16м2',
      scheme: null,
      status: 'ready',
    });
    expect(acts[0]?.materials).toEqual([
      expect.objectContaining({ name: 'Раствор готовый кладочный, цементный, М150' }),
    ]);
    expect(acts[1]?.works).toBe('устройство покрытий из плит керамогранитных, 7,2м2');
    expect(acts[0]?.subsection).toBe('Полы кухни');

    // Повторный запрос не плодит акты и не трогает правки
    const again = await agent.get(`/api/imports/${id}/acts`).expect(200);
    expect(again.body).toHaveLength(2);
  });

  it('правка акта сохраняется, номер — строка «4А», дубль номера — 409', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const [first, second] = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;

    const edited = await agent
      .patch(`/api/acts/${first.id}`)
      .send({ number: '4А', works: 'стяжка 16 м2', scheme: 'Схема на стяжку' })
      .expect(200);
    expect(edited.body).toMatchObject({ number: '4А', works: 'стяжка 16 м2' });

    await agent.patch(`/api/acts/${second.id}`).send({ number: '4А' }).expect(409);

    const list = await agent.get(`/api/imports/${id}/acts`).expect(200);
    expect(list.body.find((a: { id: string }) => a.id === first.id)).toMatchObject({
      number: '4А',
      works: 'стяжка 16 м2',
    });
  });

  it('связи работ (п.7) применяются к актам; без связи пункт пустой', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);

    let acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts[0].subsequent).toBeNull();

    await agent
      .post('/api/work-links')
      .send({
        field: 'name',
        from: 'устройство стяжек: цементных толщиной 20 мм',
        to: 'Устройство покрытий из плит керамогранитных',
      })
      .expect(201);

    // Новый импорт с той же работой — п.7 заполняется по связи
    const { id: other } = await upload(agent);
    acts = (await agent.get(`/api/imports/${other}/acts`).expect(200)).body;
    expect(acts[0].subsequent).toBe('устройство покрытий из плит керамогранитных');

    const links = await agent.get('/api/work-links').expect(200);
    expect(links.body).toHaveLength(1);
    await agent.delete(`/api/work-links/${links.body[0].id}`).expect(204);
  });

  it('правило места меняет п.1 и схему', async () => {
    const { agent } = await signIn(app);
    await agent
      .post('/api/place-rules')
      .send({ source: 'Полы кухни', place: 'кухни первого этажа' })
      .expect(201);
    const { id } = await upload(agent);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts[0]?.subsection).toBe('Полы кухни');
    // Место из справочника — в п.1 после наименования, как в «Копии автозаполнения»
    expect(acts[0]?.works).toBe(
      'устройство стяжек: цементных толщиной 20 мм кухни первого этажа, 16м2',
    );
    const rules = await agent.get('/api/place-rules').expect(200);
    await agent.delete(`/api/place-rules/${rules.body[0].id}`).expect(204);
  });

  it('ручная перепривязка материала: в другой акт и «без акта»', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const [first, second] = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    const material = first.materials[0];

    await agent
      .patch(`/api/imports/${id}/acts/materials`)
      .send({ positionId: material.positionId, actId: second.id })
      .expect(200);
    let acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts.find((a: { id: string }) => a.id === first.id).materials).toHaveLength(0);
    expect(acts.find((a: { id: string }) => a.id === second.id).materials).toHaveLength(2);

    await agent
      .patch(`/api/imports/${id}/acts/materials`)
      .send({ positionId: material.positionId, actId: null })
      .expect(200);
    acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts.find((a: { id: string }) => a.id === second.id).materials).toHaveLength(1);
    // Отвязанный вручную материал виден в сводке, а не теряется
    const overview = await agent.get(`/api/imports/${id}/acts/overview`).expect(200);
    expect(overview.body.unlinkedMaterials).toEqual([
      expect.objectContaining({ positionId: material.positionId, reason: 'отвязан вручную' }),
    ]);

    await agent
      .patch(`/api/imports/${id}/acts/materials`)
      .send({ positionId: material.positionId, actId: first.id })
      .expect(200);
    const back = await agent.get(`/api/imports/${id}/acts/overview`).expect(200);
    expect(back.body.unlinkedMaterials).toEqual([]);
  });

  it('отметки «напечатан» и «скачан» ставятся и снимаются; без «скачан» акт снова правится', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const [first, second] = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;

    await agent
      .patch(`/api/imports/${id}/acts/marks`)
      .send({ actIds: [first.id] })
      .expect(400);
    const set = await agent
      .patch(`/api/imports/${id}/acts/marks`)
      .send({ actIds: [first.id, second.id], printed: true, exported: true })
      .expect(200);
    expect(set.body.updated).toBe(2);
    let acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts[0].printedAt).not.toBeNull();
    expect(acts[0].exportedAt).not.toBeNull();
    await agent.patch(`/api/acts/${first.id}`).send({ works: 'правка' }).expect(409);

    await agent
      .patch(`/api/imports/${id}/acts/marks`)
      .send({ actIds: [first.id], exported: false })
      .expect(200);
    acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts[0].exportedAt).toBeNull();
    expect(acts[0].printedAt).not.toBeNull();
    expect(acts[1].exportedAt).not.toBeNull();
    await agent.patch(`/api/acts/${first.id}`).send({ works: 'правка' }).expect(200);
  });

  it('удалённый акт не возвращается при следующем открытии', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const [first] = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    await agent.delete(`/api/acts/${first.id}`).expect(204);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts).toHaveLength(1);
    expect(acts.some((a: { id: string }) => a.id === first.id)).toBe(false);
  });

  it('сводка и пересборка актов', async () => {
    const { agent } = await signIn(app);
    const { id } = await upload(agent);
    const overview = await agent.get(`/api/imports/${id}/acts/overview`).expect(200);
    expect(overview.body).toMatchObject({ total: 2, ready: 2, needsScheme: 0 });

    const [first] = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    await agent.patch(`/api/acts/${first.id}`).send({ works: 'изменено' }).expect(200);
    const recreated = await agent.post(`/api/imports/${id}/acts/recreate`).expect(201);
    expect(recreated.body).toHaveLength(2);
    expect(recreated.body[0].works).toBe('устройство стяжек: цементных толщиной 20 мм, 16м2');
  });

  it('правила СП: сохранение и применение', async () => {
    const { agent } = await signIn(app);
    await agent
      .post('/api/sp-rules')
      .send({ prefix: '11', standards: 'СП 12-135-2003 «Безопасность труда в строительстве»' })
      .expect(201);
    const { id } = await upload(agent);
    const acts = (await agent.get(`/api/imports/${id}/acts`).expect(200)).body;
    expect(acts[0].standards).toBe('СП 12-135-2003 «Безопасность труда в строительстве»');
    const rules = await agent.get('/api/sp-rules').expect(200);
    await agent.delete(`/api/sp-rules/${rules.body[0].id}`).expect(204);
  });
});
