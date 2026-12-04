/**
 * Контракты журнала работ и реестра ИД (docs/PLAN.md, этап 7).
 * Оба документа не хранятся: собираются из актов при каждом открытии.
 */
export const JOURNAL_GROUPINGS = ['day', 'act'] as const;
export type JournalGrouping = (typeof JOURNAL_GROUPINGS)[number];

export const JOURNAL_GROUPING_LABELS: Record<JournalGrouping, string> = {
  day: 'По дням',
  act: 'По актам',
};

export type JournalRowDto = {
  number: number;
  /** ISO `YYYY-MM-DD`; null — у акта не расставлена дата */
  date: string | null;
  /** Окончание работ: в режиме «по актам» может быть позже date, по дням совпадает */
  dateTo: string | null;
  /** «07.04.2025» или «07.04.2025–14.04.2025» */
  dateLabel: string;
  works: string;
  actNumbers: string[];
  actCount: number;
};

export type JournalDto = {
  importId: string;
  grouping: JournalGrouping;
  objectName: string | null;
  /** Исполнитель из справочника: подпись представителя «Лицо, выполнившее работы» */
  representative: string;
  warning: string | null;
  rows: JournalRowDto[];
  actsCount: number;
  withoutDate: number;
};

export type RegistryRowDto = {
  number: number;
  kind: 'sro' | 'act';
  name: string;
  copies: number;
  sheets: number;
  actId: string | null;
  actNumber: string | null;
  actDate: string | null;
  works: string | null;
};

export type RegistryDto = {
  importId: string;
  objectName: string | null;
  objectAddress: string | null;
  contractorName: string;
  contract: string;
  sro: string;
  rows: RegistryRowDto[];
  actsCount: number;
  warnings: string[];
};

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
