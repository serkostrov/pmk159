/**
 * Подсказки DaData: организации по ИНН, ОГРН или названию и адреса.
 * Сервис необязательный: без токена или при сбое ответы пустые, приложение работает как раньше.
 */
import { z } from 'zod';

export const suggestQuerySchema = z.object({
  q: z.string().trim().min(2, 'Введите хотя бы 2 символа').max(300),
});
export type SuggestQuery = z.infer<typeof suggestQuerySchema>;

/** Подсказки включены: на сервере задан токен. Кнопки и списки без токена не показываем. */
export type SuggestStatus = { enabled: boolean };

/** Организация из ЕГРЮЛ / ЕГРИП. */
export type PartySuggestion = {
  /** Краткое наименование с формой собственности: ООО «Стройсервис» */
  name: string;
  fullName: string | null;
  inn: string | null;
  ogrn: string | null;
  kpp: string | null;
  /** Юридический адрес с индексом */
  address: string | null;
  /** Ликвидирована или в процессе ликвидации */
  inactive: boolean;
};

export type AddressSuggestion = {
  /** Адрес для подстановки в поле, с индексом, если он известен */
  value: string;
};
