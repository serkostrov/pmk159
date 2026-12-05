/**
 * Подсказка объекта для импорта: по строке «Стройка / Объект» из шапки КС-2 и имени файла.
 * Только подсказка — привязывает человек. Совпадения ищем по основам слов, общие слова
 * («капитальный», «ремонт», «здания») не считаем.
 */

const STOP = new Set([
  'капита',
  'ремонт',
  'здания',
  'здание',
  'строит',
  'реконс',
  'объект',
  'распол',
  'адресу',
  'приобр',
  'оборуд',
  'мебели',
  'инвент',
  'благоу',
  'террит',
  'район',
  'муници',
  'респуб',
  'татарс',
  'версия',
  'versio',
  'акт',
  'форме',
  'смр',
  'кс',
  'улица',
  'отделе',
]);

/** Основы слов: первые 6 букв слов от 5 букв и аббревиатуры от 3 заглавных (СДК, ЦРБ). */
export function wordStems(text: string): Set<string> {
  const stems = new Set<string>();
  for (const word of text.replace(/[_.,«»"()№/\\-]+/g, ' ').split(/\s+/)) {
    if (!word) continue;
    const lower = word.toLowerCase().replace(/ё/g, 'е');
    if (/^[А-ЯЁ]{3,5}$/.test(word)) {
      if (!STOP.has(lower)) stems.add(lower);
      continue;
    }
    if (!/^[а-яё]{5,}$/i.test(word)) continue;
    const stem = lower.slice(0, 6);
    if (!STOP.has(stem)) stems.add(stem);
  }
  return stems;
}

/**
 * Лучший объект для текста КС-2. null — нет совпадений или два объекта набрали поровну:
 * лучше не подсказать, чем подсказать не тот.
 */
export function suggestObject<T extends { id: string; name: string }>(
  texts: (string | null | undefined)[],
  objects: readonly T[],
): T | null {
  const source = new Set<string>();
  for (const text of texts) if (text) for (const stem of wordStems(text)) source.add(stem);
  if (!source.size) return null;
  const scored = objects
    .map((object) => {
      let score = 0;
      for (const stem of wordStems(object.name)) if (source.has(stem)) score++;
      return { object, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length || scored[1]?.score === scored[0].score) return null;
  return scored[0].object;
}
