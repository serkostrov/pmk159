import { describe, expect, it } from 'vitest';
import { actDate, buildJournalGroups, journalDays } from './journal.js';

const act = (
  number: string,
  date: string | null,
  works: string,
  order: number,
  endDate: string | null = null,
) => ({
  id: `act-${number}`,
  number,
  works,
  startDate: date,
  endDate,
  order,
});

describe('журнал работ', () => {
  it('дата акта — окончание работ, иначе начало (как «Дата АОСР» у заказчика)', () => {
    expect(actDate(act('1', '2025-04-07', 'Работа', 0, '2025-04-14'))).toBe('2025-04-14');
    expect(actDate(act('2', '2025-04-01', 'Работа', 0))).toBe('2025-04-01');
    expect(actDate(act('3', null, 'Работа', 0))).toBeNull();
  });

  it('по актам: строка на акт со сроком работ, порядок по началу', () => {
    const rows = buildJournalGroups(
      [act('2', '2025-04-02', 'вторая', 1), act('1', '2025-04-01', 'первая', 0, '2025-04-03')],
      'act',
    );
    expect(rows.map((row) => row.works)).toEqual(['Первая', 'Вторая']);
    expect(rows[0]).toMatchObject({
      date: '2025-04-01',
      dateTo: '2025-04-03',
      actCount: 1,
      actNumbers: ['1'],
    });
  });

  it('по дням: многодневный акт стоит на каждом рабочем дне срока', () => {
    // 07.04.2025 — пн, 12–13.04 — выходные; как акт «Монтаж кабелей» у заказчика
    expect(journalDays(act('1', '2025-04-07', 'Работа', 0, '2025-04-14'))).toEqual([
      '2025-04-07',
      '2025-04-08',
      '2025-04-09',
      '2025-04-10',
      '2025-04-11',
      '2025-04-14',
    ]);
    // Начало или окончание в выходной всё равно попадает в журнал
    expect(journalDays(act('2', '2025-04-18', 'Работа', 0, '2025-04-20'))).toEqual([
      '2025-04-18',
      '2025-04-20',
    ]);
    // Перепутанные даты не теряют акт
    expect(journalDays(act('3', '2025-05-07', 'Работа', 0, '2025-05-06'))).toEqual([
      '2025-05-06',
      '2025-05-07',
    ]);

    const rows = buildJournalGroups(
      [
        act('1', '2025-04-07', 'монтаж кабелей', 0, '2025-04-09'),
        act('2', '2025-04-08', 'устройство стяжки', 1, '2025-04-08'),
      ],
      'day',
    );
    expect(rows.map((row) => [row.date, row.works])).toEqual([
      ['2025-04-07', 'Монтаж кабелей'],
      ['2025-04-08', 'Монтаж кабелей, Устройство стяжки'],
      ['2025-04-09', 'Монтаж кабелей'],
    ]);
  });

  it('по дням: работы одного дня склеиваются в одну строку', () => {
    const rows = buildJournalGroups(
      [
        act('1', '2025-04-01', 'Работа А,', 0),
        act('2', '2025-04-01', 'Работа Б', 1),
        act('3', '2025-04-02', 'Работа В', 2),
      ],
      'day',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2025-04-01',
      works: 'Работа А, Работа Б',
      actNumbers: ['1', '2'],
      actCount: 2,
    });
  });

  it('по дням: акты без даты идут в конце одной строкой', () => {
    const rows = buildJournalGroups(
      [
        act('1', null, 'Без даты 1', 0),
        act('2', '2025-04-01', 'С датой', 1),
        act('3', null, 'Без даты 2', 2),
      ],
      'day',
    );
    expect(rows.map((row) => row.date)).toEqual(['2025-04-01', null]);
    expect(rows[1]).toMatchObject({
      works: 'Без даты 1, Без даты 2',
      actCount: 2,
    });
  });

  it('сортирует акты одного дня по порядку, а не по номеру строкой', () => {
    const rows = buildJournalGroups(
      [act('10', '2025-04-01', 'Десятый', 0), act('2', '2025-04-01', 'Второй', 1)],
      'act',
    );
    expect(rows.map((row) => row.actNumbers[0])).toEqual(['10', '2']);
  });
});
