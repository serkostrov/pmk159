import { analyzeSheet } from './analyze.js';
import { type Cell, cellNumber, columnLetter, gridOf } from './grid.js';

/**
 * Синтетические сметы другой структуры, чем КС-2 заказчика: проверяют, что автоопределение
 * держится не на позициях колонок, а на заголовках, содержимом и связях. Работают в CI.
 */
describe('analyzeSheet — смета другой структуры', () => {
  // Шифр первым, наименование вторым, количество после цены, номера по порядку нет
  const rows: Cell[][] = [
    ['ЛОКАЛЬНЫЙ СМЕТНЫЙ РАСЧЕТ № 02-01'],
    ['Объект', 'Школа № 5, капитальный ремонт'],
    [],
    [
      'Обоснование',
      'Наименование работ и затрат',
      'Ед. изм.',
      'Цена, руб.',
      'Кол-во',
      'Сумма, руб.',
    ],
    ['Раздел 1. Кровля'],
    ['Утепление'],
    [
      'ГЭСН12-01-013-03',
      'Утепление покрытий плитами из минеральной ваты',
      '100 м2',
      9000,
      1.2,
      10800,
    ],
    ['Приказ от 04.08.2020 № 421/пр'],
    ['ФСБЦ-12.2.05.08-1000', 'Плиты теплоизоляционные', 'м3', 4000, 12.24, 48960],
    ['ФСБЦ-12.2.05.08-1001', 'Плиты теплоизоляционные прежние', 'м3', 3800, -12, -45600],
    [
      'ГЭСН12-01-013-04',
      'На каждые 10 мм изменения толщины добавлять или исключать',
      '100 м2',
      700,
      1.2,
      840,
    ],
    ['Раздел 2. Полы'],
    ['ГЭСН11-01-011-01', 'Устройство стяжек цементных толщиной 20 мм', '100 м2', 25000, 0.5, 12500],
    ['ФСБЦ-04.3.01.09-0015', 'Раствор готовый кладочный цементный М150', 'м3', 3000, 1.02, 3060],
    ['Итого по смете', null, null, null, null, 30560],
  ];
  const result = analyzeSheet(gridOf(rows));
  if (!result) throw new Error('смета не разобрана');

  it('находит шапку и колонки по заголовкам, а не по позиции', () => {
    const a = result;
    expect(a.header).toEqual({ start: 3, end: 3, dataStart: 4 });
    const letters = Object.fromEntries(
      Object.entries(a.mapping).map(([role, c]) => [role, columnLetter(c ?? -1)]),
    );
    expect(letters).toEqual({ code: 'A', name: 'B', unit: 'C', price: 'D', qty: 'E', cost: 'F' });
    expect(a.checks.missingRoles).toEqual([]);
  });

  it('раскладывает строки: разделы, подраздел, работы, поправка, материалы, примечание', () => {
    const a = result;
    expect(a.kinds.slice(4)).toEqual([
      'section',
      'subsection',
      'work',
      'note',
      'material',
      'material',
      'correction',
      'section',
      'work',
      'material',
      'total',
    ]);
    expect(a.checks).toMatchObject({ works: 2, corrections: 1, materials: 3, negative: 1 });
    expect(a.checks.unknownRows).toEqual([]);
  });

  it('позиции получают раздел, подраздел и примечания; отрицательный материал исключён', () => {
    const [work, , replaced] = result.positions;
    expect(work).toMatchObject({
      kind: 'work',
      code: 'ГЭСН12-01-013-03',
      unit: '100 м2',
      qty: 1.2,
      section: 'Раздел 1. Кровля',
      subsection: 'Утепление',
      notes: ['Приказ от 04.08.2020 № 421/пр'],
      excluded: null,
    });
    expect(replaced).toMatchObject({ qty: -12, excluded: 'negative' });
  });

  it('сумма позиций сходится с итоговой строкой', () => {
    expect(result.checks.totalMatch).toMatchObject({ label: 'Итого по смете', value: 30560 });
    expect(result.meta).toMatchObject({
      kind: 'estimate',
      object: 'Школа № 5, капитальный ремонт',
    });
  });

  it('ручная разметка важнее автоопределения', () => {
    // Пользователь перепутал местами цену и количество — так и разбираем, уверенность 1
    const a = analyzeSheet(gridOf(rows), {
      mapping: { code: 0, name: 1, unit: 2, qty: 3, price: 4, cost: 5 },
      rows: { 5: 'note' },
    });
    expect(a?.positions[0]).toMatchObject({ qty: 9000, price: 1.2, subsection: null });
    expect(a?.confidence.qty).toBe(1);
  });
});

describe('analyzeSheet — шапки нет', () => {
  it('без заголовков не падает, а сообщает, что шапка не найдена', () => {
    expect(analyzeSheet(gridOf([['ГЭСН01-01-001-01', 'Работа', 'м3', 1]]))).toBeNull();
  });
});

describe('cellNumber', () => {
  it.each([
    [0.16, 0.16],
    ['0,16', 0.16],
    ['1 234,5', 1234.5],
    ['-3,774', -3.774],
    ['ГЭСН09-08', null],
    ['17.04.2025', null],
    [null, null],
  ])('%s → %s', (input, expected) => {
    expect(cellNumber(input)).toBe(expected);
  });
});
