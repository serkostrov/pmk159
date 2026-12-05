import type { NestExpressApplication } from '@nestjs/platform-express';
import * as XLSX from 'xlsx';
import { FilesService } from '../src/common/files/files.service.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import type { ActDto, ObjectDetails, RepresentativeDto } from '../src/contracts/index.js';
import { createTestApp, signIn } from './helpers.js';

const ROWS = [
  ['Объект', 'Школа № 5'],
  ['АКТ о приемке выполненных работ № 1', '30.04.2025', null, '01.04.2025', '30.04.2025'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Полы'],
  ['Кухня'],
  ['ГЭСН11-01-011-01', 'Работа А', '100 м2', 0.1, 1000, 100],
  ['ФЭСН11-01-047-01', 'Работа Б', '100 м2', 0.2, 2000, 400],
];

const workbookBuffer = () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ROWS), 'Смета');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

describe('Справочник объекта и участников (e2e)', () => {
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

  it('проверяет ИНН и ОГРН и ведёт организации, объект и представителей', async () => {
    const { agent } = await signIn(app);

    await agent
      .post('/api/organizations')
      .send({ name: 'ООО «Ошибка»', kind: 'contractor', inn: '7700000017' })
      .expect(400);

    const customer = await agent
      .post('/api/organizations')
      .send({
        name: 'ГКУ «Тестовый заказчик»',
        kind: 'customer',
        inn: '7700000016',
        ogrn: '1027700000019',
        address: 'г. Казань, ул. Тестовая, д. 1',
      })
      .expect(201);
    const contractor = await agent
      .post('/api/organizations')
      .send({
        name: 'ООО «ПМК №159»',
        kind: 'contractor',
        inn: '7700000023',
        ogrn: '1027700000020',
      })
      .expect(201);

    const representative = (
      await agent
        .post('/api/representatives')
        .send({
          fullName: 'Иванов И.И.',
          position: 'Прораб строительного участка',
          organizationId: contractor.body.id,
        })
        .expect(201)
    ).body as RepresentativeDto;
    expect(representative.headerText).toContain('Прораб строительного участка');
    expect(representative.signatureText).toBe('Прораб строительного участка Иванов И.И.');

    const document = (
      await agent
        .post(`/api/representatives/${representative.id}/documents`)
        .send({
          kind: 'order',
          number: '10/2024',
          issuedAt: '2024-06-17',
          validFrom: '2025-01-01',
          validTo: '2025-12-31',
        })
        .expect(201)
    ).body;

    const object = (
      await agent
        .post('/api/objects')
        .send({
          name: 'Капитальный ремонт школы № 5',
          address: 'с. Тестовое, ул. Школьная, д. 1',
          institutionType: 'ГКУ',
          contractType: 'Договор субподряда',
          contractNumber: '01-ТЕСТ/25',
          contractDate: '2025-03-19',
          copies: 4,
          additionalInfo: 'нет',
          customerId: customer.body.id,
          contractorId: contractor.body.id,
        })
        .expect(201)
    ).body as ObjectDetails;

    const assigned = (
      await agent
        .put(`/api/objects/${object.id}/representatives`)
        .send({ assignments: [{ role: 'contractor', representativeId: representative.id }] })
        .expect(200)
    ).body as ObjectDetails;
    expect(assigned.representatives).toHaveLength(1);
    expect(assigned.representatives[0].role).toBe('contractor');

    const imported = await agent
      .post('/api/imports')
      .field('payload', JSON.stringify({ sheetName: 'Смета' }))
      .attach('file', workbookBuffer(), 'smeta.xlsx')
      .expect(201);
    const importId = imported.body.id as string;

    await agent.patch(`/api/imports/${importId}/object`).send({ objectId: object.id }).expect(200);

    const dates = await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1 })
      .expect(201);
    // Договор от 19.03 раньше периода КС-2 (апрель) — даты не выходят за период
    expect(dates.body.start).toBe('2025-04-01');

    // Договор внутри периода — старт с даты договора
    const objectPatch = {
      name: object.name,
      institutionType: 'ГКУ',
      contractNumber: '01-ТЕСТ/25',
      contractDate: '2025-04-14',
      customerId: customer.body.id,
      contractorId: contractor.body.id,
    };
    await agent.patch(`/api/objects/${object.id}`).send(objectPatch).expect(200);
    const fromContract = await agent
      .post(`/api/imports/${importId}/acts/dates`)
      .send({ mode: 'mon-fri', perDay: 1 })
      .expect(201);
    expect(fromContract.body.start).toBe('2025-04-14');

    const acts = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as ActDto[];
    expect(acts[0].objectId).toBe(object.id);
    expect(acts[0].startDate).toBe('2025-04-14');
    expect(acts[0].representativeWarnings).toEqual([]);

    // Работы начаты в декабре, акт подписан в январе: приказ истёк к окончанию — предупреждение
    await agent
      .patch(`/api/acts/${acts[0].id}`)
      .send({ startDate: '2025-12-29', endDate: '2026-01-12' })
      .expect(200);
    const spanning = (await agent.get(`/api/imports/${importId}/acts`).expect(200))
      .body as ActDto[];
    expect(spanning.find((act) => act.id === acts[0].id)?.representativeWarnings).toHaveLength(1);

    // Акт на стыке лет: приказ 2025 года на 10.01.2026 не действует
    await agent
      .patch(`/api/acts/${acts[0].id}`)
      .send({ startDate: '2026-01-10', endDate: '2026-01-10' })
      .expect(200);
    const warned = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as ActDto[];
    const warnedAct = warned.find((act) => act.id === acts[0].id);
    expect(warnedAct?.representativeWarnings.length).toBeGreaterThan(0);
    expect(warnedAct?.representativeWarnings[0]).toContain('не действует');

    // Продлили приказ — предупреждение снялось
    await agent
      .patch(`/api/representatives/${representative.id}/documents/${document.id}`)
      .send({
        kind: 'order',
        number: '10/2024',
        issuedAt: '2024-06-17',
        validFrom: '2025-01-01',
        validTo: '2026-12-31',
      })
      .expect(200);
    const clean = (await agent.get(`/api/imports/${importId}/acts`).expect(200)).body as ActDto[];
    expect(clean.find((act) => act.id === acts[0].id)?.representativeWarnings).toEqual([]);

    // Представителя, назначенного на объект, удалить нельзя: шапка актов осталась бы без него
    const blocked = await agent.delete(`/api/representatives/${representative.id}`).expect(409);
    expect(blocked.body.message).toContain('Капитальный ремонт школы № 5');
  });

  it('импортирует организации: обновляет по ИНН и пропускает дубли', async () => {
    const { agent } = await signIn(app);
    const rows = [
      {
        name: 'ПАО «Сбербанк»',
        kind: 'other',
        inn: '7707083893',
        ogrn: '1027700132195',
        address: 'г. Москва, ул. Вавилова, д. 19',
      },
      {
        name: 'ПАО «Сбербанк»',
        kind: 'other',
        inn: '7707083893',
        ogrn: '1027700132195',
        address: 'г. Москва, ул. Вавилова, д. 19, стр. 1',
      },
    ];
    const result = await agent
      .post('/api/organizations/import')
      .send({ rows, updateExisting: true })
      .expect(201);
    expect(result.body.created).toBe(1);
    expect(result.body.updated).toBe(1);
    expect(result.body.errors).toEqual([]);

    const found = await agent
      .get('/api/organizations')
      .expect(200)
      .then((res) => res.body.find((row: { inn: string }) => row.inn === '7707083893'));
    expect(found.address).toContain('стр. 1');
  });
  it('импорт организаций не сбрасывает вид, проставленный вручную', async () => {
    const { agent } = await signIn(app);
    const org = await agent
      .post('/api/organizations')
      .send({ name: 'ООО «Вид не трогать»', kind: 'general_contractor', inn: '1603002962' })
      .expect(201)
      .then((res) => res.body);
    await agent
      .post('/api/organizations/import')
      .send({
        rows: [{ name: 'ООО «Вид не трогать»', kind: 'other', inn: '1603002962' }],
        updateExisting: true,
      })
      .expect(201);
    const after = await agent
      .get('/api/organizations')
      .expect(200)
      .then((res) => res.body.find((row: { id: string }) => row.id === org.id));
    expect(after.kind).toBe('general_contractor');
  });

  it('импортирует объекты: участники по ИНН и названию, дубль обновляется без затирания', async () => {
    const { agent } = await signIn(app);
    const customer = await agent
      .post('/api/organizations')
      .send({ name: 'ГКУ «ГИСУ РТ импорт»', kind: 'customer', inn: '1654006250' })
      .expect(201)
      .then((res) => res.body);

    const first = await agent
      .post('/api/objects/import')
      .send({
        rows: [
          {
            name: 'Сабинская ЦРБ — импорт',
            address: 'пгт Богатые Сабы, ул. Тукая, д. 3',
            institutionType: 'ГКУ',
            contractNumber: '13',
            contractDate: '2025-03-31',
            copies: 4,
            customer: '1654006250',
            contractor: 'ООО «Нет в справочнике»',
          },
          { name: 'Новомичанский СДК — импорт', customer: 'гку "гису рт импорт"' },
        ],
        updateExisting: true,
      })
      .expect(201)
      .then((res) => res.body);
    expect(first.created).toBe(2);
    expect(first.errors).toEqual([]);
    expect(first.warnings).toHaveLength(1);
    expect(first.warnings[0].message).toContain('Нет в справочнике');

    const list = await agent
      .get('/api/objects')
      .expect(200)
      .then((res) => res.body);
    const crb = list.find((o: { name: string }) => o.name === 'Сабинская ЦРБ — импорт');
    const details = await agent
      .get(`/api/objects/${crb.id}`)
      .expect(200)
      .then((res) => res.body);
    expect(details.customer.id).toBe(customer.id);
    expect(details.contractDate).toBe('2025-03-31');
    expect(details.institutionType).toBe('ГКУ');

    // Повтор с тем же наименованием: обновляет, пустые поля ничего не затирают
    const second = await agent
      .post('/api/objects/import')
      .send({
        rows: [{ name: 'сабинская црб — импорт', contractNumber: '14' }],
        updateExisting: true,
      })
      .expect(201)
      .then((res) => res.body);
    expect(second).toMatchObject({ created: 0, updated: 1 });
    const updated = await agent
      .get(`/api/objects/${crb.id}`)
      .expect(200)
      .then((res) => res.body);
    expect(updated.contractNumber).toBe('14');
    expect(updated.address).toContain('Тукая');
    expect(updated.customer.id).toBe(customer.id);
  });
});
