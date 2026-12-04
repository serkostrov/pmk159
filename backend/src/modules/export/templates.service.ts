import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import PizZip from 'pizzip';
import { decodeUploadName } from '../../common/files/file-name.js';
import { FilesService } from '../../common/files/files.service.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { TemplateDto, TemplateUploadResult } from '../../contracts/index.js';
import { convertMergeFields, TEMPLATE_TAGS } from '../../core/index.js';

const DEFAULT_FILE = resolve(process.cwd(), 'templates', 'aosr.docx');
export const BUILTIN_TEMPLATE_ID = 'builtin';

type TemplateRow = {
  id: string;
  name: string;
  fileKey: string;
  mapping: unknown;
  isDefault: boolean;
  createdAt: Date;
};

const toDto = (row: TemplateRow): TemplateDto => ({
  id: row.id,
  name: row.name,
  isDefault: row.isDefault,
  fields: Object.entries((row.mapping as Record<string, string>) ?? {}).map(([name, tag]) => ({
    name,
    tag,
  })),
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  async list(): Promise<TemplateDto[]> {
    const rows = await this.prisma.documentTemplate.findMany({ orderBy: { createdAt: 'asc' } });
    const dto = rows.map(toDto);
    const hasDefault = dto.some((template) => template.isDefault);
    return [
      {
        id: BUILTIN_TEMPLATE_ID,
        name: 'АОСР — встроенный шаблон',
        isDefault: !hasDefault,
        fields: [],
        createdAt: new Date(0).toISOString(),
      },
      ...dto,
    ];
  }

  /** Буфер шаблона: выбранный, основной загруженный или встроенный. */
  async buffer(templateId?: string | null): Promise<Buffer> {
    if (templateId && templateId !== BUILTIN_TEMPLATE_ID) {
      const row = await this.prisma.documentTemplate.findUnique({ where: { id: templateId } });
      if (!row) throw new NotFoundException('Шаблон не найден');
      return this.files.read(row.fileKey);
    }
    const fallback = await this.prisma.documentTemplate.findFirst({
      where: { isDefault: true },
      orderBy: { createdAt: 'desc' },
    });
    if (fallback) return this.files.read(fallback.fileKey);
    return readFile(DEFAULT_FILE);
  }

  /**
   * Загрузка нового .docx: поля MERGEFIELD заменяются тегами. Незнакомые поля возвращаем —
   * их можно привязать вручную и загрузить снова.
   */
  async upload(
    file: Express.Multer.File | undefined,
    name: string | undefined,
    mappingRaw: string | undefined,
  ): Promise<TemplateUploadResult> {
    if (!file) throw new BadRequestException('Нет файла шаблона');
    if (!file.originalname.toLowerCase().endsWith('.docx')) {
      throw new BadRequestException('Нужен файл Word (.docx)');
    }
    const mapping = parseMapping(mappingRaw);
    let zip: PizZip;
    try {
      zip = new PizZip(file.buffer);
    } catch {
      throw new BadRequestException('Не удалось прочитать .docx');
    }
    const documentXml = zip.file('word/document.xml')?.asText();
    if (!documentXml) throw new BadRequestException('В файле нет word/document.xml');

    const converted = convertMergeFields(documentXml, mapping);
    zip.file('word/document.xml', converted.xml);
    const buffer = zip.generate({ type: 'nodebuffer' }) as Buffer;
    const fileKey = await this.files.save('templates', buffer);

    const existingDefault = await this.prisma.documentTemplate.findFirst({
      where: { isDefault: true },
      select: { id: true },
    });
    const row = await this.prisma.documentTemplate.create({
      data: {
        name:
          name?.trim() ||
          decodeUploadName(file.originalname)
            .replace(/\.docx$/i, '')
            .slice(0, 200),
        fileKey,
        mapping,
        isDefault: !existingDefault,
      },
    });
    return { ...toDto(row), unknown: converted.unknown };
  }

  async setDefault(id: string): Promise<TemplateDto> {
    const row = await this.prisma.documentTemplate.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Шаблон не найден');
    await this.prisma.$transaction([
      this.prisma.documentTemplate.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      }),
      this.prisma.documentTemplate.update({ where: { id }, data: { isDefault: true } }),
    ]);
    return toDto({ ...row, isDefault: true });
  }

  async remove(id: string): Promise<void> {
    const row = await this.prisma.documentTemplate.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Шаблон не найден');
    await this.prisma.documentTemplate.delete({ where: { id } });
    await this.files.remove(row.fileKey).catch(() => undefined);
  }

  /** Теги, которые понимает шаблон, — для подсказки при ручной привязке. */
  tags() {
    return TEMPLATE_TAGS;
  }
}

function parseMapping(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] =>
          typeof entry[0] === 'string' && typeof entry[1] === 'string',
      ),
    );
  } catch {
    throw new BadRequestException('Привязка полей шаблона повреждена');
  }
}
