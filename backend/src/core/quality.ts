/**
 * Документы качества материалов (docs/PLAN.md, этап 6).
 * Подбор по ключевым словам: регистр, ё/е, пунктуация и словоформы нормализуются,
 * несколько кандидатов возвращаются списком — первый молча не берём.
 */

import { stem } from './autofill-compare.js';
import { norm } from './text.js';

export type QualityDocumentLike = {
  id: string;
  name: string;
  keywords: string[];
  actText?: string | null;
};

const tokens = (value: string) =>
  norm(value)
    .toLowerCase()
    .replace(/[^\wа-яё0-9]+/gu, ' ')
    .split(' ')
    .filter(Boolean)
    .map(stem)
    .map((token) => token.replace(/ь$/u, ''))
    .filter(Boolean);

/** Строка для сравнения: «Эмали ПФ-115» и «эмаль пф 115» дают одинаковый набор основ. */
export function qualityTokens(value: string): string[] {
  return tokens(value);
}

export type QualityCandidate<T extends QualityDocumentLike> = {
  document: T;
  /** Сколько ключевых слов документа совпало; больше — точнее */
  score: number;
};

/**
 * Кандидаты для материала: подходят документы, у которых **все** значимые ключевые слова
 * встречаются в наименовании. Если ключевое слово одно («эмаль»), кандидатов будет
 * несколько — это и есть случай, когда нужен выбор пользователя.
 */
export function findQualityCandidates<T extends QualityDocumentLike>(
  materialName: string,
  documents: T[],
): QualityCandidate<T>[] {
  const material = new Set(tokens(materialName));
  if (!material.size) return [];
  const result: QualityCandidate<T>[] = [];
  for (const document of documents) {
    const keywords = [
      ...new Set(document.keywords.flatMap((keyword) => tokens(keyword)).filter(Boolean)),
    ];
    if (!keywords.length) continue;
    if (!keywords.every((keyword) => material.has(keyword))) continue;
    result.push({ document, score: keywords.length });
  }
  return result.sort(
    (a, b) => b.score - a.score || a.document.name.localeCompare(b.document.name, 'ru'),
  );
}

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

/** Реквизиты документа для п.3: «сертификат соответствия № … от 01.09.2023». */
export function qualityDocumentLabel(document: {
  kind: string;
  number: string | null;
  date: string | null;
}): string {
  // В нижний регистр — только вид документа: номер «РОСС RU.АГ75.Н01234» пишется как есть
  const kind = (
    QUALITY_DOCUMENT_KIND_LABELS[document.kind as QualityDocumentKind] ?? 'Документ качества'
  ).toLowerCase();
  const number = document.number ? ` № ${document.number}` : '';
  const date = document.date ? ` от ${document.date.split('-').reverse().join('.')}` : '';
  return `${kind}${number}${date}`;
}

/** Текст материала в п.3: сохранённый текст документа важнее исходного наименования. */
export function materialQualityText(material: {
  name: string;
  qualityText?: string | null;
}): string {
  return material.qualityText?.trim() || material.name;
}
