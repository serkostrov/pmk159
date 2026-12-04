import type { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import type {
  OrganizationDto,
  Page,
  QualityDocumentDto,
  ReferenceWorkDto,
  RepresentativeDto,
} from '../src/contracts/index.js';
import { createTestApp, signIn } from './helpers.js';

/** Дата через n дней от сегодня: `YYYY-MM-DD`. */
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe('Постраничные списки: поиск, сортировка, фильтры (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app } = await createTestApp());
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.representativeDocument.deleteMany();
    await prisma.representative.deleteMany();
    await prisma.organization.deleteMany();
    await prisma.qualityDocument.deleteMany();
    await prisma.referenceWork.deleteMany();
    await app.close();
  });

  it('организации и представители: поиск по словам, фильтры, сортировка и страницы', async () => {
    const { agent } = await signIn(app);
    const names = [
      ['ООО «Альфа Строй»', 'contractor', 'г. Казань'],
      ['ООО «Бета»', 'contractor', 'г. Елабуга'],
      ['ГКУ «Гамма Строй»', 'customer', 'г. Казань'],
    ] as const;
    const orgs: OrganizationDto[] = [];
    for (const [name, kind, address] of names) {
      const res = await agent.post('/api/organizations').send({ name, kind, address }).expect(201);
      orgs.push(res.body);
    }

    // Оба слова должны найтись, в любых полях: «строй» в названии, «казань» в адресе
    let page: Page<OrganizationDto> = (
      await agent.get('/api/organizations/page').query({ q: 'строй казань' }).expect(200)
    ).body;
    expect(page.total).toBe(2);

    page = (await agent.get('/api/organizations/page').query({ kind: 'customer' }).expect(200))
      .body;
    expect(page.items.map((o) => o.name)).toEqual(['ГКУ «Гамма Строй»']);

    // Пустой фильтр из адресной строки — то же, что его нет
    page = (await agent.get('/api/organizations/page').query({ kind: '' }).expect(200)).body;
    expect(page.total).toBe(3);

    page = (
      await agent
        .get('/api/organizations/page')
        .query({ sort: 'name', dir: 'desc', pageSize: 2, page: 2 })
        .expect(200)
    ).body;
    expect(page).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page.items.map((o) => o.name)).toEqual(['ГКУ «Гамма Строй»']);

    await agent.get('/api/organizations/page').query({ sort: 'phone' }).expect(400);
    await agent.get('/api/organizations/page').query({ page: 0 }).expect(400);

    // Представители: состояние документов на сегодня
    const make = async (
      fullName: string,
      documents: { validFrom?: string; validTo?: string }[],
    ) => {
      const rep: RepresentativeDto = (
        await agent
          .post('/api/representatives')
          .send({ fullName, position: 'Прораб', organizationId: orgs[0].id })
          .expect(201)
      ).body;
      for (const [i, doc] of documents.entries()) {
        await agent
          .post(`/api/representatives/${rep.id}/documents`)
          .send({ number: `${i + 1}-П`, ...doc })
          .expect(201);
      }
      return rep;
    };
    await make('Иванов Действующий', [{ validFrom: day(-100), validTo: day(200) }]);
    await make('Петров Истекает', [{ validFrom: day(-100), validTo: day(10) }]);
    await make('Сидоров Истёк', [{ validFrom: day(-100), validTo: day(-1) }]);
    await make('Орлов Без документов', []);

    const byDocs = async (docs: string) =>
      (
        (await agent.get('/api/representatives/page').query({ docs }).expect(200))
          .body as Page<RepresentativeDto>
      ).items.map((r) => r.fullName);
    expect(await byDocs('active')).toEqual(['Иванов Действующий', 'Петров Истекает']);
    expect(await byDocs('expiring')).toEqual(['Петров Истекает']);
    expect(await byDocs('expired')).toEqual(['Сидоров Истёк']);
    expect(await byDocs('none')).toEqual(['Орлов Без документов']);

    const byOrg: Page<RepresentativeDto> = (
      await agent
        .get('/api/representatives/page')
        .query({ q: 'альфа', organizationId: orgs[0].id })
        .expect(200)
    ).body;
    expect(byOrg.total).toBe(4);
  });

  it('документы качества и Трансмет: срок, PDF, единицы и пустые значения в конце', async () => {
    const { agent } = await signIn(app);
    for (const [name, validUntil, number] of [
      ['Кабель ВВГнг 3х2,5', day(-5), '15'],
      ['Кабель ВВГнг 3х1,5', day(15), null],
      ['Цемент М500', null, '2'],
    ] as const) {
      await agent
        .post('/api/quality-documents')
        .send({ name, validUntil, number, kind: 'certificate' })
        .expect(201);
    }
    const quality = async (query: Record<string, string>) =>
      (
        (await agent.get('/api/quality-documents/page').query(query).expect(200))
          .body as Page<QualityDocumentDto>
      ).items.map((d) => d.name);

    expect(await quality({ validity: 'expired' })).toEqual(['Кабель ВВГнг 3х2,5']);
    expect(await quality({ validity: 'expiring' })).toEqual(['Кабель ВВГнг 3х1,5']);
    expect(await quality({ validity: 'unlimited' })).toEqual(['Цемент М500']);
    expect(await quality({ q: 'кабель 3х1,5' })).toEqual(['Кабель ВВГнг 3х1,5']);
    expect(await quality({ pdf: 'with' })).toEqual([]);
    // Номер — текст («2» > «15»); без номера — в конце при любом направлении
    expect(await quality({ sort: 'number', dir: 'desc' })).toEqual([
      'Цемент М500',
      'Кабель ВВГнг 3х2,5',
      'Кабель ВВГнг 3х1,5',
    ]);
    expect((await quality({ sort: 'number', dir: 'asc' })).at(-1)).toBe('Кабель ВВГнг 3х1,5');

    await agent
      .post('/api/reference-works/import')
      .send({
        quarter: '1 кв. 2027',
        rows: [
          { code: '11-01-011-01', name: 'Устройство стяжек', unit: 'м2' },
          { code: '08-02-001-01', name: 'Кладка стен', unit: 'м3' },
          { code: '11-01-036-01', name: 'Устройство покрытий из плитки', unit: 'м2' },
        ],
      })
      .expect(201);
    const works: Page<ReferenceWorkDto> = (
      await agent
        .get('/api/reference-works/page')
        .query({ quarter: '1 кв. 2027', unit: 'м2', q: 'устройство', sort: 'code' })
        .expect(200)
    ).body;
    expect(works.items.map((w) => w.code)).toEqual(['11-01-011-01', '11-01-036-01']);
    const units = await agent
      .get('/api/reference-works/units')
      .query({ quarter: '1 кв. 2027' })
      .expect(200);
    expect(units.body).toEqual(['м2', 'м3']);
  });
});
