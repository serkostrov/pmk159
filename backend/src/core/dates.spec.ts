import {
  addDays,
  assignDates,
  formatDateRu,
  isHoliday,
  isWorkingDay,
  maxDate,
  minDate,
  parseCellDate,
  parseDateRu,
  workingDates,
} from './dates.js';

describe('даты и производственный календарь', () => {
  it('дата из Excel и обратно', () => {
    expect(parseDateRu('01.04.2025')).toBe('2025-04-01');
    expect(parseDateRu('1.4.2025')).toBe('2025-04-01');
    expect(parseDateRu('2025-04-01')).toBe('2025-04-01');
    expect(parseDateRu('апрель')).toBeNull();
    expect(formatDateRu('2025-04-01')).toBe('01.04.2025');
  });

  it('праздники РФ и Татарстана в таблице', () => {
    expect(isHoliday('2025-01-01')).toBe(true);
    expect(isHoliday('2025-05-09')).toBe(true);
    expect(isHoliday('2025-08-30')).toBe(true); // День Республики Татарстан
    expect(isHoliday('2025-11-06')).toBe(true); // Конституция Татарстана
    expect(isHoliday('2025-04-01')).toBe(false);
  });

  it('перенесённые выходные: 31.12.2025, 09.01.2026, 31.12.2026', () => {
    for (const day of ['2025-12-31', '2026-01-09', '2026-12-31']) {
      expect(isWorkingDay(day, 'mon-fri')).toBe(false);
    }
  });

  it('режимы: пн–пт, пн–сб, все дни', () => {
    // Апрель 2025: 30 дней, 22 будних, 26 без воскресений
    expect(workingDates('2025-04-01', '2025-04-30', 'mon-fri')).toHaveLength(22);
    expect(workingDates('2025-04-01', '2025-04-30', 'mon-sat')).toHaveLength(26);
    expect(workingDates('2025-04-01', '2025-04-30', 'all')).toHaveLength(30);
    expect(isWorkingDay('2025-04-05', 'mon-fri')).toBe(false); // суббота
    expect(isWorkingDay('2025-04-05', 'mon-sat')).toBe(true);
    expect(isWorkingDay('2025-04-06', 'mon-sat')).toBe(false); // воскресенье
    expect(isWorkingDay('2025-04-06', 'all')).toBe(true);
  });

  it('праздник не рабочий даже в режиме «все дни»', () => {
    expect(isWorkingDay('2025-05-09', 'all')).toBe(false);
  });

  it('даты не выходят за период', () => {
    const { dates, assigned, unassigned } = assignDates(
      42,
      '2025-04-01',
      '2025-04-30',
      'mon-fri',
      2,
    );
    expect(assigned).toBe(42);
    expect(unassigned).toBe(0);
    expect(dates.at(-1)).toBe('2025-04-29');
    expect(dates.every((d) => d === null || (d >= '2025-04-01' && d <= '2025-04-30'))).toBe(true);
  });

  it('если рабочих дней не хватает — остаток без даты, за период не выходим', () => {
    const { dates, assigned, unassigned } = assignDates(
      5,
      '2025-04-01',
      '2025-04-01',
      'mon-fri',
      1,
    );
    expect(assigned).toBe(1);
    expect(unassigned).toBe(4);
    expect(dates).toEqual(['2025-04-01', null, null, null, null]);
  });

  it('праздники в начале периода пропускаются', () => {
    const { dates } = assignDates(2, '2025-05-08', '2025-05-12', 'mon-fri', 1);
    // 8 и 9 мая — праздники, 10–11 — выходные, остаётся 12 мая; второй акт без даты
    expect(dates).toEqual(['2025-05-12', null]);
  });

  it('min/max даты для объединения', () => {
    expect(minDate(['2025-04-03', null, '2025-04-01'])).toBe('2025-04-01');
    expect(maxDate(['2025-04-03', null, '2025-04-08'])).toBe('2025-04-08');
    expect(minDate([])).toBeNull();
  });

  it('addDays через границу месяца', () => {
    expect(addDays('2025-04-30', 1)).toBe('2025-05-01');
  });
});

describe('parseCellDate', () => {
  it('понимает русскую дату, ISO, американский вид SheetJS и число Excel', () => {
    expect(parseCellDate('31.03.2025')).toBe('2025-03-31');
    expect(parseCellDate('31.03.2025г.')).toBe('2025-03-31');
    expect(parseCellDate('1.4.25')).toBe('2025-04-01');
    expect(parseCellDate('2025-03-31')).toBe('2025-03-31');
    expect(parseCellDate('3/31/25')).toBe('2025-03-31');
    expect(parseCellDate(45747)).toBe('2025-03-31');
  });

  it('не дата — null', () => {
    expect(parseCellDate('31.02.2025')).toBeNull();
    expect(parseCellDate('скоро')).toBeNull();
    expect(parseCellDate(null)).toBeNull();
    expect(parseCellDate('')).toBeNull();
  });
});
