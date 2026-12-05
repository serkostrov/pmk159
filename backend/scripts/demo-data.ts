/**
 * Демо-данные для показа интерфейса: наполняет **пустую** базу через API, как обычный клиент.
 * Все организации, люди, ИНН и сметы — вымышленные.
 *
 * Запуск (бэкенд на демо-базе уже поднят, пользователь создан `pnpm db:seed`):
 *   DEMO_API=http://localhost:3002 DEMO_EMAIL=demo@idmaster.local DEMO_PASSWORD=demo-password \
 *     pnpm --filter backend demo:fill
 * Второй пользователь для показа ролей: user@idmaster.local; выданный пароль user-password
 * скрипт сам меняет на user-password-2 (снимает обязательную смену пароля).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';
import { DEMO_ORGS, demoOrgByKey } from './demo-world.js';

const API = process.env.DEMO_API ?? 'http://localhost:3002';
const EMAIL = process.env.DEMO_EMAIL ?? 'demo@idmaster.local';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'demo-password';

let cookie = '';

async function call<T = { id: string }>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: { cookie } };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers = { ...init.headers, 'content-type': 'application/json' };
  }
  const res = await fetch(`${API}/api${path}`, init);
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text}`);
  return (text ? JSON.parse(text) : undefined) as T;
}

const isoDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

// ── Смета КС-2 ──────────────────────────────────────────────────────────────

type Row = (string | number | null)[];
const W = (code: string, name: string, unit: string, qty: number, price: number): Row => [
  code,
  name,
  unit,
  qty,
  price,
  Math.round(qty * price * 100) / 100,
];

const KS2_ROWS: Row[] = [
  ['Объект', 'Капитальный ремонт сельского дома культуры, с. Луговое'],
  ['АКТ о приемке выполненных работ № 3', '31.03.2026', null, '02.03.2026', '31.03.2026'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Демонтажные работы'],
  ['Кровля'],
  W('ГЭСНр58-1-1', 'Разборка покрытий кровель из листовой стали', '100 м2', 2.4, 18450),
  W('ГЭСНр58-12-1', 'Разборка обрешётки из брусков с прозорами', '100 м2', 2.4, 9870),
  ['Входная группа'],
  W('ГЭСНр69-9-1', 'Разборка бетонных ступеней и площадок крыльца', '1 м3', 3.6, 4120),
  ['Раздел 2. Кровля'],
  ['Кровля'],
  W('ГЭСН10-01-082-01', 'Устройство обрешётки сплошной из досок', '100 м2', 2.4, 31250),
  W('ФСБЦ-11.1.03.06-0095', 'Доска обрезная хвойных пород толщ. 25 мм', 'м3', 6.2, 18900),
  W('ГЭСН12-01-007-01', 'Устройство кровель из металлочерепицы', '100 м2', 2.4, 41800),
  W('ФСБЦ-08.3.07.01-0071', 'Металлочерепица с полимерным покрытием толщ. 0,5 мм', 'м2', 252, 685),
  W('ФСБЦ-08.3.07.01-0071', 'Металлочерепица с полимерным покрытием толщ. 0,45 мм', 'м2', -12, 640),
  W(
    'ГЭСН12-01-015-01',
    'Устройство мелких покрытий из листовой оцинкованной стали',
    '100 м2',
    0.18,
    52400,
  ),
  W('ФСБЦ-08.3.05.02-0101', 'Сталь листовая оцинкованная толщ. 0,5 мм', 'т', 0.08, 98500),
  W(
    'ГЭСН12-01-028-01',
    'Устройство водосточных систем из оцинкованной стали',
    '100 м',
    0.62,
    38700,
  ),
  W('ФСБЦ-08.3.07.02-0011', 'Желоб водосточный оцинкованный d125', 'м', 62, 540),
  ['Раздел 3. Фасад'],
  ['Входная группа'],
  W('ГЭСН06-01-001-01', 'Устройство бетонной подготовки крыльца', '100 м3', 0.036, 145200),
  W('ФСБЦ-04.1.02.05-0006', 'Смесь бетонная тяжёлого бетона B15', 'м3', 3.7, 6950),
  W(
    'ГЭСН11-01-047-01',
    'Облицовка ступеней и площадок керамогранитными плитами',
    '100 м2',
    0.28,
    96300,
  ),
  W('ФСБЦ-06.2.02.01-0047', 'Плиты керамогранитные противоскользящие 300×300 мм', 'м2', 29.4, 1280),
  ['Стены'],
  W('ГЭСН26-01-041-01', 'Утепление фасадов плитами из минеральной ваты', '1 м3', 18, 3210),
  W('ФСБЦ-12.2.05.04-0031', 'Плиты минераловатные фасадные «ТеплоФас 135»', 'м3', 18.9, 7480),
  W(
    'ГЭСН15-01-090-01',
    'Устройство вентилируемого фасада с облицовкой керамогранитом',
    '100 м2',
    1.2,
    212400,
  ),
  W('ФСБЦ-06.2.02.01-0052', 'Плиты керамогранитные фасадные 600×600 мм', 'м2', 126, 1640),
  ['Раздел 4. Внутренние работы'],
  ['Зрительный зал'],
  W('ГЭСН15-02-016-03', 'Штукатурка поверхностей стен гипсовыми смесями', '100 м2', 3.6, 28600),
  W('ФСБЦ-04.3.02.09-0102', 'Смесь штукатурная гипсовая', 'т', 3.2, 9850),
  W('ГЭСН15-04-005-03', 'Окраска стен водно-дисперсионными составами', '100 м2', 3.6, 14200),
  W('ФСБЦ-14.4.02.04-0141', 'Краска водно-дисперсионная интерьерная', 'т', 0.12, 186000),
  W('ГЭСН11-01-011-01', 'Устройство стяжек цементных толщиной 20 мм', '100 м2', 2.1, 21800),
  W(
    'ГЭСН11-01-011-02',
    'На каждые 5 мм изменения толщины стяжки добавлять или исключать к норме 11-01-011-01',
    '100 м2',
    2.1,
    4300,
  ),
  W('ФСБЦ-04.3.01.09-0014', 'Смесь сухая для стяжки пола М150', 'т', 8.4, 5400),
  W('ГЭСН11-01-036-01', 'Устройство покрытий из линолеума на клею', '100 м2', 2.1, 18900),
  W('ФСБЦ-11.3.02.03-0021', 'Линолеум коммерческий гетерогенный толщ. 2 мм', 'м2', 218, 940),
  ['Фойе'],
  W('ГЭСН15-01-019-05', 'Облицовка стен керамической плиткой', '100 м2', 0.46, 98400),
  W('ФСБЦ-06.2.01.02-0012', 'Плитка керамическая глазурованная 200×300 мм', 'м2', 48, 820),
  W('ГЭСН10-01-039-01', 'Установка блоков дверных в каменных стенах', '100 м2', 0.08, 186500),
  W('ФСБЦ-11.2.13.04-0011', 'Блок дверной противопожарный EI 30', 'шт', 2, 28400),
  ['Раздел 5. Электромонтажные работы'],
  ['Зрительный зал'],
  W('ГЭСНм08-02-409-01', 'Прокладка гофрированных ПВХ-труб по стенам', '100 м', 4.2, 9650),
  W('ФСБЦ-24.3.05.02-0004', 'Труба гофрированная ПВХ d20 мм', '10 м', 43, 145),
  W('ГЭСНм08-02-412-01', 'Затягивание провода в проложенные трубы', '100 м', 4.5, 7840),
  W('ФСБЦ-21.1.06.10-0402', 'Кабель силовой ВВГнг(А)-LS 3×2,5', '1000 м', 0.46, 98400),
  W('ГЭСНм08-03-591-01', 'Установка светильников светодиодных потолочных', '100 шт', 0.24, 48200),
  W('ФСБЦ-62.4.03.01-0012', 'Светильник светодиодный 36 Вт IP40', 'шт', 24, 2150),
  W('ФСБЦ-01.7.11.07-0034', 'Круг отрезной по металлу 125 мм', 'шт', 10, 85),
];

/** Сумма по позициям — только числовые ячейки стоимости, без строки заголовка. */
const sumCost = (rows: Row[]) =>
  Math.round(rows.reduce((s, r) => (typeof r[5] === 'number' ? s + r[5] : s), 0) * 100) / 100;

