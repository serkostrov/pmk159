/**
 * Сверка актов с файлом заказчика «Копия автозаполнение Мичан изм 1.xlsx» — внутренний
 * инструмент QA (docs/PLAN.md, этап 2, приёмка). Отчёт-дифф по п.1, п.3, п.4, п.6, п.7 и
 * статусу: расхождения разбираются вручную, исправляются в правилах или согласуются.
 *
 * Работает в двух видах:
 * - `compareActs` — чистый расчёт в ядре: акты нашего разбора + строки файла заказчика;
 * - скрипт `pnpm diff:acts` (scripts/diff-autofill.ts) — читает оба файла заказчика и печатает отчёт.
 *
 * Сопоставление акта и строки файла — по наименованию работы (токены без объёма) и, если
 * есть, по подразделу. Объёмы в файле заказчика забиты вручную, поэтому п.1 сравнивается
 * по словам, а не по символам.
 */
import { isConsumable, type WorkAct } from './acts.js';
import { norm } from './text.js';

/** Строка файла автозаполнения (лист «работы»). */
export type AutofillRow = {
  /** № АОСР, как в файле («4А» бывает в реестре, в листе — число) */
  number: string;
  /** п.1 в файле: наименование и объём («Разборка тротуаров … 16м2») */
  works: string;
  /** п.3 */
  materials: string;
  /** п.4 */
  scheme: string;
  /** п.6 */
  standards: string;
  /** п.7 */
  subsequent: string;
};

export type FieldDiff = {
  field: 'works' | 'materials' | 'scheme' | 'standards' | 'subsequent' | 'status';
  ours: string;
  theirs: string;
  verdict: 'same' | 'partial' | 'differs' | 'manual';
};

export type ActDiff = {
  act: { number: string; works: string };
  /** Строка файла заказчика, с которой сверяли; null — в файле такой работы нет */
  row: AutofillRow | null;
  fields: FieldDiff[];
};

/** Нормализация для сравнения: регистр, ё, пунктуация, пробелы, основа слова (морфология). */
export const plain = (s: string) =>
  norm(s)
    .toLowerCase()
    .replace(/[^\wа-яё0-9 ]+/gu, ' ')
    .split(' ')
    .filter(Boolean)
    .map(stem)
    .join(' ');

/**
 * Основа слова без окончания: «тротуаров» → «тротуар», «плитками» → «плитк».
 * Простая отсечка, а не морфология: для сравнения в отчёте этого хватает.
 */
export function stem(word: string): string {
  if (word.length <= 4 || /^\d/.test(word)) return word;
  return word.replace(
    /(ями|ами|ов|ев|ий|ый|ая|ое|ые|ой|ых|их|ую|юю|ем|ом|ам|ям|ах|ях|и|ы|а|я|у|ю|е|о)$/u,
    '',
  );
}

/** Объём в конце («19,2м2», «16 м2», «101,4м+124,04м») убираем: заказчик пишет его вручную. */
const withoutVolume = (s: string) =>
  plain(
    s.replace(/[\d,.]+\s*(м2|м3|м|т|шт|кг|л|100\s*м2|1000\s*м2|100\s*м3|10\s*м)[^\wа-яё]*$/giu, ''),
  );

const tokens = (s: string) =>
  new Set(
    withoutVolume(s)
      .split(' ')
      .map(stem)
      .filter((t) => t.length > 2),
  );

/** Слова, по которым наборы работ в «Копии автозаполнения» различаются. */
const STRONG =
  /разбор|демонтаж|устройств|монтаж|кладк|облицов|прокладк|установк|армир|окраск|огрунт|изоляц|подшив|штукатур|выравниван|стяжк|резк/i;

/** Похожесть двух наименований по общим словам, 0…1. */
export function similarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  const common = [...A].filter((t) => B.has(t)).length;
  // Коэффициент Дайса: длинное наименование не «похоже» на короткое только из-за 2 общих слов
  return (2 * common) / (A.size + B.size);
}

const strongWord = (s: string) => plain(s).match(STRONG)?.[0] ?? '';

/** Порог похожести наименований, ниже которого пару не предлагаем. */
const MIN_SIMILARITY = 0.35;

/**
 * Пары «акт — строка файла» для всех актов сразу: сначала самые похожие пары, потом
 * остальные. Последовательный перебор актов не годится: акт «разборка покрытий кровель из
 * листовой стали» забирал строку «разборка мелких покрытий из листовой стали», которая
 * точнее подходит другому акту, и дальше всё съезжало. Одна строка — одному акту.
 * Возвращает индекс строки для каждого акта, −1 — пары нет.
 */
