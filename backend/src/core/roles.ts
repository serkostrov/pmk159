/** Роли колонок сметы / КС-2, которые нужны для актов. Остальные колонки игнорируются. */
export const COLUMN_ROLES = ['seq', 'pos', 'name', 'code', 'unit', 'qty', 'price', 'cost'] as const;
export type ColumnRole = (typeof COLUMN_ROLES)[number];

export const COLUMN_ROLE_LABELS: Record<ColumnRole, string> = {
  seq: '№ по порядку',
  pos: '№ позиции по смете',
  name: 'Наименование',
  code: 'Шифр (ГЭСН / ФСБЦ)',
  unit: 'Ед. изм.',
  qty: 'Количество',
  price: 'Цена за ед.',
  cost: 'Стоимость',
};

/** Без этих ролей позиции не собрать. */
export const REQUIRED_ROLES: ColumnRole[] = ['name', 'code', 'unit', 'qty'];

/**
 * Синонимы заголовков (в нижнем регистре, ё → е). `not` — слова, при которых роль не подходит:
 * «стоимость единицы» — это цена, а не стоимость.
 */
export const HEADER_SYNONYMS: Record<ColumnRole, { words: string[]; not?: string[] }> = {
  seq: { words: ['по порядку', 'п/п', '№пп', 'n п/п'], not: ['смет'] },
  pos: { words: ['позиций по смете', 'позиции по смете', 'по смете', '№ поз', 'поз.'] },
  name: { words: ['наименование'] },
  code: {
    words: ['шифр', 'расценк', 'обоснование', 'номер единичной', 'код ресурс', 'норматив', 'код'],
  },
  unit: {
    words: ['единица измерения', 'ед. изм', 'ед.изм', 'единица', 'ед.'],
    not: ['цена', 'стоим'],
  },
  qty: { words: ['количество', 'кол-во', 'кол.', 'объем'], not: ['цена', 'стоим'] },
  price: { words: ['цена', 'стоимость единицы', 'на единицу измерения'] },
  cost: { words: ['стоимость', 'сумма', 'всего, руб'], not: ['цена', 'единиц'] },
};

/** Слова, по которым узнаётся строка шапки (без слишком коротких — они часто встречаются в данных). */
export const HEADER_WORDS = Object.values(HEADER_SYNONYMS)
  .flatMap((s) => s.words)
  .filter((w) => w.length >= 5);
