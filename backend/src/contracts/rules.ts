/**
 * Контракты правил актов (этап 2): связи работ для п.7, места в родительном падеже,
 * СП по сборникам ГЭСН. Правит ПТО; экран правки расширим на этапе 6.
 */
import { z } from 'zod';
import { optionalText, requiredText } from './common.js';

export const workLinkSchema = z.object({
  field: z.enum(['code', 'name']).default('name'),
  from: requiredText(500),
  to: requiredText(500),
  note: optionalText(500),
});
export type WorkLinkSave = z.infer<typeof workLinkSchema>;

export type WorkLinkDto = {
  id: string;
  field: 'code' | 'name';
  from: string;
  to: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

export const placeRuleSchema = z.object({
  source: requiredText(300),
  place: requiredText(300),
});
export type PlaceRuleSave = z.infer<typeof placeRuleSchema>;
export type PlaceRuleDto = PlaceRuleSave & { id: string };

export const spRuleSchema = z.object({
  prefix: z
    .string()
    .trim()
    .regex(/^\d{2}$/, 'Две цифры сборника, например 09'),
  standards: requiredText(3000),
});
export type SpRuleSave = z.infer<typeof spRuleSchema>;
export type SpRuleDto = SpRuleSave & { id: string };

/** Значения СП по умолчанию — показать в справочнике, пока ПТО не правил. */
export type SpRuleDefault = { prefix: string; standards: string };
