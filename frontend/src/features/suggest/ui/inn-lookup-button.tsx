import type { PartySuggestion } from '@contracts';
import { isValidInn, isValidOgrn } from '@core';
import { useState } from 'react';
import { toast } from 'sonner';
import { findPartyById, useSuggestStatus } from '@/entities/suggest';
import { Button } from '@/shared/ui/button';
import { Loader2, Search } from '@/shared/ui/icons';
import { toGuillemets } from '../model/quotes';

/**
 * «Заполнить по ИНН»: реквизиты из ЕГРЮЛ по ИНН или ОГРН. Кнопки нет, если подсказки
 * выключены; не нашли или сервис не ответил — сообщение, форма остаётся как была.
 */
export function InnLookupButton({
  inn,
  ogrn,
  onFound,
}: {
  inn: string;
  ogrn: string;
  onFound: (party: PartySuggestion) => void;
}) {
  const enabled = useSuggestStatus();
  const [loading, setLoading] = useState(false);
  if (!enabled) return null;
  const query = isValidInn(inn) ? inn : isValidOgrn(ogrn) ? ogrn : '';

  const lookup = async () => {
    setLoading(true);
    const party = await findPartyById(query);
    setLoading(false);
    if (!party) {
      toast.error('Не нашли организацию по реквизитам или сервис подсказок не ответил');
      return;
    }
    onFound({ ...party, name: toGuillemets(party.name) });
    if (party.inactive) toast.warning('Организация ликвидирована или ликвидируется');
    else toast.success('Реквизиты заполнены из ЕГРЮЛ');
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={lookup}
      disabled={!query || loading}
      title={query ? 'Наименование, ИНН, ОГРН и адрес из ЕГРЮЛ' : 'Введите верный ИНН или ОГРН'}
    >
      {loading ? <Loader2 className="animate-spin" /> : <Search />}
      Заполнить по ИНН
    </Button>
  );
}
