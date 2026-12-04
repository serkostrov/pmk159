/**
 * Контракты документов качества (docs/PLAN.md, этап 6).
 */
import { z } from 'zod';
import { idSchema, optionalText, requiredText } from './common.js';

export const QUALITY_DOCUMENT_KINDS = [
  'certificate',
  'declaration',
  'passport',
  'quality',
  'other',
] as const;
export type QualityDocumentKind = (typeof QUALITY_DOCUMENT_KINDS)[number];

export const QUALITY_DOCUMENT_KIND_LABELS: Record<QualityDocumentKind, string> = {
  certificate: 'Сертификат соответствия',
  declaration: 'Декларация о соответствии',
  passport: 'Паспорт качества',
  quality: 'Документ о качестве',
  other: 'Иной документ',
};

export const qualityDocumentInputSchema = z.object({
  name: requiredText(500),
  keywords: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
  actText: optionalText(2000),
  kind: z.enum(QUALITY_DOCUMENT_KINDS).default('other'),
  number: optionalText(200),
  documentDate: z.iso.date().nullable().optional(),
  validUntil: z.iso.date().nullable().optional(),
  note: optionalText(1000),
});
export type QualityDocumentInput = z.infer<typeof qualityDocumentInputSchema>;

export type QualityDocumentDto = {
  id: string;
  name: string;
  keywords: string[];
  actText: string | null;
  kind: QualityDocumentKind;
  number: string | null;
  documentDate: string | null;
  validUntil: string | null;
  note: string | null;
  pdfFileName: string | null;
  pdfSize: number | null;
  hasPdf: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Применение документа к материалам по имени материала в акте. */
export const qualityApplySchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(2000),
        documentId: idSchema.nullable(),
      }),
    )
    .min(1)
    .max(500),
});
export type QualityApply = z.infer<typeof qualityApplySchema>;

export type QualityApplyResult = {
  /** Актов изменено */
  updatedActs: number;
  /** Выгруженных актов пропущено */
  skippedExported: number;
  /** Материалов изменено */
  materialsUpdated: number;
  /** Имена, которых нет в актах импорта */
  notFound: string[];
};

export type ImportQualityMaterial = {
  name: string;
  actsCount: number;
  exportedCount: number;
  candidates: QualityDocumentDto[];
};

export type ImportQualityReport = {
  importId: string;
  materials: ImportQualityMaterial[];
  documents: QualityDocumentDto[];
  missing: number;
};

export const PDF_MAX_BYTES = 10 * 1024 * 1024;
export const PDF_MIME = 'application/pdf';
