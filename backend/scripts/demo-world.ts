/**
 * Общий вымышленный «мир» демо-стенда: организации демо-базы (`demo-data.ts`) и тестового
 * пакета для заказчика (`test-pack.ts`). Реквизиты детерминированные: тестовый пакет ссылается
 * на организации демо-базы по ИНН, и ИНН совпадают при каждом запуске.
 * Все организации, люди, ИНН и сметы — вымышленные.
 */
import * as XLSX from 'xlsx';
import { isValidInn, isValidOgrn } from '../src/core/requisites.js';

/** Генератор правдоподобных ИНН и ОГРН с верной контрольной суммой. */
export function requisites(seed: number) {
  let state = seed;
  const digit = () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state % 10;
  };
  const fake = (length: number, valid: (v: string) => boolean) => {
    for (;;) {
      const value = String(1 + digit()) + Array.from({ length: length - 1 }, digit).join('');
      if (valid(value)) return value;
    }
  };
  return { inn: () => fake(10, isValidInn), ogrn: () => fake(13, isValidOgrn) };
}

export type DemoOrg = {
  key: string;
  name: string;
  kind: string;
  address: string;
  inn: string;
  ogrn: string;
  sro?: string;
  phone?: string;
};

/** Организации демо-базы — в том порядке, в каком для них выдаются реквизиты. */
const demoGen = requisites(159);
const demoOrg = (key: string, name: string, kind: string, address: string, extra = {}) =>
  ({ key, name, kind, inn: demoGen.inn(), ogrn: demoGen.ogrn(), address, ...extra }) as DemoOrg;

export const DEMO_ORGS = [
  demoOrg(
    'customer',
    'ГКУ «Управление капитального строительства Лугового района»',
    'customer',
    'Республика Татарстан, с. Луговое, ул. Центральная, д. 12',
  ),
  demoOrg(
    'schoolCustomer',
    'ГБУ «Дирекция по строительству социальных объектов»',
    'customer',
    'г. Казань, ул. Строителей, д. 41',
  ),
  demoOrg(
    'general',
    'ООО «СтройРесурс-Групп»',
    'general_contractor',
    'г. Казань, ул. Техническая, д. 7, оф. 210',
    { sro: 'СРО-С-268-01042019, рег. № 1184', phone: '+7 843 200-14-15' },
  ),
  demoOrg(
    'contractor',
    'ООО «Монтажник-16»',
    'contractor',
    'г. Набережные Челны, пр. Мира, д. 55',
    {
      sro: 'СРО-С-112-24122009, рег. № 482',
    },
  ),
  demoOrg('designer', 'ООО «Проект-Плюс»', 'designer', 'г. Казань, ул. Пушкина, д. 3'),
  demoOrg('other', 'ООО «Кровельный центр»', 'other', 'г. Зеленодольск, ул. Заводская, д. 9'),
];

export const demoOrgByKey = (key: string) => {
  const org = DEMO_ORGS.find((o) => o.key === key);
  if (!org) throw new Error(`Нет демо-организации ${key}`);
  return org;
};

// ── Строки сметы ────────────────────────────────────────────────────────────

export type Row = (string | number | null)[];

export const round2 = (v: number) => Math.round(v * 100) / 100;

/** Книга Excel из листов: `{ имя: { rows, merges?, cols? } }`. */
export function workbook(
  sheets: Record<string, { rows: Row[]; merges?: XLSX.Range[]; cols?: number[] }>,
  bookType: 'xlsx' | 'biff8' = 'xlsx',
): Buffer {
  const wb = XLSX.utils.book_new();
  for (const [name, { rows, merges, cols }] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    if (merges) ws['!merges'] = merges;
    if (cols) ws['!cols'] = cols.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return XLSX.write(wb, { type: 'buffer', bookType }) as Buffer;
}

/** Объединение ячеек: строка и колонки с 0. */
export const merge = (r: number, c1: number, c2: number, r2 = r): XLSX.Range => ({
  s: { r, c: c1 },
  e: { r: r2, c: c2 },
});
