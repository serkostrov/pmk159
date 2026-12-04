/**
 * Формирование АОСР по позициям КС-2 / сметы (docs/PLAN.md, этап 2).
 * Чистый код без Nest, Prisma и Node API: работает и на сервере, и в браузере.
 *
 * Правила (сверены с прототипом и «Копией автозаполнения» заказчика):
 * 1. Работа — отдельный акт. Объём — физический: «0,16 × 100 м2» → «16 м2»
 *    (запятая, до 2 знаков, без «16,000000002»).
 * 2. Поправка «на каждый 1 см…» принадлежит работе выше: в п.1 идёт её стоимость, а единица
 *    и количество поправки не дублируются.
 * 3. Материалы ФСБЦ привязываются к ближайшей работе выше в том же разделе и подразделе.
 *    Отрицательные (замена) в акт не идут, а их название убирается из состава материалов;
 *    расходники (круги, диски, свёрла) не идут. Материал без работы виден в отчёте, а не
 *    теряется молча.
 * 4. Исполнительная схема — по ключевым словам подраздела и наименования.
 * 5. Пункт 7 — только для связанных работ из таблицы связей; где связи нет (демонтаж), пусто.
 *    «Очистка от строительного мусора» по умолчанию не ставится.
 */
import type { Position } from './rows.js';
import { norm } from './text.js';

export type ActStatus = 'ready' | 'no_quality_doc' | 'needs_scheme';

/** Материал, вошедший в п.3 акта. */
export type ActMaterial = {
  /** id позиции импорта — по нему живёт ручная перепривязка */
  positionId: string;
  name: string;
  code: string;
  unit: string;
  qty: number | null;
  /** Документ качества материала (этап 6) */
  qualityDocumentId?: string;
  qualityText?: string;
};

/** Позиция, вошедшая в акт, — для сверки с файлом заказчика. */
export type ActSource = {
  positionId: string;
  code: string;
  qty: number | null;
  cost: number | null;
  kind: Position['kind'];
};

export type WorkAct = {
  /** Ключ акта в рамках импорта: id работы */
  workPositionId: string;
  /** Номер акта: строка — бывают «4А» */
  number: string;
  section: string | null;
  subsection: string | null;
  /** п.1 — наименование работ и объём */
  works: string;
  /** Физический объём без единицы: «16», «0,19» */
  volume: string | null;
  unit: string | null;
  /** п.3 — материалы */
  materials: ActMaterial[];
  /** п.4 — исполнительная схема */
  scheme: string | null;
  needsScheme: boolean;
  /** п.6 — СП и СНиП по сборнику ГЭСН */
  standards: string;
  /** п.7 — последующая работа; null — не связана, пункт остаётся пустым */
  subsequent: string | null;
  /** Следующий акт в том же подразделе — подсказка для п.7, когда связь не задана */
  nextInPlace: { number: string; works: string } | null;
  /** Уверенность в п.7: «связь» — из таблицы связей, «подсказка» — следующий акт подраздела */
  linkSource: 'link' | 'suggestion' | null;
  status: ActStatus;
  /** Пояснения к статусу и составу акта */
  notes: string[];
  /** Все позиции файла, вошедшие в акт */
  sources: ActSource[];
};

/** Материал, к которому не нашлась работа. Виден в отчёте, а не молча теряется. */
export type UnlinkedMaterial = {
  positionId: string;
  code: string;
  name: string;
  unit: string;
  qty: number | null;
  section: string | null;
  subsection: string | null;
  reason: 'before_first_work' | 'no_work';
};

/** Связь «работа → последующая работа» для п.7 (docs/PLAN.md, договорённость 01.12). */
export type WorkLinkInput = {
  /** Шифр расценки без сборника («09-08-001-01») или наименование работы — по `field` */
  from: string;
  /** Наименование последующей работы как в акте */
  to: string;
  /** `code` — искать по шифру, `name` — по наименованию; пусто — сначала по одному, потом по другому */
  field?: 'code' | 'name';
};

export type BuildActsOptions = {
  /** Справочники правил из базы; нет — встроенные */
  rules?: Partial<RuleSet>;
  /** Начать нумерацию с этого номера */
  startNumber?: number;
};

/** Правило СП: сборник ГЭСН → нормативные документы (п.6). */
export type SpRule = { prefix: string; standards: string };

