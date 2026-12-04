/**
 * Контракты базы «Трансмет» (docs/PLAN.md, этап 6а): только эталонные названия п.1.
 */
import { z } from 'zod';

export const referenceWorkSchema = z.object({
  code: z.string().trim().max(200).default(''),
  name: z.string().trim().min(1, 'Наименование обязательно').max(2000),
  unit: z.string().trim().max(50).default(''),
});
export type ReferenceWorkInput = z.infer<typeof referenceWorkSchema>;

export const referenceImportSchema = z.object({
  quarter: z.string().trim().min(1, 'Укажите квартал').max(30),
  rows: z.array(referenceWorkSchema).min(1, 'Нет строк для импорта').max(50_000),
});
export type ReferenceImport = z.infer<typeof referenceImportSchema>;

export type ReferenceWorkDto = {
  id: string;
  quarter: string;
  code: string;
  name: string;
  unit: string;
};

export type ReferenceQuarterDto = { quarter: string; count: number };

export type ReferenceImportResult = {
  quarter: string;
  imported: number;
  duplicates: number;
};

export type ReferenceCompareDto = {
  from: string;
  to: string;
  added: ReferenceWorkDto[];
  removed: ReferenceWorkDto[];
  changed: { before: ReferenceWorkDto; after: ReferenceWorkDto }[];
};

export type ReferenceCandidateDto = ReferenceWorkDto & {
  score: number;
  reason: 'code' | 'name' | 'code+name';
  suggestedWorks: string;
};

export type ReferenceSuggestionDto = {
  actId: string;
  number: string;
  currentWorks: string;
  workCode: string;
  workName: string;
  candidates: ReferenceCandidateDto[];
};

export type ReferenceSuggestionsDto = {
  quarter: string | null;
  suggestions: ReferenceSuggestionDto[];
};
