/**
 * Приказы и доверенности представителей (docs/PLAN.md, этап 4).
 * В акт попадает документ, действующий на дату акта, а не последний.
 */

export type DocumentLike = {
  kind: string;
  number: string;
  issuedAt: string | null;
  validFrom: string | null;
  validTo: string | null;
};

const labelOf = (kind: string) => (kind === 'proxy' ? 'доверенность' : 'приказ');

/** Документ действует на дату: границы включительно, пустая граница — без ограничения. */
export function isDocumentActive(document: DocumentLike, date: string): boolean {
  if (document.validFrom && date < document.validFrom) return false;
  if (document.validTo && date > document.validTo) return false;
  return true;
}

/**
 * Действующий документ: из нескольких — с более поздним началом срока, затем с более
 * поздней датой выдачи. Пустая дата акта — документа не выбираем: проверять нечего.
 */
export function activeDocument<T extends DocumentLike>(
  documents: T[],
  date: string | null,
): T | null {
  if (!date) return null;
  const active = documents.filter((document) => isDocumentActive(document, date));
  if (!active.length) return null;
  return active.sort((a, b) => {
    const from = (b.validFrom ?? '').localeCompare(a.validFrom ?? '');
    if (from !== 0) return from;
    return (b.issuedAt ?? '').localeCompare(a.issuedAt ?? '');
  })[0];
}

/** «приказ № 12/ПО от 15.01.2025» — формат как в шаблоне. */
export function documentLabel(document: DocumentLike): string {
  const issued = document.issuedAt ? ` от ${document.issuedAt.split('-').reverse().join('.')}` : '';
  return `${labelOf(document.kind)} № ${document.number}${issued}`;
}

/** Текст предупреждения, если на дату акта документа нет. */
export function documentWarning(
  representative: string,
  documents: DocumentLike[],
  date: string | null,
): string | null {
  if (!date) return null;
  if (!documents.length) return `У представителя «${representative}» нет приказа или доверенности`;
  if (activeDocument(documents, date)) return null;
  return `Документ представителя «${representative}» не действует на ${date.split('-').reverse().join('.')}`;
}