/** Место в акте: подраздел → родительный падеж. Правится в справочнике, не морфологией. */
export type PlaceRule = { source: string; place: string };

/** Всё, что правится в справочниках правил (этап 6 даст им экран правки). */
export type RuleSet = {
  spRules: SpRule[];
  places: PlaceRule[];
  /** Связи работ для п.7 */
  links: WorkLinkInput[];
  /** Расходники, которые не идут в п.3 */
  consumables: string[];
  /** Ключевые слова исполнительной схемы и исключения */
  schemeKeywords: string[];
  schemeExceptions: string[];
};

/** Правила по умолчанию — встроенные таблицы. Справочники из базы накладываются поверх. */
export function defaultRules(): RuleSet {
  return {
    spRules: DEFAULT_SP_RULES,
    places: [],
    links: [],
    consumables: CONSUMABLES,
    schemeKeywords: SCHEME_KEYWORDS,
    schemeExceptions: SCHEME_EXCEPTIONS,
  };
}

/**
 * Расходники: в акт не идут (таблицы правил — в БД на этапе 6, пока встроенный список).
 * Сравнение по началу наименования материала: «Круг алмазный отрезной…», «Электроды…».
 */
export const CONSUMABLES = [
  'круг отрезной',
  'круг алмазный',
  'круг шлифовальный',
  'круг зачистной',
  'круг лепестковый',
  'диск отрезной',
  'диск алмазный',
  'диск пильный',
  'полотно пильное',
  'полотно ножовочное',
  'сверло',
  'бур',
  'бита',
  'электрод',
  'проволока сварочная',
];

/**
 * Пункт 6: сборники ГЭСН → действующие СП. Начало таблицы по прототипу и образцам заказчика;
 * полный справочник правит ПТО на этапе 6.
 */
export const DEFAULT_SP_RULES: SpRule[] = [
  {
    prefix: '06',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 63.13330.2018 «Бетонные и железобетонные конструкции», СП 45.13330.2017 «Земляные сооружения, основания и фундаменты»',
  },
  {
    prefix: '09',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 70.13330.2012 «Несущие и ограждающие конструкции»',
  },
  {
    prefix: '10',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 71.13330.2017 «Изоляционные и отделочные покрытия»',
  },
  {
    prefix: '11',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 29.13330.2011 «Полы», СП 71.13330.2017 «Изоляционные и отделочные покрытия»',
  },
  {
    prefix: '13',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 72.13330.2016 «Защита строительных конструкций и сооружений от коррозии»',
  },
  {
    prefix: '15',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 71.13330.2017 «Изоляционные и отделочные покрытия»',
  },
  {
    prefix: '16',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 73.13330.2016 «Внутренние санитарно-технические системы зданий»',
  },
  {
    prefix: '18',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 73.13330.2016 «Внутренние санитарно-технические системы зданий»',
  },
  {
    prefix: '26',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 61.13330.2012 «Тепловая изоляция оборудования и трубопроводов»',
  },
  {
    prefix: '27',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 45.13330.2017 «Земляные сооружения, основания и фундаменты»',
  },
  {
    prefix: '31',
    standards: 'СП 12-135-2003 «Безопасность труда в строительстве», СП 29.13330.2011 «Полы»',
  },
  {
    prefix: '35',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 45.13330.2017 «Земляные сооружения, основания и фундаменты»',
  },
  {
    prefix: '38',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 73.13330.2016 «Внутренние санитарно-технические системы зданий»',
  },
  {
    prefix: '46',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 325.1325800.2017 «Здания и сооружения. Правила производства работ при демонтаже и утилизации»',
  },
  {
    prefix: '58',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 325.1325800.2017 «Здания и сооружения. Правила производства работ при демонтаже и утилизации»',
  },
  {
    prefix: '59',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 325.1325800.2017 «Здания и сооружения. Правила производства работ при демонтаже и утилизации»',
  },
  {
    prefix: '65',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 73.13330.2016 «Внутренние санитарно-технические системы зданий»',
  },
  {
    prefix: '68',
    standards:
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 325.1325800.2017 «Здания и сооружения. Правила производства работ при демонтаже и утилизации»',
  },
];

