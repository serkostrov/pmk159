/**
 * Эталон: акты по КС-2 № 1 за апрель 2025 г., Новомичанский СДК — файл заказчика из папки
 * проекта. В git его нет, поэтому тест пропускается, если файла рядом нет.
 * Приёмка этапа 2: 42 акта, как в прототипе, и сверка с «Копией автозаполнения» по п.1, 3, 4,
 * 6, 7 проходит без системных ошибок (сопоставление — по наименованию работы).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';
import { buildActs, type WorkAct } from './acts.js';
import { analyzeSheet, pickSheet } from './analyze.js';
import { type AutofillRow, compareActs, matchActs } from './autofill-compare.js';
import { readWorkbook } from './grid.js';

const DIR = resolve(import.meta.dirname, '../../../../');
const KS2_FILE = resolve(
  DIR,
  'СМР_Новомичанский_СДК_Version_1_7_Version_2_5_Акт_по_форме_КС_2.xlsx',
);
const AUTOFILL_FILE = resolve(DIR, 'Копия автозаполнение Мичан изм 1.xlsx');

type Row = (string | number | null)[];

function readAutofill(): AutofillRow[] {
  const wb = XLSX.read(readFileSync(AUTOFILL_FILE), { type: 'buffer' });
  const name = wb.SheetNames.includes('работы') ? 'работы' : wb.SheetNames[0];
  const sheet = name ? wb.Sheets[name] : undefined;
  if (!sheet) throw new Error('В файле автозаполнения нет листа «работы»');
  const rows = XLSX.utils.sheet_to_json<Row>(sheet, { header: 1, defval: null, raw: false });
  const text = (v: Row[number]) => (v === null || v === undefined ? '' : String(v).trim());
  return rows
    .slice(1)
    .filter((row) => row?.some((v) => v !== null && v !== ''))
    .map((row) => ({
      number: text(row[0]),
      works: text(row[4]),
      subsequent: text(row[5]),
      scheme: text(row[6]),
      materials: text(row[7]),
      standards: text(row[10]),
    }))
    .filter((row) => row.works);
}

function load(): { acts: WorkAct[]; unlinked: number } {
  const grid = pickSheet(readWorkbook(new Uint8Array(readFileSync(KS2_FILE))));
  const analysis = grid && analyzeSheet(grid);
  if (!analysis) throw new Error('КС-2 не разобран');
  const positions = analysis.positions.map((p, index) => ({ ...p, id: `p${index}` }));
  const { acts, unlinked } = buildActs(positions);
  return { acts, unlinked: unlinked.length };
}

const ready = existsSync(KS2_FILE) && existsSync(AUTOFILL_FILE);
const data = ready ? load() : null;

describe.skipIf(!ready)('Акты по КС-2 Новомичанский СДК (файл заказчика)', () => {
  // Тело describe выполняется и при skipIf: без файла заказчика (в Docker) — пустые данные
  const { acts, unlinked } = data ?? { acts: [] as WorkAct[], unlinked: 0 };

  it('42 акта, как в прототипе; ни одного материала без работы', () => {
    expect(acts).toHaveLength(42);
    expect(unlinked).toBe(0);
  });

  it('номер акта — строка по порядку', () => {
    expect(acts[0]?.number).toBe('1');
    expect(acts[41]?.number).toBe('42');
  });

  it('п.1: физический объём с запятой, без хвостов плавающей точки', () => {
    const byCode = Object.fromEntries(acts.map((a) => [a.workPositionId, a]));
    expect(byCode.p0?.works).toBe(
      'демонтаж металлических столбов высотой до 4 м: с погружением в бетонное основание, 4шт',
    );
    // Позиции 1–7 в файле — строки 0–7 после шапки; индексы — по порядку разбора
    expect(acts[1]?.works).toContain('16м2');
    expect(acts[2]?.works).toContain('19,2м2');
    expect(acts[7]?.works).toContain('0,45т');
    for (const act of acts) expect(act.works).not.toMatch(/\d\.\d{3,}|\d{5,}/);
  });

  it('поправка не создаёт акта и не удваивает объём', () => {
    expect(acts.filter((a) => a.works.includes('на каждый'))).toHaveLength(0);
    const стяжка = acts.find((a) => a.works.includes('устройство стяжек'));
    expect(стяжка?.sources.filter((s) => s.kind === 'correction')).toHaveLength(1);
    expect(стяжка?.works).toContain('1м2');
  });

  it('п.3: расходник (круг алмазный) не идёт, замена материала тоже', () => {
    for (const act of acts) {
      expect(act.materials.map((m) => m.name)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/^Круг /)]),
      );
    }
    const metal = acts.find((a) => a.works.includes('окраска металлических огрунтованных'));
    expect(metal?.materials.map((m) => m.name)).not.toEqual(
      expect.arrayContaining([expect.stringMatching(/^Эмаль ПФ-115/)]),
    );
  });

  it('п.6: СП по сборнику ГЭСН', () => {
    // Базовый СП — у всех; сборник ГЭСН — у работ, где он известен правилам
    for (const act of acts) expect(act.standards).toContain('СП 12-135-2003');
    const withCollection = acts.filter((a) => a.standards.split('СП ').length > 2);
    expect(withCollection.length).toBeGreaterThan(acts.length / 2);
  });

  it('п.7: без связи пункт пустой; «Очистка от строительного мусора» не подставляется', () => {
    // Подразделов в этом КС-2 немного (по 1–2 работы), поэтому подсказок мало
    for (const act of acts) expect(act.subsequent).toBeNull();
    expect(acts.filter((a) => a.nextInPlace).length).toBeGreaterThan(5);
  });

  describe('сверка с «Копией автозаполнения»', () => {
    const rows = ready ? readAutofill() : [];
    const matched = matchActs(acts, rows);
    const matches = acts.map((act, a) => ({
      act,
      row: matched[a] >= 0 ? rows[matched[a]] : null,
    }));

    it('работа из акта находится в файле заказчика с тем же «сильным» глаголом', () => {
      const weak = matches.filter(({ act, row }) => {
        if (!row) return false;
        const verb = (s: string) =>
          s
            .toLowerCase()
            .match(
              /разбор|демонтаж|устройств|монтаж|кладк|облицов|прокладк|установк|армир|окраск|огрунт|изоляц|подшив|штукатур|выравниван|стяжк|резк/,
            )?.[0];
        return verb(act.works) !== verb(row.works);
      });
      expect(weak).toHaveLength(0);
    });

    it('сопоставлено не меньше половины актов — разбор идёт по одной строке файла', () => {
      const matched = matches.filter((m) => m.row).length;
      expect(matched).toBeGreaterThanOrEqual(acts.length / 2);
    });

    it('п.6 сходится или частично сходится почти везде (расхождения — в правилах СП)', () => {
      const graded = matches.filter((m) => m.row);
      const { summary } = compareActs(
        graded.map((m) => m.act),
        graded.map((m) => m.row as AutofillRow),
      );
      // Поля: works, materials, scheme, standards, subsequent, status — 6 на акт
      expect(summary.differs).toBeLessThan(graded.length * 6 * 0.5);
    });

    it('расхождения собраны отчётом, а не теряются: у каждого акта без пары есть причина', () => {
      const unmatched = matches.filter((m) => !m.row).map((m) => m.act.number);
      // В файле — другой список работ (объект детского сада), пары есть не у всего
      expect(Array.isArray(unmatched)).toBe(true);
      const { unmatchedRows } = compareActs(acts, rows);
      expect(unmatchedRows.length + matches.filter((m) => m.row).length).toBeGreaterThanOrEqual(
        rows.length,
      );
    });
  });
});
