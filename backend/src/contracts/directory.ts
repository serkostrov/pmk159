/**
 * Контракты справочника объекта и участников (docs/PLAN.md, этап 4):
 * организации, объекты, представители, приказы и доверенности.
 */
import { z } from 'zod';
import { innError, ogrnError } from '../core/requisites.js';
import { idSchema, optionalText, requiredText } from './common.js';

export const ORGANIZATION_KINDS = [
  'customer',
  'general_contractor',
  'contractor',
  'designer',
  'other',
] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];
export const ORGANIZATION_KIND_LABELS: Record<OrganizationKind, string> = {
  customer: 'Заказчик / застройщик',
  general_contractor: 'Генподрядчик',
  contractor: 'Исполнитель работ',
  designer: 'Проектировщик',
  other: 'Иное',
};

export const REPRESENTATIVE_ROLES = [
  'customer_control',
  'builder',
  'builder_control',
  'designer',
  'contractor',
  'other',
] as const;
export type RepresentativeRole = (typeof REPRESENTATIVE_ROLES)[number];
export const REPRESENTATIVE_ROLE_LABELS: Record<RepresentativeRole, string> = {
  customer_control: 'Застройщик — строительный контроль',
  builder: 'Лицо, осуществляющее строительство',
  builder_control: 'Строительный контроль генподрядчика',
  designer: 'Проектировщик',
  contractor: 'Лицо, выполнившее работы',
  other: 'Иные представители',
};

export const DOCUMENT_KINDS = ['order', 'proxy'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  order: 'Приказ',
  proxy: 'Доверенность',
};

/** Пустая строка → null; обрезаем пробелы. */
const requisites = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v.replace(/\s+/g, '') || null)
    .nullable()
    .optional();

export const organizationInputSchema = z
  .object({
    name: requiredText(500),
    kind: z.enum(ORGANIZATION_KINDS).default('other'),
    inn: requisites(12),
    ogrn: requisites(15),
    address: optionalText(1000),
    sro: optionalText(1000),
    phone: optionalText(100),
  })
  .superRefine((value, ctx) => {
    const inn = value.inn ? innError(value.inn) : null;
    if (inn) ctx.addIssue({ code: 'custom', path: ['inn'], message: inn });
    const ogrn = value.ogrn ? ogrnError(value.ogrn) : null;
    if (ogrn) ctx.addIssue({ code: 'custom', path: ['ogrn'], message: ogrn });
  });
export type OrganizationInput = z.infer<typeof organizationInputSchema>;

export type OrganizationDto = {
  id: string;
  name: string;
  kind: OrganizationKind;
  inn: string | null;
  ogrn: string | null;
  address: string | null;
  sro: string | null;
  phone: string | null;
  objectsCount: number;
  representativesCount: number;
  createdAt: string;
  updatedAt: string;
};

/** Импорт списка организаций из Excel: строки уже размечены на экране. */
export const organizationImportRowSchema = organizationInputSchema;
export type OrganizationImportRow = z.infer<typeof organizationImportRowSchema>;

export const organizationsImportSchema = z.object({
  rows: z.array(organizationImportRowSchema).min(1, 'Нет строк для импорта').max(5_000),
  /** Обновлять запись с тем же ИНН / ОГРН / названием */
  updateExisting: z.boolean().default(true),
});
export type OrganizationsImport = z.infer<typeof organizationsImportSchema>;

export type OrganizationsImportResult = {
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
};

export const INSTITUTION_TYPES = ['ГКУ', 'ГБУ'] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const objectInputSchema = z.object({
  name: requiredText(1000),
  address: optionalText(1000),
  institutionType: z.enum(INSTITUTION_TYPES).nullable().optional(),
  contractType: z.string().trim().max(200).default('Договор субподряда'),
  contractNumber: optionalText(200),
  contractDate: z.iso.date().nullable().optional(),
  copies: z.number().int().min(1).max(100).default(4),
  additionalInfo: z.string().trim().max(1000).default('нет'),
  customerId: idSchema.nullable().optional(),
  generalContractorId: idSchema.nullable().optional(),
  contractorId: idSchema.nullable().optional(),
  designerId: idSchema.nullable().optional(),
});
export type ObjectInput = z.infer<typeof objectInputSchema>;

/**
 * Импорт списка объектов из Excel: строки уже размечены на экране.
 * Участники — текстом из файла (ИНН, ОГРН или название), сервер ищет их в справочнике.
 * Пустое поле при обновлении существующего объекта не затирает то, что в нём уже есть.
 */
