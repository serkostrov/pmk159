const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD`, ISO или уже `ДД.ММ.ГГГГ` (так даты пишет Excel) → `ДД.ММ.ГГГГ`. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}.${m}.${y}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${formatDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** plural(5, 'объект', 'объекта', 'объектов') → 'объектов' */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export function formatDaysLeft(days: number | null): string {
  if (days === null) return '';
  if (days < 0) return `просрочен на ${-days} ${plural(-days, 'день', 'дня', 'дней')}`;
  return `осталось ${days} ${plural(days, 'день', 'дня', 'дней')}`;
}

const money = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Сумма в рублях: `1 838 006,88 ₽`. */
export function formatMoney(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${money.format(value)} ₽`;
}

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });

export function formatNumber(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : number.format(value);
}

/** Размер файла для списка: `2,4 МБ`. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} МБ`;
}