/**
 * Исполнительная схема нужна, если в месте или наименовании есть эти слова. По образцам
 * заказчика: сверление отверстий, монтаж металлоконструкций, армирование, бетонирование,
 * демонтаж металлических конструкций, прокладка трубопроводов.
 * TODO(заказчик): полный список ключевых слов — таблица правил на этапе 6.
 */
export const SCHEME_KEYWORDS = [
  'сверление',
  'монтаж металлических конструкций',
  'монтаж металлоконструкций',
  'монтаж связей',
  'армирован',
  'бетонирован',
  'опалубк',
  'прокладка трубопроводов',
  'монтаж перегородок',
  'устройство фундаментов',
];

/** Когда схема точно не нужна. */
export const SCHEME_EXCEPTIONS = ['не требуется'];

/** Первая буква в нижний регистр: «Входные группы» → «входные группы». */
export const lowerFirst = (text: string) => (text ? text[0].toLowerCase() + text.slice(1) : text);

/** Наименование работы для п.1 без завершающей точки. */
export function workName(name: string): string {
  return lowerFirst(
    name
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[.;]+$/, ''),
  );
}

/**
 * Разборка, демонтаж, снятие. `\b` в JS не работает с кириллицей, поэтому граница слова —
 * начало строки или не-буква.
 */
const DEMOLITION = /(^|[^а-яёa-z])(разборка|демонтаж|снятие)/;
export const isDemolition = (name: string) => DEMOLITION.test(norm(name));

/**
 * Строка исполнительной схемы для п.4 акта; null — схема не требуется.
 * `context` — подраздел: ключевые слова ищутся и в нём. `where` — место в родительном падеже
 * из справочника мест; текст как у заказчика: «Исполнительная схема на армирование
 * подстилающих слоев и набетонок входной группы».
 */
export function schemeFor(
  context: string | null,
  name: string,
  keywords: string[] = SCHEME_KEYWORDS,
  exceptions: string[] = SCHEME_EXCEPTIONS,
  where: string | null = null,
): string | null {
  const haystack = norm(`${context ?? ''} ${name}`);
  if (exceptions.some((w) => haystack.includes(norm(w)))) return null;
  if (!keywords.some((w) => haystack.includes(norm(w)))) return null;
  // Разборка и демонтаж — без схемы («демонтаж металлических конструкций» содержит
  // «монтаж металлических конструкций»). Где схема всё же нужна — пометка «проверьте п.4».
  if (isDemolition(name)) return null;
  return `Исполнительная схема на ${workName(name)}${where ? ` ${where}` : ''}`;
}

/** Сборник ГЭСН из шифра: «ГЭСН09-08-001-01», «ГЭСНр68-02-004-18», ФЕР / ТЕР → «09». */
export function collectionCode(code: string): string | null {
  const match = code.trim().match(/^(ГЭСН|ГСН|ФЕР|ТЕР)[рмп]?\s*-?\s*(\d{2})(?=\d|-)/i);
  return match ? match[2] : null;
}

/** Шифр расценки без сборника: «0908-001-01» в виде «09-08-001-01» — ключ для связей и поправок. */
export function rateKey(code: string): string | null {
  const match = code
    .trim()
    .match(/^(?:ГЭСН|ГСН|ФЕР|ТЕР)[рмп]?-?(\d{2})-?(\d{2})-?(\d{3})-?(\d{2})/i);
  return match ? `${match[1]}-${match[2]}-${match[3]}-${match[4]}` : null;
}

/** Норма, к которой относится поправка: «… добавить к норме 27-06-002-17» → «27-06-002-17». */
export function correctionTarget(name: string): string | null {
  const match = name.match(/к\s+норме\s*:?\s*(\d{2}-\d{2}-\d{3}-\d{2})/i);
  return match?.[1] ?? null;
}

const BASE_STANDARD = 'СП 12-135-2003 «Безопасность труда в строительстве»';
const DEMOLITION_STANDARD =
  'СП 325.1325800.2017 «Здания и сооружения. Правила производства работ при демонтаже и утилизации»';

/**
 * СП по сборнику; если сборника нет в правилах — только базовый документ. Разборке и демонтажу
 * заказчик ставит СП 325 при любом сборнике (ГЭСНр53 «разборка каркаса сцены» и т. п.).
 */
