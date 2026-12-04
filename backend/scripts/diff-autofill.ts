/**
 * Отчёт-дифф «наши акты против «Копии автозаполнения» заказчика» (docs/PLAN.md, этап 2).
 * Файлы заказчика лежат в папке проекта уровнем выше и в git не попадают.
 * Запуск: pnpm --filter backend diff:acts   (из backend/ или корня: pnpm diff:acts)
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as XLSX from 'xlsx';
import {
  type AutofillRow,
  analyzeSheet,
  buildActs,
  compareActs,
  pickSheet,
  readWorkbook,
} from '../src/core/index.js';

/** Вывод отчёта — прямо в консоль: это CLI-скрипт, а не сервер. */
const out = (line = '') => process.stdout.write(`${line}\n`);

const ROOT = resolve(import.meta.dirname, '../../..');
const KS2 = resolve(ROOT, 'СМР_Новомичанский_СДК_Version_1_7_Version_2_5_Акт_по_форме_КС_2.xlsx');
const AUTOFILL = resolve(ROOT, 'Копия автозаполнение Мичан изм 1.xlsx');

type Row = (string | number | null)[];

function readAutofill(): AutofillRow[] {
  const wb = XLSX.read(readFileSync(AUTOFILL), { type: 'buffer' });
  const sheet = wb.Sheets.работы ?? wb.Sheets[wb.SheetNames[0]];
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

function main() {
  for (const file of [KS2, AUTOFILL]) {
    if (!existsSync(file)) {
      out(`Нет файла заказчика: ${file}`);
      process.exit(1);
    }
  }
  const grid = pickSheet(readWorkbook(new Uint8Array(readFileSync(KS2))));
  const analysis = grid ? analyzeSheet(grid) : null;
  if (!analysis) {
    out('КС-2 не разобран');
    process.exit(1);
  }
  const positions = analysis.positions.map((p, index) => ({ ...p, id: `p${index}` }));
  const { acts, unlinked } = buildActs(positions);
  const rows = readAutofill();
  const { diffs, unmatchedRows, summary } = compareActs(acts, rows);

  out(`Наших актов: ${acts.length}, строк в файле заказчика: ${rows.length}`);
  out(`Материалов без работы: ${unlinked.length}`);
  out(
    `Поля: совпало ${summary.same}, частично ${summary.partial}, расходится ${summary.differs}, не с чем сравнить ${summary.manual}\n`,
  );
  for (const diff of diffs) {
    const mark = diff.row ? `файл №${diff.row.number}` : 'нет в файле';
    out(`#${diff.act.number} (${mark}): ${diff.act.works.slice(0, 70)}`);
    for (const f of diff.fields) {
      if (f.verdict === 'same') continue;
      out(`   ${f.field}: ${f.verdict}`);
      out(`     наш : ${f.ours.slice(0, 160)}`);
      out(`     файл: ${f.theirs.slice(0, 160)}`);
    }
  }
  if (unmatchedRows.length) {
    out(`\nСтроки файла без нашего акта: ${unmatchedRows.length}`);
    for (const row of unmatchedRows.slice(0, 10)) out(`   №${row.number}: ${row.works}`);
  }
}

main();
