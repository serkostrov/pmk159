import type { PartySuggestion } from '@contracts';
import { isValidInn, isValidOgrn } from '@core';
import { useState } from 'react';
import { toast } from 'sonner';
import { findPartyById, useSuggestStatus } from '@/entities/suggest';
import { Button } from '@/shared/ui/button';
import { Loader2, Search } from '@/shared/ui/icons';
import { toGuillemets } from '../model/quotes';

/**
 * Кнопка поиска в ЕГРЮЛ под своим полем: мелкая ссылка вплотную к полю, чтобы было видно,
 * по какому значению ищем. Без подсказок (нет токена) не показывается.
 */
export function LookupLink({
  label,
  hint,
  disabled,
  loading,
  onClick,
}: {
  label: string;
  /** Подсказка при наведении; когда кнопка недоступна — что ввести */
  hint: string;
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
}) {
  return (
    <div className="-mt-1">
      <Button
        type="button"
        variant="link"
        size="xs"
        className="h-auto px-0 py-0.5"
        onClick={onClick}
        disabled={disabled || loading}
        title={hint}
      >
        {loading ? <Loader2 className="animate-spin" /> : <Search />}
        {label}
      </Button>
    </div>
  );
}

/** Подставляет найденные реквизиты и сообщает, если организация ликвидирована. */
export function applyParty(party: PartySuggestion, onFound: (party: PartySuggestion) => void) {
  onFound({ ...party, name: toGuillemets(party.name) });
  if (party.inactive) toast.warning('Организация ликвидирована или ликвидируется');
  else toast.success('Реквизиты заполнены из ЕГРЮЛ');
}

const BY_ID = {
  inn: { label: 'Заполнить по ИНН', check: isValidInn, invalid: 'Введите верный ИНН' },
  ogrn: { label: 'Заполнить по ОГРН', check: isValidOgrn, invalid: 'Введите верный ОГРН' },
} as const;

/**
 * «Заполнить по ИНН» / «Заполнить по ОГРН» — под своим полем. Не нашли или сервис
 * не ответил — сообщение, форма остаётся как была.
 */
export function LookupByIdButton({
  kind,
  value,
  onFound,
}: {
  kind: keyof typeof BY_ID;
  value: string;
  onFound: (party: PartySuggestion) => void;
}) {
  const enabled = useSuggestStatus();
  const [loading, setLoading] = useState(false);
  if (!enabled) return null;
  const { label, check, invalid } = BY_ID[kind];
  const valid = check(value.trim());

  const lookup = async () => {
    setLoading(true);
    const party = await findPartyById(value);
    setLoading(false);
    if (!party) {
      toast.error('Не нашли организацию в ЕГРЮЛ или сервис подсказок не ответил');
      return;
    }
    applyParty(party, onFound);
  };

  return (
    <LookupLink
      label={label}
      hint={valid ? 'Наименование, ИНН, ОГРН и адрес из ЕГРЮЛ' : invalid}
      disabled={!valid}
      loading={loading}
      onClick={lookup}
    />
  );
}