const total = sumCost(KS2_ROWS);
KS2_ROWS.push([null, 'Итого прямые затраты по акту', null, null, null, total]);

const SCHOOL_ROWS: Row[] = [
  ['Объект', 'Школа на 220 мест, пос. Сосновый Бор'],
  ['АКТ о приемке выполненных работ № 1', '30.04.2026', null, '01.04.2026', '30.04.2026'],
  ['Обоснование', 'Наименование работ и затрат', 'Ед. изм.', 'Кол-во', 'Цена, руб.', 'Сумма, руб.'],
  ['Раздел 1. Благоустройство'],
  ['Отмостка'],
  W('ГЭСНр69-9-3', 'Демонтаж асфальтобетонной отмостки', '100 м2', 0.86, 21400),
  W('ГЭСН01-02-061-01', 'Планировка участка вручную', '100 м2', 0.86, 3150),
  W('ГЭСН27-07-001-01', 'Устройство отмостки из бетона толщиной 100 мм', '100 м2', 0.86, 64800),
  W('ФСБЦ-04.1.02.05-0006', 'Смесь бетонная тяжёлого бетона B15', 'м3', 8.8, 6950),
  ['Раздел 2. Спортивный зал'],
  ['Пол'],
  W('ГЭСН11-01-034-01', 'Устройство спортивного покрытия из ПВХ', '100 м2', 2.88, 46200),
  W('ФСБЦ-11.3.02.03-0044', 'Покрытие спортивное ПВХ толщ. 6 мм', 'м2', 296, 2240),
];
const schoolTotal = sumCost(SCHOOL_ROWS);
SCHOOL_ROWS.push([null, 'Итого прямые затраты по акту', null, null, null, schoolTotal]);

