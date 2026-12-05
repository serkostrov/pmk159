import type { PartySuggestion } from '@contracts';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  SUGGEST_MIN_LENGTH,
  useAddressSuggestions,
  useFindParties,
  usePartySuggestions,
  useSuggestStatus,
} from '@/entities/suggest';
import { useDebounced } from '@/shared/lib/use-debounced';
import { Autocomplete } from '@/shared/ui/autocomplete';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { toGuillemets } from '../model/quotes';
import { applyParty, LookupLink } from './registry-lookup';

type TextProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/**
 * Наименование организации с подсказками из ЕГРЮЛ (DaData). Выбор подсказки отдаёт
 * реквизиты целиком — форма сама решает, что подставить. Без токена — обычное поле.
 *
 * Под полем — «Найти по названию»: одна организация — реквизиты сразу в форму,
 * несколько — открываем список под полем, выбирает пользователь.
 */
export function PartyNameInput({
  onPick,
  ...props
}: TextProps & { onPick: (party: PartySuggestion) => void }) {
  const enabled = useSuggestStatus();
  const query = useDebounced(props.value);
  const items = usePartySuggestions(query, enabled);
  const findParties = useFindParties();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  if (!enabled) {
    return <Input {...props} onChange={(e) => props.onChange(e.target.value)} />;
  }
  const canSearch = props.value.trim().length >= SUGGEST_MIN_LENGTH;

  const search = async () => {
    setLoading(true);
    const found = await findParties(props.value);
    setLoading(false);
    if (found.length === 0) {
      toast.error('Не нашли организацию в ЕГРЮЛ или сервис подсказок не ответил');
    } else if (found.length === 1) {
      applyParty(found[0], onPick);
    } else {
      inputRef.current?.focus();
      toast.info('Нашлось несколько организаций — выберите нужную в списке');
    }
  };

  return (
    <>
      <Autocomplete
        {...props}
        inputRef={inputRef}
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
      <LookupLink
        label="Найти по названию"
        hint={
          canSearch
            ? 'Наименование, ИНН, ОГРН и адрес из ЕГРЮЛ'
            : 'Введите хотя бы 3 символа названия'
        }
        disabled={!canSearch}
        loading={loading}
        onClick={search}
      />
    </>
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
