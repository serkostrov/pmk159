import { describe, expect, it } from 'vitest';
import { formatDateWords, MERGE_HEADERS, mergeProjectText, mergeRow } from './merge-excel.js';

describe('Excel для слияния', () => {
  it('заголовки дословно: хвостовой пробел и одно длинное имя поля материалов', () => {
    expect(MERGE_HEADERS).toHaveLength(11);
    expect(MERGE_HEADERS[4]).toBe('Наименование работ ');
    expect(MERGE_HEADERS[7]).toHaveLength(1511);
    // Word обрезает имя поля до 40 символов — так оно и называется в шаблоне заказчика
    expect(MERGE_HEADERS[7].slice(0, 40).replaceAll(' ', '_')).toBe(
      'Наименование_примененных_материалов_1_ст',
    );
    expect(MERGE_HEADERS.slice(8)).toEqual([
      'Работы выполнены по проектной документации',
      'ГИП, н. контроль, разработал',
      'СНиП',
    ]);
  });

  it('договор — как у заказчика: «№13 от 31 марта 2025г»', () => {
    expect(formatDateWords('2025-03-31')).toBe('31 марта 2025г');
    expect(formatDateWords('2025-12-01')).toBe('1 декабря 2025г');
    expect(formatDateWords(null)).toBe('');
    expect(
      mergeProjectText({
        contractType: 'Договор субподряда',
        contractNumber: '13',
        contractDate: '2025-03-31',
      }),
    ).toBe('Договор субподряда №13 от 31 марта 2025г');
    expect(
      mergeProjectText({
        contractType: 'Договор подряда',
        contractNumber: null,
        contractDate: null,
      }),
    ).toBe('Договор подряда');
    expect(mergeProjectText(null)).toBe('');
  });

  it('строка: дата акта — окончание, работы с заглавной, п.3 целиком в одной колонке', () => {
    const longText = 'А'.repeat(900);
    const row = mergeRow(
      {
        number: '7',
        works: 'монтаж кабелей',
        startDate: '2025-04-07',
        endDate: '2025-04-14',
        subsequent: 'штукатурка',
        scheme: 'Схема 1',
        standards: 'СП 1',
        materials: [{ name: longText }],
      },
      'Договор №1 от 1 марта 2025г',
    );
    expect(row).toHaveLength(MERGE_HEADERS.length);
    expect(row.slice(0, 7)).toEqual([
      '7',
      '14.04.2025г',
      '07.04.2025г',
      '14.04.2025г',
      'Монтаж кабелей',
      'Штукатурка',
      'Схема 1',
    ]);
    expect(row[7]).toBe(longText);
    expect(row[8]).toBe('Договор №1 от 1 марта 2025г');
    expect(row[10]).toBe('СП 1');
  });

  it('без материалов — «не применялись», без дат — пусто', () => {
    const row = mergeRow(
      {
        number: '1',
        works: 'работа',
        startDate: null,
        endDate: null,
        subsequent: null,
        scheme: null,
        standards: '',
        materials: [],
      },
      '',
    );
    expect(row[1]).toBe('');
    expect(row[7]).toBe('не применялись');
  });
});