const xlsx = (rows: Row[]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'КС-2');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
};

/** Загрузка КС-2 сразу с объектом — как на экране разметки. */
async function upload(rows: Row[], fileName: string, objectId: string) {
  const form = new FormData();
  form.append('payload', JSON.stringify({ sheetName: 'КС-2', objectId }));
  form.append('file', new Blob([new Uint8Array(xlsx(rows))]), fileName);
  return call('POST', '/imports', form);
}

// ── Наполнение ──────────────────────────────────────────────────────────────

await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });

const existing = await call<{ items?: unknown[] } | unknown[]>('GET', '/organizations');
const count = Array.isArray(existing) ? existing.length : (existing.items?.length ?? 0);
if (count > 0) {
  console.warn('В базе уже есть организации — демо-данные добавляются только в пустую базу.');
  process.exit(1);
}

// Правила актов — до сборки актов
for (const [source, place] of [
  ['Кровля', 'кровли'],
  ['Входная группа', 'входной группы'],
  ['Стены', 'наружных стен'],
  ['Зрительный зал', 'зрительного зала'],
  ['Фойе', 'фойе'],
  ['Отмостка', 'отмостки'],
  ['Пол', 'спортивного зала'],
  ['Групповая комната', 'групповой комнаты'],
  ['Санузел', 'санузла'],
])
  await call('POST', '/place-rules', { source, place });
// Связи для п.7 ищут работу по полному наименованию (или шифру), не по началу строки.
// Последние три — для КС-2 из тестового пакета (test-pack.ts)
for (const [from, to] of [
  ['Разборка обрешётки из брусков с прозорами', 'Устройство обрешётки сплошной из досок'],
  ['Устройство обрешётки сплошной из досок', 'Устройство кровель из металлочерепицы'],
  [
    'Утепление фасадов плитами из минеральной ваты',
    'Устройство вентилируемого фасада с облицовкой керамогранитом',
  ],
  ['Штукатурка поверхностей стен гипсовыми смесями', 'Окраска стен водно-дисперсионными составами'],
  ['Устройство стяжек цементных толщиной 20 мм', 'Устройство покрытий из линолеума на клею'],
  ['Прокладка гофрированных ПВХ-труб по стенам', 'Затягивание провода в проложенные трубы'],
  ['Демонтаж асфальтобетонной отмостки', 'Планировка участка вручную'],
  ['Планировка участка вручную', 'Устройство отмостки из бетона толщиной 100 мм'],
  [
    'Устройство пароизоляции прокладочной в один слой',
    'Утепление покрытий плитами из минеральной ваты',
  ],
  [
    'Утепление покрытий плитами из минеральной ваты',
    'Устройство выравнивающих стяжек цементно-песчаных толщиной 15 мм',
  ],
  [
    'Устройство выравнивающих стяжек цементно-песчаных толщиной 15 мм',
    'Устройство кровель плоских из наплавляемых материалов в два слоя',
  ],
])
  await call('POST', '/work-links', { field: 'name', from, to });

// Организации — реквизиты общие с тестовым пакетом (demo-world.ts)
const orgIds = new Map<string, string>();
for (const { key, ...org } of DEMO_ORGS) {
  const created = await call('POST', '/organizations', org);
  orgIds.set(key, created.id);
}
const orgId = (key: string) => {
  demoOrgByKey(key);
  return { id: orgIds.get(key) as string };
};
const customer = orgId('customer');
const schoolCustomer = orgId('schoolCustomer');
const general = orgId('general');
const contractor = orgId('contractor');
const designer = orgId('designer');

