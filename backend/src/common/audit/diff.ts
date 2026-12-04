/** Поля, значения которых поменялись: `{ поле: [было, стало] }`. */
export function diff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const [key, next] of Object.entries(after)) {
    if (next === undefined) continue;
    const prev = before[key];
    const norm = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : (v ?? null));
    if (JSON.stringify(norm(prev)) !== JSON.stringify(norm(next)))
      out[key] = [norm(prev), norm(next)];
  }
  return out;
}
