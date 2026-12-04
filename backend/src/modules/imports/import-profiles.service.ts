import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  type ColumnMappingDto,
  type HeaderInfoDto,
  type ImportProfileDto,
  type ImportProfileSave,
  type RowRuleDto,
} from '../../contracts/index.js';
import type { ImportProfile } from '../../generated/prisma/client.js';

const toDto = (row: ImportProfile): ImportProfileDto => ({
  id: row.id,
  name: row.name,
  sheetName: row.sheetName,
  fingerprint: row.fingerprint,
  header: row.header as HeaderInfoDto,
  headerAnchor: row.headerAnchor,
  mapping: row.mapping as ColumnMappingDto,
  rowRules: row.rowRules as RowRuleDto[],
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

@Injectable()
export class ImportProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<ImportProfileDto[]> {
    const rows = await this.prisma.importProfile.findMany({ orderBy: { updatedAt: 'desc' } });
    return rows.map(toDto);
  }

  /** Повторное сохранение того же формата обновляет профиль, а не плодит дубли. */
  async save(input: ImportProfileSave): Promise<ImportProfileDto> {
    const row = await this.prisma.importProfile.upsert({
      where: {
        fingerprint_sheetName: { fingerprint: input.fingerprint, sheetName: input.sheetName },
      },
      update: {
        name: input.name,
        header: input.header,
        headerAnchor: input.headerAnchor,
        mapping: input.mapping,
        rowRules: input.rowRules,
      },
      create: {
        name: input.name,
        sheetName: input.sheetName,
        fingerprint: input.fingerprint,
        header: input.header,
        headerAnchor: input.headerAnchor,
        mapping: input.mapping,
        rowRules: input.rowRules,
      },
    });
    return toDto(row);
  }

  async rename(id: string, name: string): Promise<ImportProfileDto> {
    const row = await this.prisma.importProfile.update({ where: { id }, data: { name } });
    return toDto(row);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.importProfile.delete({ where: { id } });
  }
}
