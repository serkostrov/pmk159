import { describe, expect, it } from 'vitest';
import { suggestObject, wordStems } from './object-match.js';

const objects = [
  { id: 'crb', name: 'Капитальный ремонт здания хирургического отделения ГАУЗ «Сабинская ЦРБ»' },
  { id: 'sdk', name: 'Капитальный ремонт Новомичанского СДК' },
  { id: 'fap', name: 'Благоустройство территории ФАП (тест)' },
];

const KS2_OBJECT =
  'Капитальный ремонт здания Новомичанского сельского дома культуры, расположенного по адресу: Сабинский муниципальный район, с. Новый Мичан';
const KS2_FILE = 'СМР_Новомичанский_СДК_Version_1_7_Version_2_5_Акт_по_форме_КС_2.xlsx';

describe('suggestObject', () => {
  it('КС-2 Новомичанского СДК → объект СДК, хотя «Сабинский» тоже совпадает', () => {
    expect(suggestObject([KS2_OBJECT, KS2_FILE], objects)?.id).toBe('sdk');
  });

  it('общие слова не считаются: «капитальный ремонт здания» ничего не подсказывает', () => {
    expect(suggestObject(['Капитальный ремонт здания'], objects)).toBeNull();
  });

  it('ничья — без подсказки', () => {
    expect(suggestObject(['Сабинский район, Новомичанское'], objects)).toBeNull();
  });

  it('основы слов и аббревиатуры', () => {
    expect([...wordStems('Новомичанского СДК, ремонт')]).toEqual(['новоми', 'сдк']);
  });
});
