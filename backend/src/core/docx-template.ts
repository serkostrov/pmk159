/**
 * Конвертер полей слияния Word в теги docxtemplater (docs/PLAN.md, этап 5).
 * Шаблон заказчика остаётся его шаблоном: поля MERGEFIELD заменяются тегами,
 * форматирование run'а сохраняется. Работает и с простыми `fldSimple`, и с
 * последовательностями `fldChar`, которые Word разбивает на несколько run'ов.
 */

/** Имена полей слияния шаблона АОСР → теги. Сравнение без регистра и «ё». */
export const MERGE_FIELD_TAGS: Record<string, string> = {
  m__аоср: 'actNumber',
  номер_аоср: 'actNumber',
  номер_акта: 'actNumber',
  дата_аоср: 'actDate',
  дата_акта: 'actDate',
  наименование_работ_: 'works',
  наименование_работ: 'works',
  работы_выполнены_по_проектной_документац: 'projectDocumentation',
  работы_выполнены_по_проектной_документации: 'projectDocumentation',
  наименование_примененных_материалов_1_ст: 'materials',
  наименование_примененных_материалов: 'materials',
  исполнительные_схемы: 'scheme',
  начало_работ: 'startDate',
  окончание_работ: 'endDate',
  снип: 'standards',
  последующая_работа: 'subsequent',
  объект: 'objectName',
  адрес_объекта: 'objectAddress',
  объект_и_адрес: 'objectLine',
  застройщик: 'customerOrganization',
  генподрядчик: 'builderOrganization',
  исполнитель: 'contractorOrganization',
  представитель_застройщика: 'customerRepresentative',
  представитель_генподрядчика: 'builderRepresentative',
  представитель_стройконтроля: 'builderControlRepresentative',
  представитель_проектировщика: 'designerRepresentative',
  представитель_исполнителя: 'contractorRepresentative',
  иные_представители: 'otherRepresentative',
  дополнительные_сведения: 'additionalInfo',
  экземпляров: 'copies',
  приложения: 'appendices',
  подпись_застройщика: 'customerSignature',
  подпись_генподрядчика: 'builderSignature',
  подпись_стройконтроля: 'builderControlSignature',
  подпись_исполнителя: 'contractorSignature',
  подпись_иных: 'otherSignature',
};

export const TEMPLATE_TAGS = [
  'objectLine',
  'objectName',
  'objectAddress',
  'customerOrganization',
  'builderOrganization',
  'contractorOrganization',
  'customerRepresentative',
  'builderRepresentative',
  'builderControlRepresentative',
  'designerRepresentative',
  'contractorRepresentative',
  'otherRepresentative',
  'actNumber',
  'actDate',
  'works',
  'projectDocumentation',
  'materials',
  'scheme',
  'startDate',
  'endDate',
  'standards',
  'subsequent',
  'additionalInfo',
  'copies',
  'appendices',
  'customerSignature',
  'builderSignature',
  'builderControlSignature',
  'contractorSignature',
  'otherSignature',
] as const;

export type TemplateTag = (typeof TEMPLATE_TAGS)[number];

export const TAG_LABELS: Record<TemplateTag, string> = {
  objectLine: 'Объект и адрес',
  objectName: 'Объект',
  objectAddress: 'Адрес объекта',
  customerOrganization: 'Застройщик',
  builderOrganization: 'Лицо, осуществляющее строительство',
  contractorOrganization: 'Лицо, выполнившее работы',
  customerRepresentative: 'Представитель застройщика',
  builderRepresentative: 'Представитель генподрядчика',
  builderControlRepresentative: 'Стройконтроль генподрядчика',
  designerRepresentative: 'Представитель проектировщика',
  contractorRepresentative: 'Представитель исполнителя',
  otherRepresentative: 'Иные представители',
  actNumber: 'Номер акта',
  actDate: 'Дата акта',
  works: 'п.1 — работы',
  projectDocumentation: 'п.2 — проектная документация',
  materials: 'п.3 — материалы',
  scheme: 'п.4 — схема',
  startDate: 'Начало работ',
  endDate: 'Окончание работ',
  standards: 'п.6 — СП и СНиП',
  subsequent: 'п.7 — последующая работа',
  additionalInfo: 'Дополнительные сведения',
  copies: 'Экземпляров',
  appendices: 'Приложения',
  customerSignature: 'Подпись застройщика',
  builderSignature: 'Подпись генподрядчика',
  builderControlSignature: 'Подпись стройконтроля',
  contractorSignature: 'Подпись исполнителя',
  otherSignature: 'Подпись иных лиц',
};

const norm = (value: string) => value.trim().toLowerCase().replace(/ё/g, 'е');

