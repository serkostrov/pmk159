/**
 * Проверка реквизитов по контрольной сумме (docs/PLAN.md, этап 4).
 * Без внешних сервисов: ИНН 10/12 цифр, ОГРН 13/15 цифр.
 */

/** Только цифры: пробелы, дефисы и «№» в реквизитах не значимы. */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

const inn10Weights = [2, 4, 10, 3, 5, 9, 4, 6, 8];
const inn11Weights = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
const inn12Weights = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];

const checksum = (digits: string, weights: number[]) =>
  (digits
    .split('')
    .slice(0, weights.length)
    .reduce((sum, digit, i) => sum + Number(digit) * weights[i], 0) %
    11) %
  10;

/** ИНН юридического лица — 10 цифр, ИП и физлица — 12; пустая строка считается незаполненной. */
export function isValidInn(value: string): boolean {
  const inn = digitsOnly(value);
  if (!inn) return false;
  if (inn.length === 10) return checksum(inn, inn10Weights) === Number(inn[9]);
  if (inn.length === 12) {
    return (
      checksum(inn, inn11Weights) === Number(inn[10]) &&
      checksum(inn, inn12Weights) === Number(inn[11])
    );
  }
  return false;
}

/** ОГРН юридического лица — 13 цифр, ОГРНИП — 15. */
export function isValidOgrn(value: string): boolean {
  const ogrn = digitsOnly(value);
  if (!ogrn) return false;
  if (ogrn.length === 13) {
    return (Number(ogrn.slice(0, 12)) % 11) % 10 === Number(ogrn[12]);
  }
  if (ogrn.length === 15) {
    return (Number(ogrn.slice(0, 14)) % 13) % 10 === Number(ogrn[14]);
  }
  return false;
}

/** Текст ошибки для формы; пусто — ошибки нет. */
export function innError(value: string): string | null {
  if (!digitsOnly(value)) return null;
  return isValidInn(value) ? null : 'ИНН не проходит проверку контрольной суммы';
}

export function ogrnError(value: string): string | null {
  if (!digitsOnly(value)) return null;
  return isValidOgrn(value) ? null : 'ОГРН не проходит проверку контрольной суммы';
}