export function standardsFor(code: string, rules: SpRule[] = DEFAULT_SP_RULES, name = ''): string {
  const collection = collectionCode(code);
  const rule = collection ? rules.find((r) => r.prefix === collection) : undefined;
  const standards = rule ? rule.standards : BASE_STANDARD;
  if (!isDemolition(name) || standards.includes('325.1325800')) return standards;
  return `${BASE_STANDARD}, ${DEMOLITION_STANDARD}`;
}

/** Единица с множителем: «100 м2» → { factor: 100, unit: 'м2' }; «шт» → { factor: 1, unit: 'шт' }. */
export function splitUnit(unit: string): { factor: number; unit: string } {
  const match = unit.trim().match(/^(\d+)\s*(.+)$/);
  if (!match) return { factor: 1, unit: unit.trim() };
  return { factor: Number(match[1]), unit: match[2].trim() };
}

/** 16.000000002 → «16», 0.19245 → «0,19», 1.5 → «1,5». Без хвостов плавающей точки. */
export function formatAmount(value: number, digits = 2): string {
  return String(Number(value.toFixed(digits))).replace('.', ',');
}

/** Физический объём: «0,16 × 100 м2» → { amount: '16', unit: 'м2' }. */
export function physicalVolume(
  unit: string,
  qty: number | null,
): { amount: string; unit: string } | null {
  if (qty === null || !unit || qty <= 0) return null;
  const { factor, unit: base } = splitUnit(unit);
  return { amount: formatAmount(qty * factor), unit: base.replace(/\.$/, '') };
}

/**
 * Место в акте по словарю: «Входные группы» → «входной группы». Словарь правится в
 * справочнике (этап 6); без правила берём подраздел как есть, с маленькой буквы.
 */
export function placeOf(subsection: string | null, rules: PlaceRule[] = []): string | null {
  if (!subsection) return null;
  const key = norm(subsection);
  const rule = rules.find((r) => norm(r.source) === key);
  return rule ? rule.place : lowerFirst(subsection.trim());
}

/** Место только из справочника (родительный падеж) — его можно ставить в текст акта. */
export function ruledPlace(subsection: string | null, rules: PlaceRule[] = []): string | null {
  if (!subsection) return null;
  const key = norm(subsection);
  return rules.find((r) => norm(r.source) === key)?.place ?? null;
}

/** Работа, на которую заказчик в образцах давал схему, но правило её не поймало. */
function mentionsSchemeSubject(work: Position): boolean {
  const haystack = norm(`${work.subsection ?? ''} ${work.name}`);
  return /(металл|армир|бетон|опалуб|трубопровод|фундамент)/.test(haystack);
}

/** Расходник — по началу наименования («Круг алмазный…», «Сверло…»), а не по вхождению. */
export function isConsumable(name: string, consumables: string[] = CONSUMABLES): boolean {
  const n = norm(name);
  return consumables.some((w) => n.startsWith(norm(w)));
}

const sameScope = (a: Position, b: Position) =>
  a.section === b.section && a.subsection === b.subsection;

export type ActDraft = {
  work: Position;
  corrections: Position[];
  materials: Position[];
};

/**
 * Разложить позиции на черновики актов: работа, её поправки и материалы.
 * Материал ищет ближайшую работу выше в том же разделе и подразделе; отрицательные
 * пропускаются, но работа-опора для следующих материалов остаётся прежней.
 */
export function groupPositions(positions: Position[]): {
  drafts: ActDraft[];
  unlinked: UnlinkedMaterial[];
} {
  const drafts: ActDraft[] = [];
  const unlinked: UnlinkedMaterial[] = [];
  let current: ActDraft | null = null;

  for (const p of positions) {
    if (p.kind === 'work') {
      current = { work: p, corrections: [], materials: [] };
      drafts.push(current);
      continue;
    }
    if (p.kind === 'correction') {
      const target = correctionTarget(p.name);
      const byTarget = target
        ? [...drafts].reverse().find((d) => rateKey(d.work.code) === target)
        : undefined;
      const host = byTarget ?? current;
      if (host) host.corrections.push(p);
      continue;
    }
    if (p.excluded === 'negative') continue;
    if (!current || !sameScope(current.work, p)) {
      unlinked.push({
        positionId: p.id ?? String(p.row),
        code: p.code,
        name: p.name,
        unit: p.unit,
        qty: p.qty,
        section: p.section,
        subsection: p.subsection,
        reason: current ? 'before_first_work' : 'no_work',
      });
      continue;
    }
    current.materials.push(p);
  }
  return { drafts, unlinked };
}

