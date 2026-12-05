import type { PartySuggestion } from '@contracts';
import { useAddressSuggestions, usePartySuggestions, useSuggestStatus } from '@/entities/suggest';
import { useDebounced } from '@/shared/lib/use-debounced';
import { Autocomplete } from '@/shared/ui/autocomplete';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { toGuillemets } from '../model/quotes';

type TextProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/**
 * Наименование организации с подсказками из ЕГРЮЛ (DaData). Выбор подсказки отдаёт
 * реквизиты целиком — форма сама решает, что подставить. Без токена — обычное поле.
 */
export function PartyNameInput({
  onPick,
  ...props
}: TextProps & { onPick: (party: PartySuggestion) => void }) {
  const enabled = useSuggestStatus();
  const query = useDebounced(props.value);
  const items = usePartySuggestions(query, enabled);
  if (!enabled) {
    return <Input {...props} onChange={(e) => props.onChange(e.target.value)} />;
  }
  return (
    <Autocomplete
      {...props}
      items={items}
      itemKey={(party) => `${party.inn}-${party.kpp}-${party.ogrn}`}
      onSelect={(party) => onPick({ ...party, name: toGuillemets(party.name) })}
      renderItem={(party) => (
        <div className="min-w-0">
          <div className="font-medium">
            {toGuillemets(party.name)}
            {party.inactive && <span className="ml-1.5 text-destructive">ликвидирована</span>}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            ИНН {party.inn ?? '—'} · {party.address ?? 'адрес не указан'}
          </div>
        </div>
      )}
    />
  );
}

/** Адрес с подсказками DaData. Без токена — обычное многострочное поле. */
export function AddressInput(props: TextProps) {
  const enabled = useSuggestStatus();
  const query = useDebounced(props.value);
  const items = useAddressSuggestions(query, enabled);
  if (!enabled) {
    return (
      <Textarea {...props} className="min-h-16" onChange={(e) => props.onChange(e.target.value)} />
    );
  }
  return (
    <Autocomplete
      {...props}
      multiline
      items={items}
      itemKey={(item) => item.value}
      onSelect={(item) => props.onChange(item.value)}
      renderItem={(item) => item.value}
    />
  );
}