export type ConvertedTemplate = {
  xml: string;
  /** Найденные поля: имя из MERGEFIELD → тег */
  fields: { name: string; tag: string }[];
  /** Поля, которых нет в словаре; для них нужна ручная привязка */
  unknown: string[];
};

const decodeXml = (value: string) =>
  value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const fieldNameOf = (instruction: string): string | null => {
  const text = decodeXml(instruction);
  const match = text.match(/MERGEFIELD\s+["«“]?([^"»”\s\\]+)/i);
  return match ? match[1] : null;
};

const tagOf = (name: string, custom: Record<string, string>) => {
  const key = norm(name);
  const customTag = custom[key] ?? custom[name];
  if (customTag && (TEMPLATE_TAGS as readonly string[]).includes(customTag)) return customTag;
  return MERGE_FIELD_TAGS[key] ?? null;
};

/**
 * Заменяет поля слияния на теги. `custom` — ручная привязка для незнакомых полей:
 * `{ "поле_заказчика": "works" }`.
 */
export function convertMergeFields(
  xml: string,
  custom: Record<string, string> = {},
): ConvertedTemplate {
  const fields: { name: string; tag: string }[] = [];
  const unknown: string[] = [];
  let result = xml;

  const remember = (name: string) => {
    const tag = tagOf(name, custom);
    if (!tag) {
      unknown.push(name);
      return null;
    }
    if (!fields.some((field) => field.name === name)) fields.push({ name, tag });
    return tag;
  };

  // Простое поле: <w:fldSimple w:instr="MERGEFIELD &quot;Имя&quot;">…</w:fldSimple>
  result = result.replace(
    /<w:fldSimple\b[^>]*w:instr="([^"]*)"[^>]*>[\s\S]*?<\/w:fldSimple>/g,
    (whole, instruction: string) => {
      const name = fieldNameOf(instruction);
      if (!name) return whole;
      const tag = remember(name);
      if (!tag) return '';
      const runProps = whole.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? '';
      return `<w:r>${runProps}<w:t xml:space="preserve">{${tag}}</w:t></w:r>`;
    },
  );

  // Сложное поле: fldChar begin → instrText (может быть разбит на куски) → separate → … → end
  let searchFrom = 0;
  for (;;) {
    const begin = result.indexOf('fldCharType="begin"', searchFrom);
    if (begin === -1) break;
    const runStart = result.lastIndexOf('<w:r', begin);
    const beginTagEnd = result.indexOf('/>', begin);
    const endMarker = result.indexOf('fldCharType="end"', beginTagEnd);
    if (runStart < 0 || endMarker === -1) break;
    const endTagEnd = result.indexOf('/>', endMarker);
    const runEnd = result.indexOf('</w:r>', endTagEnd);
    if (endTagEnd === -1 || runEnd === -1) break;

    const segmentEnd = runEnd + '</w:r>'.length;
    const segment = result.slice(runStart, segmentEnd);
    const instructions = [...segment.matchAll(/<w:instrText[^>]*>([\s\S]*?)<\/w:instrText>/g)]
      .map((match) => match[1])
      .join('');
    const name = fieldNameOf(instructions);
    if (!name) {
      searchFrom = segmentEnd;
      continue;
    }
    const tag = remember(name);
    if (!tag) {
      result = result.slice(0, runStart) + result.slice(segmentEnd);
      searchFrom = runStart;
      continue;
    }
    const runProps = segment.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] ?? '';
    const replacement = `<w:r>${runProps}<w:t xml:space="preserve">{${tag}}</w:t></w:r>`;
    result = result.slice(0, runStart) + replacement + result.slice(segmentEnd);
    searchFrom = runStart + replacement.length;
  }

  // Старый .doc после конвертации хранит MERGEFIELD прямо текстом, без полей Word
  result = result.replace(
    /(<w:t[^>]*>)([\s\S]*?)(<\/w:t>)/g,
    (whole, open: string, text: string, close: string) => {
      const replaced = text.replace(
        /MERGEFIELD\s+["«“]?([^"»”\s\\]+)["»”]?/gi,
        (_match, name: string) => {
          const tag = remember(name);
          return tag ? `{${tag}}` : '';
        },
      );
      return replaced === text ? whole : `${open}${replaced}${close}`;
    },
  );

  // Незнакомые поля без тега просто оставляем пустыми, чтобы Word не показывал код поля
  result = result.replace(
    /<w:instrText[^>]*>([\s\S]*?)<\/w:instrText>/g,
    (whole, instruction: string) => (fieldNameOf(instruction) ? '' : whole),
  );

  return { xml: result, fields, unknown: [...new Set(unknown)] };
}

/** Текст docx без разметки — для проверок и подсказок. */
export function docxText(xml: string): string {
  return [...xml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
    .map((match) => decodeXml(match[1]))
    .join('');
}

export { escapeXml };
