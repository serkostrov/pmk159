import ExcelJS from 'exceljs';
import type { JournalDto, RegistryDto } from '../../contracts/index.js';

const FONT = { name: 'Times New Roman', size: 11 } as const;
const THIN = { style: 'thin' as const };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

const fill = (cell: ExcelJS.Cell, value: string | number) => {
  cell.value = value;
};

const style = (
  cell: ExcelJS.Cell,
  options: { bold?: boolean; align?: 'left' | 'center'; wrap?: boolean } = {},
) => {
  cell.font = { ...FONT, bold: options.bold ?? false };
  cell.border = BORDER;
  cell.alignment = {
    vertical: 'middle',
    horizontal: options.align ?? 'left',
    wrapText: options.wrap ?? true,
  };
};

const workbook = () => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ИД-Мастер';
  wb.created = new Date();
  return wb;
};

const write = async (wb: ExcelJS.Workbook): Promise<Buffer> =>
  Buffer.from(await wb.xlsx.writeBuffer());

/** Журнал работ — лист «Лист2» из «Копии автозаполнения»: шапка в две строки, A–D. */
export async function journalWorkbook(data: JournalDto): Promise<Buffer> {
  const wb = workbook();
  const ws = wb.addWorksheet('Лист2');
  ws.columns = [{ width: 5.86 }, { width: 12.43 }, { width: 73 }, { width: 29.43 }];
  ws.views = [{ state: 'frozen', ySplit: 2 }];
  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  const headers = [
    '№№/',
    'Дата выполнения работ',
    'Наименование работ, выполняемых в процессе строительства, реконструкции, капитального ремонта объекта капитального строительства',
    'Должность, фамилия, инициалы, подпись уполномоченного представителя лица, осуществляющего строительство',
  ];
  for (let col = 1; col <= headers.length; col++) {
    ws.mergeCells(1, col, 2, col);
    const cell = ws.getCell(1, col);
    fill(cell, headers[col - 1]);
    style(cell, { bold: true, align: 'center' });
  }
  ws.getRow(1).height = 188;
  ws.getRow(2).height = 8;

  data.rows.forEach((row, index) => {
    const line = index + 3;
    fill(ws.getCell(line, 1), row.number);
    style(ws.getCell(line, 1), { align: 'center' });
    // Как у заказчика: одна дата — настоящая дата Excel, срок акта — текстом
    const dateCell = ws.getCell(line, 2);
    if (row.date && row.dateTo === row.date) {
      dateCell.value = new Date(`${row.date}T00:00:00.000Z`);
      dateCell.numFmt = 'dd.mm.yyyy';
    } else {
      fill(dateCell, row.dateLabel);
    }
    style(dateCell, { align: 'center' });
    fill(ws.getCell(line, 3), row.works);
    style(ws.getCell(line, 3));
    fill(ws.getCell(line, 4), data.representative);
    style(ws.getCell(line, 4));
    ws.getRow(line).height = row.works.length > 250 ? 90 : 45;
  });

  return write(wb);
}

/** Реестр ИД — лист «реестр»: шапка, СРО, затем строки актов. */
export async function registryWorkbook(data: RegistryDto): Promise<Buffer> {
  const wb = workbook();
  const ws = wb.addWorksheet('реестр');
  ws.columns = [{ width: 4.43 }, { width: 68.29 }, { width: 9.14 }, { width: 11 }];
  ws.views = [{ state: 'frozen', ySplit: 6 }];
  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: '6:6',
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  ws.mergeCells('B1:D1');
  fill(ws.getCell('B1'), `Подрядчик: ${data.contractorName || '—'}`);
  style(ws.getCell('B1'), { bold: true, align: 'center' });

  ws.mergeCells('B2:D2');
  fill(ws.getCell('B2'), data.contract || '—');
  style(ws.getCell('B2'), { align: 'center' });

  ws.mergeCells('A3:D3');
  fill(ws.getCell('A3'), 'РЕЕСТР ИСПОЛНИТЕЛЬНО-ТЕХНИЧЕСКОЙ ДОКУМЕНТАЦИИ');
  style(ws.getCell('A3'), { bold: true, align: 'center' });

  ws.mergeCells('A4:D5');
  fill(
    ws.getCell('A4'),
    `по объекту: ${data.objectName || '—'}${data.objectAddress ? `, по адресу: ${data.objectAddress}` : ''}`,
  );
  style(ws.getCell('A4'));

  ws.getRow(3).height = 24;
  ws.getRow(4).height = 15;
  ws.getRow(5).height = 32.25;

  const headers = ['№ п/п', 'Наименование работ', 'Кол. Экз', 'Кол.листов'];
  headers.forEach((text, index) => {
    const cell = ws.getCell(6, index + 1);
    fill(cell, text);
    style(cell, { bold: true, align: 'center' });
  });

  data.rows.forEach((row, index) => {
    const line = index + 7;
    fill(ws.getCell(line, 1), row.number);
    style(ws.getCell(line, 1), { align: 'center' });
    fill(ws.getCell(line, 2), row.name);
    style(ws.getCell(line, 2));
    fill(ws.getCell(line, 3), row.copies);
    style(ws.getCell(line, 3), { align: 'center' });
    fill(ws.getCell(line, 4), row.sheets);
    style(ws.getCell(line, 4), { align: 'center' });
    ws.getRow(line).height = row.name.length > 180 ? 45 : 30;
  });

  return write(wb);
}
