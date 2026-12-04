/** Без учёта регистра и «ё»: «Ёмкость» найдётся по «емкост». */
const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е');

/**
 * Поиск по списку в браузере: строка подходит, если каждое слово запроса есть
 * хотя бы в одном из полей. «кабель 3х2,5» найдёт «Кабель ВВГнг 3х2,5».
 */
export function matchesQuery(
  query: string,
  ...values: (string | number | null | undefined | false)[]
): boolean {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = norm(values.filter((v) => v !== null && v !== undefined && v !== false).join(' '));
  return words.every((w) => text.includes(w));
}

export function filterByQuery<T>(
  rows: T[],
  query: string,
  fields: (row: T) => (string | number | null | undefined | false)[],
): T[] {
  if (!query.trim()) return rows;
  return rows.filter((row) => matchesQuery(query, ...fields(row)));
}