export const objectImportRowSchema = z.object({
  name: requiredText(1000),
  address: optionalText(1000),
  institutionType: z.enum(INSTITUTION_TYPES).nullable().optional(),
  contractType: optionalText(200),
  contractNumber: optionalText(200),
  contractDate: z.iso.date().nullable().optional(),
  copies: z.number().int().min(1).max(100).nullable().optional(),
  customer: optionalText(1000),
  generalContractor: optionalText(1000),
  contractor: optionalText(1000),
  designer: optionalText(1000),
});
export type ObjectImportRow = z.infer<typeof objectImportRowSchema>;

export const objectsImportSchema = z.object({
  rows: z.array(objectImportRowSchema).min(1, 'Нет строк для импорта').max(2_000),
  /** Обновлять объект с тем же наименованием */
  updateExisting: z.boolean().default(true),
});
export type ObjectsImport = z.infer<typeof objectsImportSchema>;

export type ObjectsImportResult = {
  created: number;
  updated: number;
  skipped: number;
  errors: { row: number; message: string }[];
  /** Не найден участник в справочнике организаций: поле оставлено пустым */
  warnings: { row: number; message: string }[];
};

export const objectRepresentativesSchema = z
  .object({
    assignments: z
      .array(
        z.object({
          role: z.enum(REPRESENTATIVE_ROLES),
          representativeId: idSchema,
          sort: z.number().int().min(0).max(100).default(0),
        }),
      )
      .max(REPRESENTATIVE_ROLES.length),
  })
  .superRefine((value, ctx) => {
    const roles = value.assignments.map((a) => a.role);
    if (new Set(roles).size !== roles.length) {
      ctx.addIssue({ code: 'custom', path: ['assignments'], message: 'Роль указана дважды' });
    }
  });
export type ObjectRepresentativesUpdate = z.infer<typeof objectRepresentativesSchema>;

export const representativeInputSchema = z.object({
  fullName: requiredText(300),
  position: requiredText(300),
  /** Полный текст для шапки; пусто — соберём из должности, организации и ФИО */
  headerText: optionalText(2000),
  /** Должность и ФИО для подписи; пусто — соберём из должности и ФИО */
  signatureText: optionalText(1000),
  organizationId: idSchema.nullable().optional(),
});
export type RepresentativeInput = z.infer<typeof representativeInputSchema>;

export const representativeDocumentInputSchema = z
  .object({
    kind: z.enum(DOCUMENT_KINDS).default('order'),
    number: requiredText(100),
    issuedAt: z.iso.date().nullable().optional(),
    validFrom: z.iso.date().nullable().optional(),
    validTo: z.iso.date().nullable().optional(),
    note: optionalText(1000),
  })
  .refine((v) => !v.validFrom || !v.validTo || v.validTo >= v.validFrom, {
    path: ['validTo'],
    message: 'Срок «по» раньше срока «с»',
  });
export type RepresentativeDocumentInput = z.infer<typeof representativeDocumentInputSchema>;

export type RepresentativeDocumentDto = {
  id: string;
  representativeId: string;
  kind: DocumentKind;
  number: string;
  issuedAt: string | null;
  validFrom: string | null;
  validTo: string | null;
  note: string | null;
};

export type RepresentativeDto = {
  id: string;
  fullName: string;
  position: string;
  headerText: string;
  signatureText: string;
  organizationId: string | null;
  organization: { id: string; name: string } | null;
  documents: RepresentativeDocumentDto[];
  createdAt: string;
  updatedAt: string;
};

export type ObjectRepresentativeDto = {
  role: RepresentativeRole;
  sort: number;
  representative: RepresentativeDto;
  /** Документ, действующий на дату акта; null — на дату акта документа нет */
  activeDocument?: RepresentativeDocumentDto | null;
  warning?: string | null;
};

export type ObjectOrganizationDto = { id: string; name: string; inn: string | null } | null;

export type ObjectListItem = {
  id: string;
  name: string;
  address: string | null;
  institutionType: InstitutionType | null;
  contractNumber: string | null;
  contractDate: string | null;
  importsCount: number;
  actsCount: number;
  updatedAt: string;
};

export type ObjectDetails = ObjectListItem & {
  contractType: string;
  copies: number;
  additionalInfo: string;
  customer: ObjectOrganizationDto;
  generalContractor: ObjectOrganizationDto;
  contractor: ObjectOrganizationDto;
  designer: ObjectOrganizationDto;
  representatives: ObjectRepresentativeDto[];
  warnings: string[];
  imports: {
    id: string;
    fileName: string;
    kind: string;
    createdAt: string;
    actsCount: number;
  }[];
};

/** Ошибка по документам представителей на дату акта. */
export type RepresentativeCheck = {
  role: RepresentativeRole;
  representative: string;
  message: string;
};

export type ActiveDocumentLookup = {
  document: RepresentativeDocumentDto | null;
  check: RepresentativeCheck | null;
};
