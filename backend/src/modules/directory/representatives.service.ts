import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  RepresentativeDocumentDto,
  RepresentativeDocumentInput,
  RepresentativeDto,
  RepresentativeInput,
} from '../../contracts/index.js';
import { dbDate, toDocumentDto, toRepresentativeDto } from './directory.mappers.js';

const include = {
  organization: { select: { id: true, name: true } },
  documents: { orderBy: { validFrom: 'desc' } },
} as const;

@Injectable()
export class RepresentativesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<RepresentativeDto[]> {
    const rows = await this.prisma.representative.findMany({
      orderBy: { fullName: 'asc' },
      include,
    });
    return rows.map(toRepresentativeDto);
  }

  async get(id: string): Promise<RepresentativeDto> {
    const row = await this.prisma.representative.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('Представитель не найден');
    return toRepresentativeDto(row);
  }

  async create(input: RepresentativeInput): Promise<RepresentativeDto> {
    const organization = await this.organizationOf(input.organizationId);
    const row = await this.prisma.representative.create({
      data: {
        fullName: input.fullName,
        position: input.position,
        headerText: input.headerText ?? defaultHeader(input, organization?.name),
        signatureText: input.signatureText ?? `${input.position} ${input.fullName}`,
        organizationId: input.organizationId ?? null,
      },
      include,
    });
    return toRepresentativeDto(row);
  }

  async update(id: string, input: RepresentativeInput): Promise<RepresentativeDto> {
    await this.ensureExists(id);
    const organization = await this.organizationOf(input.organizationId);
    const row = await this.prisma.representative.update({
      where: { id },
      data: {
        fullName: input.fullName,
        position: input.position,
        headerText: input.headerText ?? defaultHeader(input, organization?.name),
        signatureText: input.signatureText ?? `${input.position} ${input.fullName}`,
        organizationId: input.organizationId ?? null,
      },
      include,
    });
    return toRepresentativeDto(row);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    // Каскад молча снял бы представителя с объектов, и шапка актов осталась бы без него
    const assigned = await this.prisma.objectRepresentative.findMany({
      where: { representativeId: id },
      select: { object: { select: { name: true } } },
    });
    if (assigned.length) {
      const names = [...new Set(assigned.map((a) => `«${a.object.name}»`))].join(', ');
      throw new ConflictException(
        `Представитель назначен на объекты: ${names}. Сначала замените его там`,
      );
    }
    await this.prisma.representative.delete({ where: { id } });
  }

  async addDocument(
    id: string,
    input: RepresentativeDocumentInput,
  ): Promise<RepresentativeDocumentDto> {
    await this.ensureExists(id);
    const row = await this.prisma.representativeDocument.create({
      data: { ...documentData(input), representativeId: id },
    });
    return toDocumentDto(row);
  }

  async updateDocument(
    id: string,
    documentId: string,
    input: RepresentativeDocumentInput,
  ): Promise<RepresentativeDocumentDto> {
    await this.ensureDocument(id, documentId);
    const row = await this.prisma.representativeDocument.update({
      where: { id: documentId },
      data: documentData(input),
    });
    return toDocumentDto(row);
  }

  async removeDocument(id: string, documentId: string): Promise<void> {
    await this.ensureDocument(id, documentId);
    await this.prisma.representativeDocument.delete({ where: { id: documentId } });
  }

  private async ensureExists(id: string) {
    const row = await this.prisma.representative.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Представитель не найден');
  }

  private async ensureDocument(id: string, documentId: string) {
    const row = await this.prisma.representativeDocument.findFirst({
      where: { id: documentId, representativeId: id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Приказ или доверенность не найдены');
  }

  private async organizationOf(id: string | null | undefined) {
    if (!id) return null;
    const row = await this.prisma.organization.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!row) throw new BadRequestException('Организация представителя не найдена');
    return row;
  }
}

const defaultHeader = (input: RepresentativeInput, organization?: string) =>
  [input.position, organization, input.fullName].filter(Boolean).join(' ');

const documentData = (input: RepresentativeDocumentInput) => ({
  kind: input.kind,
  number: input.number,
  issuedAt: dbDate(input.issuedAt),
  validFrom: dbDate(input.validFrom),
  validTo: dbDate(input.validTo),
  note: input.note ?? null,
});
