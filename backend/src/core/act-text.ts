/**
 * Текстовые поля акта для предпросмотра и Word: п.1, п.3, п.7 одним текстом, как он попадёт
 * в документ. Тот же код нужен фронтенду и серверу, поэтому живёт в ядре.
 */
import type { ActMaterial } from './acts.js';
import { norm } from './text.js';

/** п.3 акта: материалы через запятую; «не применялись», если их нет. */
export function materialsText(materials: Pick<ActMaterial, 'name' | 'qualityText'>[]): string {
  return materials.length
    ? materials.map((m) => m.qualityText?.trim() || m.name).join(', ')
    : 'не применялись';
}

/** п.1 + номер позиции сметы для навигации по акту: «№ 21. демонтаж…». */
export function numberedWorks(seq: string | null | undefined, works: string): string {
  return seq ? `№ ${seq}. ${works}` : works;
}

/** Сравнение текстов без учёта регистра и лишних пробелов. */
export const sameText = (a: string, b: string) => norm(a) === norm(b);

/**
 * п.7 ссылается на акт: текст п.7 — название работы без объёма («планировка участка»), а п.1
 * акта — название, место и объём («планировка участка, 120м2»). Поэтому сравниваем начало.
 */
export function refersToWorks(subsequent: string | null | undefined, works: string): boolean {
  const ref = norm(subsequent ?? '').replace(/[.,;]+$/, '');
  if (!ref) return false;
  const target = norm(works);
  return target === ref || target.startsWith(`${ref},`) || target.startsWith(`${ref} `);
}

/**
 * п.6 объединённого акта: документы всех актов без повторов. «СП 12-135-2003 …» есть
 * почти в каждом акте — в общем тексте он должен быть один раз.
 */
export function mergeStandards(list: (string | null | undefined)[]): string {
  const docs: string[] = [];
  const seen = new Set<string>();
  for (const text of list) {
    // Документы разделены запятой или «;» перед следующим «СП / СНиП / ГОСТ»
    for (const part of (text ?? '').split(/[,;]\s*(?=(?:СП|СНиП|ГОСТ|ВСН|РД)\s)/)) {
      const doc = part.trim();
      const key = norm(doc).replace(/["«»]/g, '');
      if (doc && !seen.has(key)) {
        seen.add(key);
        docs.push(doc);
      }
    }
  }
  return docs.join(', ');
}
