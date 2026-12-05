import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { contains, orderBy, pageArgs, paged, words } from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  OrganizationDto,
  OrganizationInput,
  OrganizationListQuery,
  OrganizationsImport,
  OrganizationsImportResult,
  Page,
} from '../../contracts/index.js';
import type { Organization, Prisma } from '../../generated/prisma/client.js';

type Row = Organization & {
  _count: {
    representatives: number;
    customerObjects: number;
    generalContractorObjects: number;
    contractorObjects: number;
    designerObjects: number;
  };
};

const countSelect = {
  _count: {
    select: {
      representatives: true,
      customerObjects: true,
      generalContractorObjects: true,
      contractorObjects: true,
      designerObjects: true,
    },
  },
} as const;

const objectsCount = (row: Row) =>
  row._count.customerObjects +
  row._count.generalContractorObjects +
  row._count.contractorObjects +
  row._count.designerObjects;

const toDto = (row: Row): OrganizationDto => ({
  id: row.id,
  name: row.name,
  kind: row.kind as OrganizationDto['kind'],
  inn: row.inn,
  ogrn: row.ogrn,
  address: row.address,
  sro: row.sro,
  phone: row.phone,
  objectsCount: objectsCount(row),
  representativesCount: row._count.representatives,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<OrganizationDto[]> {
    const rows = await this.prisma.organization.findMany({
      orderBy: [{ name: 'asc' }],
      include: countSelect,
    });
    return rows.map(toDto);
  }

  /** Страница справочника: поиск по названию, ИНН, ОГРН, адресу и СРО; фильтр по роли. */
  async page(query: OrganizationListQuery): Promise<Page<OrganizationDto>> {
    const where: Prisma.OrganizationWhereInput = {
      kind: query.kind,
      AND: words(query.q).map((w) => ({
        OR: [
          { name: contains(w) },
          { inn: contains(w) },
          { ogrn: contains(w) },
          { address: contains(w) },
          { sro: contains(w) },
        ],
      })),
    };
    const dir = query.dir ?? (query.sort === 'updatedAt' ? 'desc' : 'asc');
    const sort = query.sort ?? 'name';
    const order = sort === 'inn' ? { inn: { sort: dir, nulls: 'last' as const } } : { [sort]: dir };
    return paged(
      query,
      this.prisma.organization.count({ where }),
      this.prisma.organization.findMany({
        where,
        orderBy: orderBy(order as Prisma.OrganizationOrderByWithRelationInput, dir),
        include: countSelect,
        ...pageArgs(query),
      }),
      toDto,
    );
  }

  async create(input: OrganizationInput): Promise<OrganizationDto> {
    await this.ensureUnique(input);
    const row = await this.prisma.organization.create({ data: input, include: countSelect });
    return toDto(row);
  }

  async update(id: string, input: OrganizationInput): Promise<OrganizationDto> {
    await this.ensureExists(id);
    await this.ensureUnique(input, id);
    const row = await this.prisma.organization.update({
      where: { id },
      data: input,
      include: countSelect,
    });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.prisma.organization.delete({ where: { id } });
  }

  /**
   * Импорт списка: строка с тем же ИНН, ОГРН или названием обновляет существующую запись.
   * Пустые поля строки не стирают уже заполненные реквизиты.
   */
  async import(body: OrganizationsImport): Promise<OrganizationsImportResult> {
    const result: OrganizationsImportResult = { created: 0, updated: 0, skipped: 0, errors: [] };

    for (const [index, row] of body.rows.entries()) {
      try {
        const existing = await this.findExisting(row);
        if (existing) {
          if (!body.updateExisting) {
            result.skipped++;
            continue;
          }
          await this.prisma.organization.update({
            where: { id: existing.id },
            data: {
              // Вид не трогаем: в файле его нет (всегда «Иное»), а в справочнике его проставили руками
              name: row.name,
              ...(row.inn ? { inn: row.inn } : {}),
              ...(row.ogrn ? { ogrn: row.ogrn } : {}),
              ...(row.address ? { address: row.address } : {}),
              ...(row.sro ? { sro: row.sro } : {}),
              ...(row.phone ? { phone: row.phone } : {}),
            },
          });
          result.updated++;
        } else {
          await this.prisma.organization.create({ data: row });
          result.created++;
        }
      } catch (error) {
        result.errors.push({
          row: index + 1,
          message: error instanceof Error ? error.message : 'Не удалось сохранить организацию',
        });
      }
    }
    return result;
  }

  private async findExisting(row: OrganizationInput): Promise<{ id: string } | null> {
    const or: Record<string, string>[] = [{ name: row.name }];
    if (row.inn) or.push({ inn: row.inn });
    if (row.ogrn) or.push({ ogrn: row.ogrn });
    return this.prisma.organization.findFirst({ where: { OR: or }, select: { id: true } });
  }

  private async ensureUnique(input: OrganizationInput, excludeId?: string) {
    if (!input.inn && !input.ogrn) return;
    const or: Record<string, string>[] = [];
    if (input.inn) or.push({ inn: input.inn });
    if (input.ogrn) or.push({ ogrn: input.ogrn });
    const found = await this.prisma.organization.findFirst({
      where: { OR: or, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
      select: { name: true, inn: true, ogrn: true },
    });
    if (!found) return;
    if (input.inn && found.inn === input.inn) {
      throw new ConflictException(`ИНН уже есть у организации «${found.name}»`);
    }
    throw new ConflictException(`ОГРН уже есть у организации «${found.name}»`);
  }

  private async ensureExists(id: string) {
    const row = await this.prisma.organization.findUnique({ where: { id }, select: { id: true } });
    if (!row) throw new NotFoundException('Организация не найдена');
  }
}
