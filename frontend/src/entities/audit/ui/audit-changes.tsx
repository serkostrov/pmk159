import { ACT_STATUS_LABELS, AUDIT_FIELD_LABELS, ROLE_LABELS } from '@contracts';

/** Коды значений, у которых есть человеческие подписи. */
const VALUE_LABELS: Record<string, Record<string, string>> = {
  role: ROLE_LABELS,
  status: ACT_STATUS_LABELS,
};

/** Значение для таблицы изменений: пустое — прочерк, объекты — коротким JSON. */
function show(value: unknown, key?: string): string {
  if (key && typeof value === 'string' && VALUE_LABELS[key]?.[value])
    return VALUE_LABELS[key][value];
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((v) => show(v)).join(', ');
  return JSON.stringify(value);
}

const isPair = (value: unknown): value is [unknown, unknown] =>
  Array.isArray(value) && value.length === 2;

/**
 * Подробности строки журнала. `{ поле: [было, стало] }` — таблицей «поле — было — стало»;
 * у групповых действий (объединение, выгрузка) — «поле — значение».
 */
export function AuditChanges({ changes }: { changes: Record<string, unknown> }) {
  const entries = Object.entries(changes);
  const pairs = entries.every(([, v]) => isPair(v));
  return (
    <div className="mt-2 overflow-hidden rounded-lg border text-xs">
      <table className="w-full">
        {pairs && (
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              <th className="px-2 py-1 text-left font-medium">Поле</th>
              <th className="px-2 py-1 text-left font-medium">Было</th>
              <th className="px-2 py-1 text-left font-medium">Стало</th>
            </tr>
          </thead>
        )}
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key} className="border-t first:border-t-0 align-top">
              <td className="px-2 py-1 font-medium whitespace-nowrap">
                {AUDIT_FIELD_LABELS[key] ?? key}
              </td>
              {pairs && isPair(value) ? (
                <>
                  <td className="px-2 py-1 break-words whitespace-pre-line text-muted-foreground line-through decoration-muted-foreground/40">
                    {show(value[0], key)}
                  </td>
                  <td className="px-2 py-1 break-words whitespace-pre-line">
                    {show(value[1], key)}
                  </td>
                </>
              ) : (
                <td className="px-2 py-1 break-words whitespace-pre-line" colSpan={2}>
                  {show(value, key)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
