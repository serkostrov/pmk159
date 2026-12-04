/**
 * Excel для слияния Word (docs/PLAN.md, этап 8).
 * Лист «работы» повторяет файл заказчика: заголовки — имена MERGEFIELD, даты — текстом.
 */
import { materialsText } from './act-text.js';
import { formatDateRu } from './dates.js';
import { actDate, upperFirst } from './journal.js';

/**
 * В файле заказчика H1 — «…1 стр» и хвост из 1470 единиц (всего 1511 символов);
 * Word берёт первые 40 символов: поле «Наименование_примененных_материалов_1_ст».
 * Колонка материалов одна: п.3 лежит в ней целиком, у заказчика до ~900 символов.
 * Резать по 255 нельзя — в шаблоне нет второго поля, хвост п.3 пропал бы.
 */
const MATERIAL_HEADER_TAIL = '1'.repeat(1470);
export const MERGE_MATERIAL_HEADER = `Наименование примененных материалов 1 стр${MATERIAL_HEADER_TAIL}`;

export const MERGE_HEADERS = [
  '№ АОСР',
  'Дата АОСР',
  'Начало работ',
  'Окончание работ',
  'Наименование работ ',
  'Последующая работа',
  'Исполнительные схемы',
  MERGE_MATERIAL_HEADER,
  'Работы выполнены по проектной документации',
  'ГИП, н. контроль, разработал',
  'СНиП',
] as const;

const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

/** `2025-03-31` → «31 марта 2025г», как в колонке «проектная документация» у заказчика. */
export function formatDateWords(iso: string | null | undefined): string {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}г`;
}

/** «Договор субподряда №13 от 31 марта 2025г» — формат колонки I у заказчика. */
export function mergeProjectText(
  object: {
    contractType: string;
    contractNumber: string | null;
    contractDate: string | null;
  } | null,
): string {
  if (!object) return '';
  return [
    object.contractType,
    object.contractNumber ? `№${object.contractNumber}` : '',
    object.contractDate ? `от ${formatDateWords(object.contractDate)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export type MergeAct = {
  number: string;
  works: string;
  startDate: string | null;
  endDate: string | null;
  subsequent: string | null;
  scheme: string | null;
  standards: string;
  materials: { name: string; qualityText?: string }[];
};

const dateText = (iso: string | null) => (iso ? `${formatDateRu(iso)}г` : '');

/** Строка листа «работы»: дата акта — только actDate (окончание, иначе начало). */
export function mergeRow(act: MergeAct, projectDocumentation: string): string[] {
  return [
    act.number,
    dateText(actDate(act)),
    dateText(act.startDate),
    dateText(act.endDate),
    // п.1 хранится со строчной; у заказчика в слиянии работы с заглавной
    upperFirst(act.works.trim()),
    upperFirst((act.subsequent ?? '').trim()),
    act.scheme ?? '',
    materialsText(act.materials) || 'не применялись',
    projectDocumentation,
    // TODO(заказчик): откуда брать «ГИП, н. контроль, разработал» — в карточке объекта такого поля нет
    '',
    act.standards,
  ];
}
