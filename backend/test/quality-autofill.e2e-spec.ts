import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { findQualityCandidates, materialsText } from '../src/core/index.js';

const autofill = resolve(process.cwd(), '../../Копия автозаполнение Мичан изм 1.xlsx');

/**
 * Приёмка этапа 6: п.3 из файла заказчика разбирается на материал + документ,
 * собирается обратно тем же кодом, что пишет акт, и сверяется с исходной строкой.
 * Реальный файл читается только из папки уровнем выше; без него тест пропускается.
 */
describe.skipIf(!existsSync(autofill))('Приёмка: п.3 по «Копии автозаполнения»', () => {
  it('разбирает материалы с документами и собирает п.3 без потерь', () => {
    const wb = XLSX.read(readFileSync(autofill), { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets.работы, {
      header: 1,
      defval: '',
    }) as string[][];
    const sample = rows
      .slice(1)
      .map((row) => String(row[7] ?? '').trim())
      .filter((text) => text && text !== 'не применялись')
      .slice(0, 10);

    expect(sample.length).toBeGreaterThan(0);
    for (const p3 of sample) {
      // «Материал (сертификат …, телефоны…), Материал (паспорт …)» — режем по закрывающей скобке
      const entries = p3
        .split(/\),\s*(?=[А-ЯЁA-Z])/u)
        .map((entry, index, all) => (index < all.length - 1 ? `${entry})` : entry))
        .map((entry) => entry.trim());
      for (const entry of entries) {
        const base = entry.split(' (')[0].trim();
        const documents = [
          {
            id: 'sample',
            name: base,
            keywords: [base.split(' ')[0] ?? base],
            actText: entry,
          },
        ];
        expect(findQualityCandidates(base, documents)).toHaveLength(1);
        expect(materialsText([{ name: base, qualityText: entry }])).toBe(entry);
      }
    }
  });
});
