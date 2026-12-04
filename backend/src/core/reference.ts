/**
 * Справочник «Трансмет»: эталонные названия работ для п.1 (docs/PLAN.md, этап 6а).
 * Сопоставление — по коду ГЭСН/ФСБЦ, затем по наименованию с учётом словоформ.
 * Материалы, п.7 и этапы из базы не строим.
 */
import { similarity } from './autofill-compare.js';
import { norm } from './text.js';

export type ReferenceWorkLike = {
  id: string;
  code: string;
  name: string;
  unit: string;
};

export type ReferenceCandidate<T extends ReferenceWorkLike> = {
  work: T;
  score: number;
  reason: 'code' | 'name' | 'code+name';
};

/** Код без сборника и разделителей: «ГЭСН11-01-011-01» → «110101101». */
export function normalizeWorkCode(code: string): string {
  return norm(code)
    .toUpperCase()
    .replace(/^(ГЭСН|ФСБЦ|ТЕР|ФЕР)/u, '')
    .replace(/[^0-9A-ZА-Я]/gu, '');
}

/**
 * Один код: совпадает целиком или отличается только буквенной приставкой базы («ТМ…»).
 * Хвост цифр не сравниваем: «01-011-01» без сборника подошёл бы и к ГЭСН11, и к ГЭСН15.
 */
function sameCode(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 6 && long.endsWith(short) && !/\d/u.test(long.slice(0, -short.length));
}

/**
 * Кандидаты из базы: сначала точный/вложенный код, затем похожие названия.
 * Порог по названию низкий намеренно: ПТО подтверждает или правит название вручную.
 */
export function findReferenceCandidates<T extends ReferenceWorkLike>(
  work: { code: string; name: string; unit: string },
  references: T[],
): ReferenceCandidate<T>[] {
  const code = normalizeWorkCode(work.code);
  const result: ReferenceCandidate<T>[] = [];
  for (const reference of references) {
    const referenceCode = normalizeWorkCode(reference.code);
    const codeMatch = Boolean(code && referenceCode) && sameCode(code, referenceCode);
    const score = similarity(work.name, reference.name);
    if (!codeMatch && score < 0.35) continue;
    result.push({
      work: reference,
      score: codeMatch ? 1 : score,
      reason: codeMatch && score >= 0.35 ? 'code+name' : codeMatch ? 'code' : 'name',
    });
  }
  return result
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.work.name.length - a.work.name.length ||
        a.work.name.localeCompare(b.work.name, 'ru'),
    )
    .slice(0, 5);
}

/** Объём в конце п.1: «, 16м2», «, 0,45т», «, 1,2 пог.м» — число и единица с буквы. */
const VOLUME = /,\s*(\d[\d\s]*(?:[.,]\d+)?\s*[a-zа-яё][^,]*)$/iu;

/** Первая буква строчная, как в п.1 актов; аббревиатуру («ПВХ-трубы») не трогаем. */
const lowerFirst = (value: string) =>
  /^\p{Lu}\p{Lu}/u.test(value) ? value : value.charAt(0).toLowerCase() + value.slice(1);

/**
 * Эталонное название в п.1 с сохранением места и объёма:
 * «устройство стяжки кухни, 10м2» + работа сметы «Устройство стяжки» + эталон «Устройство
 * стяжки пола» → «устройство стяжки пола кухни, 10м2». Место — то, что стоит после
 * наименования работы из сметы; если п.1 уже правили вручную, место не угадываем.
 */
export function applyReferenceName(
  currentWorks: string,
  referenceName: string,
  workName = '',
): string {
  const volume = currentWorks.match(VOLUME);
  const head = (volume ? currentWorks.slice(0, volume.index) : currentWorks).trim();
  const base = workName.trim().toLowerCase();
  const place = base && head.toLowerCase().startsWith(base) ? head.slice(base.length) : '';
  const name = `${lowerFirst(referenceName.trim())}${place.trimEnd()}`;
  return volume ? `${name}, ${volume[1].trim()}` : name;
}
