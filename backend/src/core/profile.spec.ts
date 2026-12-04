import { analyzeSheet } from './analyze.js';
import { type Cell, gridOf } from './grid.js';
import { overridesFromRules, rowKey, rulesFromOverrides, shiftHeader } from './profile.js';

const head: Cell[] = ['Шифр', 'Наименование', 'Ед. изм.', 'Кол-во', 'Цена', 'Стоимость'];
const work = (name: string, qty: number): Cell[] => [
  'ГЭСН11-01-011-01',
  name,
  '100 м2',
  qty,
  1000,
  qty * 1000,
];

/** Файл того же формата, но с другим числом строк над шапкой и другим набором позиций. */
function sheet(above: number, works: number): Cell[][] {
  return [
    ...Array.from({ length: above }, (_, i): Cell[] => [`Строка шапки документа ${i + 1}`]),
    head,
    ['Внутренние работы'],
    ...Array.from({ length: works }, (_, i) => work(`Устройство стяжек, участок ${i + 1}`, 1)),
    ['Составил: Иванов И. И.'],
  ];
}

describe('профиль разметки на другом файле того же формата', () => {
  const april = gridOf(sheet(2, 3));
  const may = gridOf(sheet(4, 6));
  const aprilAuto = analyzeSheet(april);
  const mayAuto = analyzeSheet(may);
  if (!aprilAuto || !mayAuto) throw new Error('не разобрано');

  it('отпечаток одинаковый — профиль найдётся', () => {
    expect(mayAuto.fingerprint).toBe(aprilAuto.fingerprint);
  });

  it('правки строк переносятся по тексту, а не по номеру строки', () => {
    // В апрельском файле «Внутренние работы» — строка 3, пользователь сделал её разделом
    const rules = rulesFromOverrides(april, { 3: 'section' });
    expect(rules).toEqual([{ text: 'внутренние работы', kind: 'section' }]);

    const header = shiftHeader(aprilAuto.header, aprilAuto.header.start, mayAuto.header.start);
    expect(header).toEqual(mayAuto.header);
    const overrides = overridesFromRules(may, header, rules);
    expect(overrides).toEqual({ 5: 'section' });
    expect(analyzeSheet(may, { header, rows: overrides })?.positions[0]?.section).toBe(
      'Внутренние работы',
    );
  });

  it('ручная шапка сдвигается вместе с найденным заголовком', () => {
    const manual = { start: 1, end: 2, dataStart: 3 };
    expect(shiftHeader(manual, 2, 4)).toEqual({ start: 3, end: 4, dataStart: 5 });
  });

  it('ключ строки — первый текст без регистра и чисел', () => {
    expect(rowKey([1, null, '  Раздел 1.   КРОВЛЯ '])).toBe('раздел 1. кровля');
    expect(rowKey([1, 2, null])).toBe('');
  });
});
