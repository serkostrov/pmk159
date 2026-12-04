import { describe, expect, it } from 'vitest';
import { applyReferenceName, findReferenceCandidates, normalizeWorkCode } from './reference.js';

const base = [
  { id: '1', code: 'ГЭСН11-01-011-01', name: 'Устройство стяжки', unit: '100 м2' },
  { id: '2', code: 'ГЭСН15-01-019-05', name: 'Штукатурка стен', unit: '100 м2' },
  { id: '3', code: '', name: 'Устройство стяжки пола', unit: '100 м2' },
];

describe('Трансмет: сопоставление работ', () => {
  it('нормализует код без сборника', () => {
    expect(normalizeWorkCode('ГЭСН11-01-011-01')).toBe('110101101');
    expect(normalizeWorkCode('11 01 011 01')).toBe('110101101');
  });

  it('находит работу по коду и названию', () => {
    const found = findReferenceCandidates(
      { code: '11-01-011-01', name: 'Устройство стяжки', unit: '100 м2' },
      base,
    );
    expect(found[0].work.id).toBe('1');
    expect(found[0].reason).toContain('code');
    expect(found.map((item) => item.work.id)).toContain('3');
  });

  it('находит по словоформам без кода', () => {
    const found = findReferenceCandidates(
      { code: '', name: 'Штукатурные работы стен', unit: '100 м2' },
      base,
    );
    expect(found[0].work.id).toBe('2');
    expect(found[0].reason).toBe('name');
  });

  it('не подставляет далёкую работу', () => {
    expect(findReferenceCandidates({ code: '', name: 'Монтаж кабеля', unit: 'м' }, base)).toEqual(
      [],
    );
  });

  it('сохраняет объём при подстановке эталонного названия', () => {
    expect(applyReferenceName('устройство стяжки, 10м2', 'Устройство стяжки')).toBe(
      'устройство стяжки, 10м2',
    );
    expect(applyReferenceName('штукатурка стен, 20 м2', 'Штукатурка стен')).toBe(
      'штукатурка стен, 20 м2',
    );
    // Тонны и дробный объём с запятой не теряются
    expect(applyReferenceName('монтаж лестницы, 0,1868т', 'Монтаж металлической лестницы')).toBe(
      'монтаж металлической лестницы, 0,1868т',
    );
    expect(applyReferenceName('работы', 'Устройство стяжки')).toBe('устройство стяжки');
    expect(applyReferenceName('работы, 3шт', 'ПВХ-трубы')).toBe('ПВХ-трубы, 3шт');
  });

  it('сохраняет место работы из п.1', () => {
    expect(
      applyReferenceName(
        'устройство стяжки кухни первого этажа, 16м2',
        'Устройство стяжки пола',
        'Устройство стяжки',
      ),
    ).toBe('устройство стяжки пола кухни первого этажа, 16м2');
  });

  it('не путает коды разных сборников по общему хвосту', () => {
    const found = findReferenceCandidates(
      { code: 'ГЭСН15-01-011-01', name: 'Окраска', unit: '100 м2' },
      [{ id: 'x', code: '01-011-01', name: 'Устройство стяжки', unit: '100 м2' }],
    );
    expect(found).toEqual([]);
    const prefixed = findReferenceCandidates(
      { code: 'ГЭСН11-01-011-01', name: 'Окраска', unit: '100 м2' },
      [{ id: 'y', code: 'ТМ-11-01-011-01', name: 'Устройство стяжки', unit: '100 м2' }],
    );
    expect(prefixed[0]?.reason).toBe('code');
  });
});