// Представители и их приказы
const rep = async (
  fullName: string,
  position: string,
  organizationId: string,
  doc: { number: string; validTo: string; kind?: string },
) => {
  const r = await call('POST', '/representatives', { fullName, position, organizationId });
  await call('POST', `/representatives/${r.id}/documents`, {
    kind: doc.kind ?? 'order',
    number: doc.number,
    issuedAt: '2026-01-09',
    validFrom: '2026-01-09',
    validTo: doc.validTo,
  });
  return r;
};
const control = await rep('Сафин Ренат Ильдарович', 'Ведущий инженер технадзора', customer.id, {
  number: '14-к',
  validTo: '2026-12-31',
});
const builder = await rep('Гарипов Айдар Маратович', 'Главный инженер', general.id, {
  number: '3/П',
  validTo: isoDays(20),
});
const builderControl = await rep('Миронова Елена Сергеевна', 'Инженер ПТО', general.id, {
  number: '5/П',
  validTo: '2026-12-31',
});
const foreman = await rep('Хабибуллин Ильнур Рустемович', 'Прораб', contractor.id, {
  number: '27',
  validTo: '2026-12-31',
  kind: 'proxy',
});
const designerRep = await rep('Петров Олег Викторович', 'ГИП', designer.id, {
  number: '8-ГИП',
  validTo: isoDays(-10),
});

// Объекты
const dk = await call('POST', '/objects', {
  name: 'Капитальный ремонт сельского дома культуры, с. Луговое',
  address: 'Республика Татарстан, Луговой район, с. Луговое, ул. Школьная, д. 4',
  institutionType: 'ГКУ',
  contractNumber: '45-К/2026',
  contractDate: '2026-02-10',
  copies: 4,
  customerId: customer.id,
  generalContractorId: general.id,
  contractorId: contractor.id,
  designerId: designer.id,
});
await call('PUT', `/objects/${dk.id}/representatives`, {
  assignments: [
    { role: 'customer_control', representativeId: control.id },
    { role: 'builder', representativeId: builder.id },
    { role: 'builder_control', representativeId: builderControl.id },
    { role: 'designer', representativeId: designerRep.id },
    { role: 'contractor', representativeId: foreman.id },
  ],
});
const school = await call('POST', '/objects', {
  name: 'Школа на 220 мест, пос. Сосновый Бор',
  address: 'Республика Татарстан, пос. Сосновый Бор, ул. Лесная, д. 1',
  institutionType: 'ГБУ',
  contractNumber: '112/26',
  contractDate: '2026-03-20',
  customerId: schoolCustomer.id,
  generalContractorId: general.id,
  contractorId: contractor.id,
});
await call('PUT', `/objects/${school.id}/representatives`, {
  assignments: [
    { role: 'builder', representativeId: builder.id },
    { role: 'builder_control', representativeId: builderControl.id },
    { role: 'contractor', representativeId: foreman.id },
  ],
});
await call('POST', '/objects', {
  name: 'Ремонт фельдшерско-акушерского пункта, д. Каменка',
  institutionType: 'ГКУ',
  customerId: customer.id,
  contractorId: contractor.id,
});

// Документы качества: в п.3 их подставляет applyQuality после сборки актов
const quality = (
  name: string,
  keywords: string[],
  kind: string,
  number: string,
  validUntil: string,
) =>
  call('POST', '/quality-documents', {
    name,
    keywords,
    kind,
    number,
    documentDate: '2025-11-01',
    validUntil,
    actText: `${name}, ${kind === 'passport' ? 'паспорт качества' : 'сертификат соответствия'} № ${number}`,
  });
await quality(
  'Металлочерепица «Норман»',
  ['металлочерепица'],
  'certificate',
  'РОСС RU.HB61.H01234',
  '2027-08-12',
);
await quality(
  'Плиты минераловатные «ТеплоФас 135»',
  ['теплофас'],
  'certificate',
  'РОСС RU.НВ29.Н00771',
  '2027-03-01',
);
await quality(
  'Керамогранит «Гранитея»',
  ['керамогранитные'],
  'declaration',
  'ЕАЭС N RU Д-RU.РА01.В.45781',
  '2028-01-15',
);
await quality(
  'Линолеум «Таркетт Акцент»',
  ['линолеум'],
  'certificate',
  'РОСС RU.АГ75.Н09112',
  '2026-12-31',
);
await quality(
  'Кабель ВВГнг(А)-LS',
  ['кабель'],
  'certificate',
  'ЕАЭС RU С-RU.АД07.В.01845',
  isoDays(-30),
);
await quality('Смесь бетонная B15', ['бетонная'], 'passport', '418', '2026-06-30');

