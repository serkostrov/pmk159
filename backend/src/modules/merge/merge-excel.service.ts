import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { MERGE_HEADERS, mergeProjectText, mergeRow } from '../../core/index.js';
import { ActsService } from '../acts/acts.service.js';

const FONT = { name: 'Times New Roman', size: 11 } as const;

/** Ширины колонок A–K как в листе «работы» заказчика. */
const WIDTHS = [9.43, 11.86, 13.57, 16.57, 48.14, 21.86, 34.71, 54.71, 37.85, 13.28, 47.29];

@Injectable()
export class MergeExcelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly acts: ActsService,
  ) {}

  async export(importId: string): Promise<{ buffer: Buffer; fileName: string }> {
    const importRow = await this.prisma.import.findUnique({
      where: { id: importId },
      include: { object: true },
    });
    if (!importRow) throw new NotFoundException('Импорт не найден');
    const acts = await this.acts.list(importId);
    if (!acts.length) throw new BadRequestException('Нет актов для выгрузки');

    const object = importRow.object;
    const project = mergeProjectText(
      object && {
        contractType: object.contractType,
        contractNumber: object.contractNumber,
        contractDate: object.contractDate?.toISOString().slice(0, 10) ?? null,
      },
    );

    const wb = new ExcelJS.Workbook();
    wb.creator = 'ИД-Мастер';
    wb.created = new Date();
    const ws = wb.addWorksheet('работы');
    ws.columns = WIDTHS.map((width) => ({ width }));
    ws.getRow(1).height = 56.25;
    ws.views = [{ state: 'frozen', ySplit: 1 }];

    MERGE_HEADERS.forEach((header, index) => {
      const cell = ws.getCell(1, index + 1);
      cell.value = header;
      cell.font = { ...FONT };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    acts.forEach((act, rowIndex) => {
      mergeRow(act, project).forEach((value, index) => {
        const cell = ws.getCell(rowIndex + 2, index + 1);
        cell.value = value;
        cell.font = { ...FONT };
        cell.alignment = { vertical: 'top', wrapText: true };
      });
    });

    return {
      buffer: Buffer.from(await wb.xlsx.writeBuffer()),
      fileName: 'Excel для слияния.xlsx',
    };
  }
}
