import { describe, expect, it } from 'vitest';
import {
  findQualityCandidates,
  materialQualityText,
  qualityDocumentLabel,
  qualityTokens,
} from './quality.js';

const documents = [
  { id: '1', name: 'Эмаль белая', keywords: ['эмаль'] },
  { id: '2', name: 'Эмаль ПФ-115', keywords: ['эмаль', 'пф-115'] },
  { id: '3', name: 'Грунтовка ГФ-0119', keywords: ['грунтовка'] },
];

describe('Документы качества: нормализация и подбор', () => {
  it('нормализует регистр, ё/е и словоформы', () => {
    expect(qualityTokens('Эмали ПФ-115')).toEqual(qualityTokens('эмаль пф 115'));
    expect(qualityTokens('Плёнка')).toEqual(qualityTokens('пленки'));
  });

  it('возвращает несколько кандидатов, а не первый', () => {
    const found = findQualityCandidates('Эмаль ПФ-115 белая', documents);
    expect(found).toHaveLength(2);
    expect(found[0].document.id).toBe('2');
    expect(found[1].document.id).toBe('1');
  });

  it('точный документ с двумя ключевыми словами находит нужный материал', () => {
    const found = findQualityCandidates('Эмаль ПФ 115', documents);
    expect(found.map((item) => item.document.id)).toEqual(['2', '1']);
    expect(found[0].score).toBeGreaterThan(found[1].score);
  });

  it('не подставляет документ другого материала', () => {
    expect(findQualityCandidates('Песок строительный', documents)).toEqual([]);
  });

  it('берёт сохранённый текст документа для п.3', () => {
    expect(
      materialQualityText({ name: 'Эмаль', qualityText: 'Эмаль ПФ-115 (сертификат № 1)' }),
    ).toBe('Эмаль ПФ-115 (сертификат № 1)');
    expect(materialQualityText({ name: 'Эмаль' })).toBe('Эмаль');
  });
});

describe('реквизиты документа качества', () => {
  it('вид — строчными, номер — как в документе', () => {
    expect(
      qualityDocumentLabel({
        kind: 'certificate',
        number: 'РОСС RU.АГ75.Н01234',
        date: '2025-02-01',
      }),
    ).toBe('сертификат соответствия № РОСС RU.АГ75.Н01234 от 01.02.2025');
  });
});
