/**
 * Текстовые поля акта для предпросмотра и Word: п.1, п.3, п.7 одним текстом, как он попадёт
 * в документ. Тот же код нужен фронтенду и серверу, поэтому живёт в ядре.
 */
import type { ActMaterial } from './acts.js';
import { norm } from './text.js';

/** п.3 акта: материалы через запятую; «не применялись», если их нет. */
export function materialsText(materials: Pick<ActMaterial, 'name'>[]): string {
  return materials.length ? materials.map((m) => m.name).join(', ') : 'не применялись';
}

/** п.1 + номер позиции сметы для навигации по акту: «№ 21. демонтаж…». */
export function numberedWorks(seq: string | null | undefined, works: string): string {
  return seq ? `№ ${seq}. ${works}` : works;
}

/** Сравнение текстов без учёта регистра и лишних пробелов. */
export const sameText = (a: string, b: string) => norm(a) === norm(b);