/** Пункт 7: наименование последующей работы по таблице связей; нет связи — null. */
export function subsequentWork(
  work: Position,
  all: Position[],
  links: WorkLinkInput[],
): string | null {
  if (!links.length) return null;
  const code = rateKey(work.code);
  const name = norm(work.name);
  const matches = (l: WorkLinkInput) => {
    const from = norm(l.from);
    if (l.field === 'code') return code !== null && from === code;
    if (l.field === 'name') return norm(l.from) === name;
    return from === name || (code !== null && from === code);
  };
  const link = links.find(matches);
  if (!link) return null;
  const next = all.find((p) => p.kind === 'work' && norm(p.name) === norm(link.to));
  return workName(next ? next.name : link.to);
}

/**
 * Собрать акты по позициям. У каждой позиции должен быть `id` — по нему акт привязывается
 * к базе (не по номеру строки файла: при новом импорте номера съедут).
 */
export function buildActs(
  positions: Position[],
  options: BuildActsOptions = {},
): { acts: WorkAct[]; unlinked: UnlinkedMaterial[] } {
  const rules = { ...defaultRules(), ...options.rules };
  const { drafts, unlinked } = groupPositions(positions);
  const start = options.startNumber ?? 1;

  const acts = drafts.map((draft, index): WorkAct => {
    const { work, corrections, materials } = draft;
    const volume = physicalVolume(work.unit, work.qty);
    // Подраздел в именительном падеже («Выравнивание земли») в текст акта не ставим — только
    // место из справочника: «… входной группы»
    const where = ruledPlace(work.subsection, rules.places);
    const scheme = schemeFor(
      work.subsection,
      work.name,
      rules.schemeKeywords,
      rules.schemeExceptions,
      where,
    );
    const actMaterials = materials
      .filter((m) => !isConsumable(m.name, rules.consumables))
      .map((m) => ({
        positionId: m.id ?? String(m.row),
        name: m.name,
        code: m.code,
        unit: m.unit,
        qty: m.qty,
      }));

    const notes: string[] = [];
    // TODO(заказчик): документы качества — этап 6. До справочника сертификатов статус
    // «нет документа качества» не ставим: материала без сертификата пока не проверить.
    if (materials.length > 0 && actMaterials.length === 0) {
      notes.push('Материалы только расходные — в п.3 акта не идут');
    }
    if (!scheme && mentionsSchemeSubject(work)) {
      notes.push('Заказчик в образцах давал схему на такую работу — проверьте п.4');
    }
    const status: ActStatus = scheme !== null ? 'needs_scheme' : 'ready';

    return {
      workPositionId: work.id ?? String(work.row),
      number: String(start + index),
      section: work.section,
      subsection: work.subsection,
      works: [
        `${workName(work.name)}${where ? ` ${where}` : ''}`,
        volume ? `${volume.amount}${volume.unit}` : null,
      ]
        .filter(Boolean)
        .join(', '),
      volume: volume?.amount ?? null,
      unit: volume?.unit ?? null,
      materials: actMaterials,
      scheme,
      needsScheme: scheme !== null,
      standards: standardsFor(work.code, rules.spRules, work.name),
      subsequent: subsequentWork(work, positions, rules.links),
      nextInPlace: null,
      linkSource: null,
      status,
      notes,
      sources: [work, ...corrections, ...materials].map((p) => ({
        positionId: p.id ?? String(p.row),
        code: p.code,
        qty: p.qty,
        cost: p.cost,
        kind: p.kind,
      })),
    };
  });

  // Подсказка для п.7: следующий акт в том же подразделе того же раздела
  const byScope = new Map<string, WorkAct[]>();
  for (const act of acts) {
    const key = `${act.section ?? ''}|${act.subsection ?? ''}`;
    byScope.set(key, [...(byScope.get(key) ?? []), act]);
  }
  for (const group of byScope.values()) {
    group.forEach((act, i) => {
      const next = group[i + 1];
      if (act.subsequent) act.linkSource = 'link';
      else if (next) {
        act.nextInPlace = { number: next.number, works: next.works };
        act.linkSource = 'suggestion';
      }
    });
  }

  return { acts, unlinked };
}