/** «Качества» → «Применить к актам»: подставить документ, если кандидат один. */
async function applyQuality(importId: string) {
  const report = await call<{ materials: { name: string; candidates: { id: string }[] }[] }>(
    'GET',
    `/imports/${importId}/quality`,
  );
  const items = report.materials
    .filter((m) => m.candidates.length === 1)
    .map((m) => ({ name: m.name, documentId: m.candidates[0].id }));
  if (items.length) await call('POST', `/imports/${importId}/quality/apply`, { items });
}

// Импорт КС-2 и акты
const dkImport = await upload(KS2_ROWS, 'КС-2 №3 ДК с. Луговое, март 2026.xlsx', dk.id);
await call('GET', `/imports/${dkImport.id}/acts`);
await call('POST', `/imports/${dkImport.id}/acts/dates`, {
  mode: 'mon-fri',
  perDay: 2,
  startDate: '2026-03-02',
});
await applyQuality(dkImport.id);

const schoolImport = await upload(
  SCHOOL_ROWS,
  'КС-2 №1 Школа Сосновый Бор, апрель 2026.xlsx',
  school.id,
);
await call('GET', `/imports/${schoolImport.id}/acts`);
await call('POST', `/imports/${schoolImport.id}/acts/dates`, {
  mode: 'mon-fri',
  perDay: 1,
  startDate: '2026-04-01',
});
await applyQuality(schoolImport.id);

// База «Трансмет»: два квартала с отличиями
const works = (q4: boolean) => [
  {
    code: '12-01-007-01',
    name: 'Устройство кровли из металлочерепицы по готовой обрешётке',
    unit: 'м2',
  },
  { code: '10-01-082-01', name: 'Устройство сплошной обрешётки из досок', unit: 'м2' },
  { code: '15-02-016-03', name: 'Оштукатуривание стен гипсовыми смесями', unit: 'м2' },
  { code: '15-04-005-03', name: 'Окраска стен водно-дисперсионной краской', unit: 'м2' },
  { code: '11-01-036-01', name: 'Устройство покрытия пола из линолеума', unit: 'м2' },
  { code: '08-02-409-01', name: 'Прокладка гофрированных ПВХ-труб', unit: 'м' },
  { code: '08-02-412-01', name: 'Затягивание кабеля в трубы', unit: 'м' },
  {
    code: '26-01-041-01',
    name: q4
      ? 'Утепление фасада минераловатными плитами в 2 слоя'
      : 'Утепление фасада минераловатными плитами',
    unit: 'м3',
  },
  ...(q4
    ? [{ code: '15-01-090-01', name: 'Монтаж навесного вентилируемого фасада', unit: 'м2' }]
    : []),
];
await call('POST', '/reference-works/import', { quarter: '2026-Q3', rows: works(false) });
await call('POST', '/reference-works/import', { quarter: '2026-Q4', rows: works(true) });

// Шаблон АОСР
const template = readFileSync(resolve(import.meta.dirname, '../templates/aosr.docx'));
const form = new FormData();
form.append('file', new Blob([new Uint8Array(template)]), 'АОСР (форма 344-пр).docx');
form.append('name', 'АОСР по форме 344/пр');
const tpl = await call('POST', '/templates', form);
await call('PATCH', `/templates/${tpl.id}/default`);

// ── Пользователи для показа профиля и ролей ────────────────────────────────
const USER2_EMAIL = process.env.DEMO_USER2_EMAIL ?? 'user@idmaster.local';
const USER2_PASSWORD = process.env.DEMO_USER2_PASSWORD ?? 'user-password';

// Второй пользователь с ролью «пользователь»: видит всё, кроме управления пользователями.
await call('POST', '/users', {
  email: USER2_EMAIL,
  fullName: 'Нигматуллина Рузалия Наилевна',
  role: 'user',
  password: USER2_PASSWORD,
});

// От имени второго пользователя: смена выданного пароля (снимает mustChangePassword),
// вход и правка профиля дают записи в журнал
await call('POST', '/auth/login', { email: USER2_EMAIL, password: USER2_PASSWORD });
await call('POST', '/auth/password', { current: USER2_PASSWORD, next: 'user-password-2' });
await call('PATCH', '/auth/me', { fullName: 'Нигматуллина Рузалия Наилевна' });

// Вернуться под администратора — дальше журнал/страницы смотрит админ
await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });

console.warn('Демо-данные готовы');
