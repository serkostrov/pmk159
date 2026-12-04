/**
 * Контракты выгрузки Word (docs/PLAN.md, этап 5).
 */
import { z } from 'zod';
import { idSchema } from './common.js';

/** Пакет: выбранные акты или все, если список пуст. */
export const actsExportSchema = z.object({
  actIds: z.array(idSchema).max(1000).optional(),
  /** Добавить в zip общий docx с разрывами страниц */
  combined: z.boolean().default(true),
});
export type ActsExport = z.infer<typeof actsExportSchema>;

/** Тело загрузки шаблона: имя и ручная привязка незнакомых полей. */
export const templateUploadBodySchema = z.object({
  name: z.string().trim().max(200).optional(),
  /** JSON: имя MERGEFIELD → тег */
  mapping: z.string().max(20_000).optional(),
});

export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type TemplateDto = {
  id: string;
  name: string;
  isDefault: boolean;
  fields: { name: string; tag: string }[];
  createdAt: string;
};

export type TemplateUploadResult = TemplateDto & {
  unknown: string[];
};
