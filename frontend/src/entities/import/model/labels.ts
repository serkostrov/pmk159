import type { ImportKind, ImportRowKind } from '@contracts';

export const IMPORT_KIND_LABELS: Record<ImportKind, string> = {
  ks2: 'КС-2',
  estimate: 'Смета',
  unknown: 'Документ',
};

export const IMPORT_ROW_KIND_LABELS: Record<ImportRowKind, string> = {
  meta: 'Шапка документа',
  header: 'Заголовок таблицы',
  empty: 'Пустая',
  section: 'Раздел',
  subsection: 'Подраздел',
  work: 'Работа',
  correction: 'Поправка',
  material: 'Материал',
  note: 'Примечание',
  total: 'Итоги',
  other: 'Не распознано',
};
