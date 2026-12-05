import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { contains, nullsLast, orderBy, pageArgs, paged, words } from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  type ObjectDetails,
  type ObjectInput,
  type ObjectListItem,
  type ObjectListQuery,
  type ObjectRepresentativesUpdate,
  type ObjectsImport,
  type ObjectsImportResult,
  type Page,
  REPRESENTATIVE_ROLE_LABELS,
  REPRESENTATIVE_ROLES,
  type RepresentativeRole,
} from '../../contracts/index.js';
import { activeDocument, matchOrganization, normalizeOrgName } from '../../core/index.js';
import type {
  ConstructionObject,
  Import,
  ObjectRepresentative,
  Organization,
  Prisma,
  Representative,
  RepresentativeDocument,
} from '../../generated/prisma/client.js';
import { dbDate, isoDate, toRepresentativeDto } from './directory.mappers.js';

type OrgRef = Pick<Organization, 'id' | 'name' | 'inn'>;

type AssignmentRow = ObjectRepresentative & {
  representative: Representative & {
    organization: OrgRef | null;
    documents: RepresentativeDocument[];
  };
};

type ObjectRow = ConstructionObject & {
  customer: OrgRef | null;
  generalContractor: OrgRef | null;
  contractor: OrgRef | null;
  designer: OrgRef | null;
  representatives: AssignmentRow[];
  imports: (Import & { _count: { acts: number } })[];
  _count: { imports: number; acts: number };
};

const orgSelect = { select: { id: true, name: true, inn: true } } as const;

const includeDetails = {
  customer: orgSelect,
  generalContractor: orgSelect,
  contractor: orgSelect,
  designer: orgSelect,
  representatives: {
    orderBy: { sort: 'asc' },
    include: {
      representative: {
        include: {
          organization: orgSelect,
          documents: { orderBy: { validFrom: 'desc' } },
        },
      },
    },
  },
  imports: {
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { acts: true } } },
  },
  _count: { select: { imports: true, acts: true } },
} as const;

const toListItem = (row: ObjectRow): ObjectListItem => ({
  id: row.id,
  name: row.name,
  address: row.address,
  institutionType: row.institutionType as ObjectListItem['institutionType'],
  contractNumber: row.contractNumber,
  contractDate: isoDate(row.contractDate),
  importsCount: row._count.imports,
  actsCount: row._count.acts,
  updatedAt: row.updatedAt.toISOString(),
});

const requiredRoles: RepresentativeRole[] = [
  'customer_control',
  'builder',
  'builder_control',
  'contractor',
];

const warningsOf = (row: ObjectRow): string[] => {
  const warnings: string[] = [];
  if (!row.contractNumber || !row.contractDate) {
    warnings.push('Не заполнен договор: номер и дата нужны для п.2 акта');
  }
  const roles = new Set(row.representatives.map((a) => a.role));
  for (const role of requiredRoles) {
    if (!roles.has(role)) {
      warnings.push(`Не назначен представитель: ${REPRESENTATIVE_ROLE_LABELS[role].toLowerCase()}`);
    }
  }
  const today = new Date().toISOString().slice(0, 10);
  for (const assignment of row.representatives) {
    const person = assignment.representative;
    const active = activeDocument(
      person.documents.map((d) => ({
        ...d,
        issuedAt: isoDate(d.issuedAt),
        validFrom: isoDate(d.validFrom),
        validTo: isoDate(d.validTo),
      })),
      today,
    );
    if (!active) {
      warnings.push(
        `У представителя «${person.fullName}» нет действующего приказа или доверенности`,
      );
    }
  }
  return [...new Set(warnings)];
};

const toDetails = (row: ObjectRow): ObjectDetails => ({
  ...toListItem(row),
  contractType: row.contractType,
  copies: row.copies,
  additionalInfo: row.additionalInfo,
  customer: row.customer,
  generalContractor: row.generalContractor,
  contractor: row.contractor,
  designer: row.designer,
  representatives: row.representatives.map((assignment) => ({
    role: assignment.role as RepresentativeRole,
    sort: assignment.sort,
    representative: toRepresentativeDto(assignment.representative),
  })),
  imports: row.imports.map((item) => ({
    id: item.id,
    fileName: item.fileName,
    kind: item.kind,
    createdAt: item.createdAt.toISOString(),
    actsCount: item._count.acts,
  })),
  warnings: warningsOf(row),
});

