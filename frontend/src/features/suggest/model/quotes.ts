/**
 * Кавычки из ЕГРЮЛ ("…") → «ёлочки», как в актах: ООО "СМП "ПОРТАЛ"" → ООО «СМП «ПОРТАЛ»».
 * Открывающая — в начале строки или после пробела и скобки, остальные — закрывающие.
 */
export function toGuillemets(value: string): string {
  return value.replace(/"/g, (_, offset: number, text: string) =>
    offset === 0 || /[\s(«]/.test(text[offset - 1]) ? '«' : '»',
  );
}