export function matchActs(acts: Pick<WorkAct, 'works'>[], rows: AutofillRow[]): number[] {
  const pairs: { act: number; row: number; score: number }[] = [];
  acts.forEach((act, a) => {
    const verb = strongWord(act.works);
    rows.forEach((row, r) => {
      if (verb !== strongWord(row.works)) return;
      const score = similarity(act.works, row.works);
      if (score > MIN_SIMILARITY) pairs.push({ act: a, row: r, score });
    });
  });
  // При равной похожести — ближе по порядку: в файле заказчика акты идут в порядке работ
  pairs.sort((x, y) => y.score - x.score || x.act - y.act || x.row - y.row);
  const result = acts.map(() => -1);
  const usedRows = new Set<number>();
  for (const { act, row } of pairs) {
    if (result[act] !== -1 || usedRows.has(row)) continue;
    result[act] = row;
    usedRows.add(row);
  }
  return result;
}

/** Нет применявшихся материалов: в файле заказчика «не применялись». */
const NO_MATERIALS = 'не применялись';

const verdictOf = (ours: string, theirs: string): FieldDiff['verdict'] => {
  if (!theirs.trim()) return 'manual';
  if (plain(ours) === plain(theirs)) return 'same';
  if (plain(ours).includes(plain(theirs)) || plain(theirs).includes(plain(ours))) return 'partial';
  return 'differs';
};

const field = (
  name: FieldDiff['field'],
  ours: string,
  theirs: string,
  verdict: FieldDiff['verdict'] = verdictOf(ours, theirs),
): FieldDiff => ({ field: name, ours, theirs, verdict });

/** Материалы п.3: в файле несколько через запятую, со скобками сертификатов. */
export function compareMaterials(ours: string[], theirs: string): FieldDiff {
  const ourText = ours.length ? ours.join(', ') : NO_MATERIALS;
  const theirText = theirs.trim() || '—';
  if (plain(theirText) === plain(NO_MATERIALS)) {
    return field('materials', ourText, theirText, ours.length ? 'differs' : 'same');
  }
  if (!ours.length) return field('materials', ourText, theirText, 'differs');
  // Материалы — набор: считаем, сколько наших упомянуто в строке заказчика
  const haystack = ` ${plain(theirText)} `;
  const found = ours.filter((name) => {
    const first = tokens(name).values().next().value as string | undefined;
    return first ? haystack.includes(` ${first} `) : false;
  }).length;
  const verdict = found === ours.length ? 'same' : found > 0 ? 'partial' : 'differs';
  return field('materials', ourText, theirText, verdict);
}

/** Статус по файлу: заказчик ставил схему только там, где она нужна. */
export function compareStatus(needsScheme: boolean, theirScheme: string): FieldDiff {
  const scheme = theirScheme.trim();
  if (!scheme || plain(scheme) === 'не требуется') {
    return field(
      'status',
      needsScheme ? 'Нужна исполнительная схема' : 'Готов',
      'Схема не требуется',
      needsScheme ? 'differs' : 'same',
    );
  }
  return field(
    'status',
    needsScheme ? 'Нужна исполнительная схема' : 'Готов',
    scheme,
    needsScheme ? 'same' : 'differs',
  );
}

/** Все поля акта против строки файла. */
export function compareAct(
  act: {
    works: string;
    materials: { name: string }[];
    scheme: string | null;
    standards: string;
    subsequent: string | null;
    needsScheme: boolean;
  },
  row: AutofillRow,
): FieldDiff[] {
  return [
    field('works', act.works, row.works),
    compareMaterials(
      act.materials.map((m) => m.name),
      row.materials,
    ),
    field('scheme', act.scheme ?? '—', row.scheme.trim() || '—'),
    field('standards', act.standards, row.standards),
    field('subsequent', act.subsequent ?? '—', row.subsequent.trim() || '—'),
    compareStatus(act.needsScheme, row.scheme),
  ];
}

/** Расходники из материалов акта: их в п.3 быть не должно. */
export const consumablesIn = (act: WorkAct) => act.materials.filter((m) => isConsumable(m.name));

/**
 * Отчёт-дифф: акты нашего разбора против строк файла заказчика.
 * `manual` — в файле поле не заполнено, сравнить не с чем (разбирает человек).
 */
export function compareActs(
  acts: WorkAct[],
  rows: AutofillRow[],
): {
  diffs: ActDiff[];
  /** Строки файла, к которым не нашлось нашего акта */
  unmatchedRows: AutofillRow[];
  summary: Record<FieldDiff['verdict'], number>;
} {
  const matched = matchActs(acts, rows);
  const used = new Set(matched.filter((index) => index >= 0));
  const diffs = acts.map((act, a) => {
    const index = matched[a];
    if (index === -1) {
      return {
        act: { number: act.number, works: act.works },
        row: null,
        fields: [field('works', act.works, '—', 'manual')],
      };
    }
    const row = rows[index];
    return {
      act: { number: act.number, works: act.works },
      row,
      fields: compareAct(act, row),
    };
  });

  const summary: Record<FieldDiff['verdict'], number> = {
    same: 0,
    partial: 0,
    differs: 0,
    manual: 0,
  };
  for (const diff of diffs) for (const f of diff.fields) summary[f.verdict]++;

  return {
    diffs,
    unmatchedRows: rows.filter((_, index) => !used.has(index)),
    summary,
  };
}