const listInclude = { _count: { select: { imports: true, acts: true } } } as const;

const listItemOf = (row: ConstructionObject & { _count: { imports: number; acts: number } }) =>
  toListItem({
    ...row,
    customer: null,
    generalContractor: null,
    contractor: null,
    designer: null,
    representatives: [],
    imports: [],
  });

@Injectable()
export class ObjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ObjectListItem[]> {
    const rows = await this.prisma.constructionObject.findMany({
      orderBy: { updatedAt: 'desc' },
      include: listInclude,
    });
    return rows.map(listItemOf);
  }

  /** Страница объектов: поиск по названию, адресу, номеру договора и участникам. */
  async page(query: ObjectListQuery): Promise<Page<ObjectListItem>> {
    const org = (w: string) => ({ name: contains(w) });
    const where: Prisma.ConstructionObjectWhereInput = {
      institutionType:
        query.institutionType === 'none' ? null : (query.institutionType ?? undefined),
      acts:
        query.acts === 'with' ? { some: {} } : query.acts === 'without' ? { none: {} } : undefined,
      AND: words(query.q).map((w) => ({
        OR: [
          { name: contains(w) },
          { address: contains(w) },
          { contractNumber: contains(w) },
          { customer: org(w) },
          { generalContractor: org(w) },
          { contractor: org(w) },
        ],
      })),
    };
    const sort = query.sort ?? 'updatedAt';
    const dir = query.dir ?? (sort === 'updatedAt' || sort === 'contractDate' ? 'desc' : 'asc');
    const order: Prisma.ConstructionObjectOrderByWithRelationInput =
      sort === 'contractDate' || sort === 'institutionType'
        ? { [sort]: nullsLast(dir) }
        : { [sort]: dir };
    return paged(
      query,
      this.prisma.constructionObject.count({ where }),
      this.prisma.constructionObject.findMany({
        where,
        orderBy: orderBy(order, dir) as Prisma.ConstructionObjectOrderByWithRelationInput[],
        include: listInclude,
        ...pageArgs(query),
      }),
      listItemOf,
    );
  }

  async get(id: string): Promise<ObjectDetails> {
    const row = await this.prisma.constructionObject.findUnique({
      where: { id },
      include: includeDetails,
    });
    if (!row) throw new NotFoundException('Объект не найден');
    return toDetails(row);
  }

  async create(input: ObjectInput): Promise<ObjectDetails> {
    await this.ensureOrganizations(input);
    const row = await this.prisma.constructionObject.create({
      data: {
        name: input.name,
        address: input.address ?? null,
        institutionType: input.institutionType ?? null,
        contractType: input.contractType,
        contractNumber: input.contractNumber ?? null,
        contractDate: dbDate(input.contractDate),
        copies: input.copies,
        additionalInfo: input.additionalInfo,
        customerId: input.customerId ?? null,
        generalContractorId: input.generalContractorId ?? null,
        contractorId: input.contractorId ?? null,
        designerId: input.designerId ?? null,
      },
      include: includeDetails,
    });
    return toDetails(row);
  }

  async update(id: string, input: ObjectInput): Promise<ObjectDetails> {
    await this.ensureExists(id);
    await this.ensureOrganizations(input);
    const row = await this.prisma.constructionObject.update({
      where: { id },
      data: {
        name: input.name,
        address: input.address ?? null,
        institutionType: input.institutionType ?? null,
        contractType: input.contractType,
        contractNumber: input.contractNumber ?? null,
        contractDate: dbDate(input.contractDate),
        copies: input.copies,
        additionalInfo: input.additionalInfo,
        customerId: input.customerId ?? null,
        generalContractorId: input.generalContractorId ?? null,
        contractorId: input.contractorId ?? null,
        designerId: input.designerId ?? null,
      },
      include: includeDetails,
    });
    return toDetails(row);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.prisma.constructionObject.delete({ where: { id } });
  }

  async setRepresentatives(id: string, body: ObjectRepresentativesUpdate): Promise<ObjectDetails> {
    await this.ensureExists(id);
    const ids = [...new Set(body.assignments.map((a) => a.representativeId))];
    if (ids.length) {
      const found = await this.prisma.representative.findMany({
        where: { id: { in: ids } },
        select: { id: true },
      });
      if (found.length !== ids.length) {
        throw new BadRequestException('Представитель не найден');
      }
    }
    await this.prisma.$transaction([
      this.prisma.objectRepresentative.deleteMany({ where: { objectId: id } }),
      ...(body.assignments.length
        ? [
            this.prisma.objectRepresentative.createMany({
              data: body.assignments.map((assignment, index) => ({
                objectId: id,
                role: assignment.role,
                representativeId: assignment.representativeId,
                sort: assignment.sort ?? index,
              })),
            }),
          ]
        : []),
    ]);
    return this.get(id);
  }

  /**
   * Импорт списка объектов. Объект с тем же наименованием обновляется (пустые поля файла
   * не затирают карточку), остальные создаются. Участник, которого нет в справочнике
   * организаций, не роняет строку: поле остаётся пустым, в ответе — предупреждение.
   */
  async import(body: ObjectsImport): Promise<ObjectsImportResult> {
    const result: ObjectsImportResult = {
      created: 0,
      updated: 0,
      skipped: 0,
      errors: [],
      warnings: [],
    };
    const organizations = await this.prisma.organization.findMany({
      select: { id: true, name: true, inn: true, ogrn: true },
    });
    const existing = await this.prisma.constructionObject.findMany({
      select: { id: true, name: true },
    });
    const byName = new Map(existing.map((o) => [normalizeOrgName(o.name), o.id]));
    const roles = [
      ['customer', 'customerId', 'Заказчик'],
      ['generalContractor', 'generalContractorId', 'Генподрядчик'],
      ['contractor', 'contractorId', 'Исполнитель'],
      ['designer', 'designerId', 'Проектировщик'],
    ] as const;

    for (const [index, row] of body.rows.entries()) {
      const line = index + 1;
      try {
        const data: Prisma.ConstructionObjectUncheckedUpdateInput = { name: row.name };
        if (row.address) data.address = row.address;
        if (row.institutionType) data.institutionType = row.institutionType;
        if (row.contractType) data.contractType = row.contractType;
        if (row.contractNumber) data.contractNumber = row.contractNumber;
        if (row.contractDate) data.contractDate = dbDate(row.contractDate);
        if (row.copies) data.copies = row.copies;
        for (const [field, idField, label] of roles) {
          const reference = row[field];
          if (!reference) continue;
          const org = matchOrganization(reference, organizations);
          if (org) data[idField] = org.id;
          else {
            result.warnings.push({
              row: line,
              message: `${label} ${reference} — нет в справочнике организаций`,
            });
          }
        }

        const id = byName.get(normalizeOrgName(row.name));
        if (id) {
          if (!body.updateExisting) {
            result.skipped++;
            continue;
          }
          await this.prisma.constructionObject.update({ where: { id }, data });
          result.updated++;
        } else {
          const created = await this.prisma.constructionObject.create({
            data: data as Prisma.ConstructionObjectUncheckedCreateInput,
            select: { id: true },
          });
          byName.set(normalizeOrgName(row.name), created.id);
          result.created++;
        }
      } catch (error) {
        result.errors.push({
          row: line,
          message: error instanceof Error ? error.message : 'Не удалось сохранить объект',
        });
      }
    }
    return result;
  }

  /** Для подсказки в карточке: какие роли ещё свободны. */
  missingRoles(roles: string[]): RepresentativeRole[] {
    return REPRESENTATIVE_ROLES.filter((role) => !roles.includes(role));
  }

  private async ensureOrganizations(input: ObjectInput) {
    const ids = [
      input.customerId,
      input.generalContractorId,
      input.contractorId,
      input.designerId,
    ].filter((id): id is string => Boolean(id));
    if (!ids.length) return;
    const found = await this.prisma.organization.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true },
    });
    if (found.length !== new Set(ids).size) {
      throw new BadRequestException('Организация из карточки объекта не найдена');
    }
  }

  private async ensureExists(id: string) {
    const row = await this.prisma.constructionObject.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Объект не найден');
  }
}
