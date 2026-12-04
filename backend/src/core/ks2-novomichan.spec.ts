/**
 * Эталон: КС-2 № 1 за апрель 2025 г., Новомичанский СДК — файл заказчика из папки проекта.
 * В git его нет (данные заказчика), поэтому тест пропускается, если файла рядом нет.
 * Ожидания сверены с прототипом: 95 позиций, 42 акта, 7 замен материала.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyzeSheet, pickSheet, type SheetAnalysis } from './analyze.js';
import { columnLetter, readWorkbook } from './grid.js';

const FILE = resolve(
  import.meta.dirname,
  '../../../../СМР_Новомичанский_СДК_Version_1_7_Version_2_5_Акт_по_форме_КС_2.xlsx',
);

/** Файл читаем, только если он есть: тело пропущенного describe vitest всё равно выполняет. */
function load(): SheetAnalysis {
  const grid = pickSheet(readWorkbook(new Uint8Array(readFileSync(FILE))));
  const analysis = grid && analyzeSheet(grid);
  if (!analysis) throw new Error('КС-2 не разобран');
  return analysis;
}
const analysis = existsSync(FILE) ? load() : null;

describe.skipIf(!analysis)('КС-2 Новомичанский СДК (файл заказчика)', () => {
  const a = analysis as SheetAnalysis;

  it('шапка — строки 30–31, данные с 33-й (после строки нумерации)', () => {
    expect(a.header).toEqual({ start: 29, end: 30, dataStart: 32 });
  });

  it('колонки A–H определены без правок и уверенно', () => {
    const letters = Object.fromEntries(
      Object.entries(a.mapping).map(([role, c]) => [role, columnLetter(c ?? -1)]),
    );
    expect(letters).toEqual({
      seq: 'A',
      pos: 'B',
      name: 'C',
      code: 'D',
      unit: 'E',
      qty: 'F',
      price: 'G',
      cost: 'H',
    });
    expect(a.checks.lowConfidence).toEqual([]);
  });

  it('95 позиций: 42 работы, 3 поправки, 50 материалов, 7 замен', () => {
    expect(a.positions).toHaveLength(95);
    expect(a.checks).toMatchObject({
      works: 42,
      corrections: 3,
      materials: 50,
      negative: 7,
      sections: 10,
      unknownRows: [],
      incompleteRows: [],
      missingRoles: [],
    });
  });

  it('сумма позиций = «Итого прямые затраты» по акту', () => {
    expect(a.checks.costSum).toBe(1838006.88);
    expect(a.checks.totalMatch).toMatchObject({
      label: 'Итого прямые затраты (справочно)',
      value: 1838006.88,
    });
  });

  it('подразделы — места работ для п.1 акта', () => {
    const subsections = [...new Set(a.positions.map((p) => p.subsection).filter(Boolean))];
    expect(subsections).toEqual(
      expect.arrayContaining([
        'Демонтажные работы',
        'Металлические конструкции',
        'Выравнивание земли',
        'Перегородки',
        'Плитка - туалеты',
        'Внутрен.',
      ]),
    );
    expect(subsections).not.toContain('[должность, подпись (инициалы, фамилия)]');
  });

  it('шапка документа: КС-2 № 1 от 17.04.2025 за период 01.04–30.04.2025', () => {
    expect(a.meta).toMatchObject({
      kind: 'ks2',
      title: 'АКТ за Апрель 2025г.',
      number: '1',
      date: '17.04.2025',
      periodFrom: '01.04.2025',
      periodTo: '30.04.2025',
    });
    expect(a.meta.object).toMatch(/^Капитальный ремонт здания Новомичанского/);
  });

  it('первая позиция: шифр без приказа, приказ — отдельно, примечание с коэффициентами', () => {
    expect(a.positions[0]).toMatchObject({
      seq: '1',
      pos: '1',
      code: 'ГЭСН09-08-001-01',
      codeNote: 'Приказ Минстроя России от 09.08.2024 №524/пр',
      unit: '100 шт',
      qty: 0.04,
      section: 'Раздел 1. Входные группы',
      subsection: 'Демонтажные работы',
    });
    expect(a.positions[0]?.notes[0]).toMatch(/^Приказ от 04\.09\.2019 № 507\/пр/);
  });
});
