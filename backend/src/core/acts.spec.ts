import { mergeStandards, refersToWorks } from './act-text.js';
import {
  buildActs,
  collectionCode,
  correctionTarget,
  formatAmount,
  groupPositions,
  isDemolition,
  physicalVolume,
  placeOf,
  rateKey,
  schemeFor,
  splitUnit,
  standardsFor,
  subsequentWork,
} from './acts.js';
import { compareAct } from './autofill-compare.js';
import type { Position } from './rows.js';

/**
 * Синтетическая КС-2 той же структуры, что у заказчика, но без его данных: правит CI.
 * Здесь проверяется каждая ловушка из брифа: объёмы с множителем, поправка без двойного
 * объёма, замена материала, расходник, материал до первой работы, п.7 только по связи.
 */
const Λ = 'ГЭСН11-01-011-01';

const position = (
  p: Partial<Position> & Pick<Position, 'id' | 'row' | 'kind' | 'name'>,
): Position => ({
  seq: null,
  pos: null,
  code: '',
  codeNote: null,
  unit: '',
  qty: null,
  price: null,
  cost: null,
  section: 'Раздел 1. Полы',
  subsection: 'Керамогранитная плитка - котельная и туалеты',
  notes: [],
  excluded: null,
  ...p,
});

describe('объёмы для п.1', () => {
  it.each([
    ['100 м2', 0.16, '16', 'м2'],
    ['1000 м2', 0.074, '74', 'м2'],
    ['1000 шт', 1.092, '1092', 'шт'],
    ['100 м', 0.031, '3,1', 'м'],
    ['10 м', 2.855, '28,55', 'м'],
    ['шт', 6, '6', 'шт'],
    ['100 шт', 0.04, '4', 'шт'],
    ['точк.', 3, '3', 'точк'],
  ])('%s × %s → %s %s', (unit, qty, amount, base) => {
    expect(physicalVolume(unit, qty)).toEqual({ amount, unit: base });
  });

  it('не оставляет хвостов плавающей точки: 16,000000002 → 16', () => {
    expect(formatAmount(0.16 * 100)).toBe('16');
    expect(formatAmount(0.074 * 1000)).toBe('74');
    expect(formatAmount(0.19245 * 100)).toBe('19,25');
    expect(formatAmount(-3.774 * 1)).toBe('-3,77');
  });

  it('отрицательный объём — не физический объём', () => {
    expect(physicalVolume('1000 м2', -0.37)).toBeNull();
  });

  it('единица без множителя', () => {
    expect(splitUnit('м2')).toEqual({ factor: 1, unit: 'м2' });
  });
});

describe('шифры, сборники и поправки', () => {
  it('сборник из шифра, в том числе ремонтного ГЭСНр и ФЕР', () => {
    expect(collectionCode('ГЭСН09-08-001-01')).toBe('09');
    expect(collectionCode('ГЭСНр68-02-004-18')).toBe('68');
    expect(collectionCode('ФЕР27-06-002-17')).toBe('27');
    expect(collectionCode('ФСБЦ-01.7.17.06-0061')).toBeNull();
  });

  it('шифр расценки без сборника — ключ для связей', () => {
    expect(rateKey('ГЭСН27-06-002-17')).toBe('27-06-002-17');
    expect(rateKey('ГЭСНр68-02-004-18')).toBe('68-02-004-18');
  });

  it('поправка находит норму, к которой относится', () => {
    expect(
      correctionTarget(
        'На каждый 1 см изменения толщины слоя добавлять или исключать к норме 27-06-002-17',
      ),
    ).toBe('27-06-002-17');
    expect(correctionTarget('Устройство стяжек: цементных')).toBeNull();
  });

  it('СП по сборнику; незнакомый сборник — только базовый документ', () => {
    expect(standardsFor('ГЭСН09-08-001-01')).toContain('СП 70.13330.2012');
    expect(standardsFor('ГЭСН99-01-001-01')).toBe(
      'СП 12-135-2003 «Безопасность труда в строительстве»',
    );
    expect(standardsFor('ГЭСН09-08-001-01')).toContain('СП 12-135-2003');
  });

  it('разборке и демонтажу — СП 325 при любом сборнике (как у заказчика)', () => {
    expect(standardsFor('ГЭСНр53-01-001-04', undefined, 'Разборка каркаса деревянных стен')).toBe(
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 325.1325800.2017 «Здания и сооружения. Правила производства работ при демонтаже и утилизации»',
    );
    // Правило сборника уже с СП 325 — не дублируем
    expect(
      standardsFor('ГЭСН46-04-008-02', undefined, 'Разборка покрытий').match(/325\./g),
    ).toHaveLength(1);
    expect(standardsFor('ГЭСН53-01-001-04', undefined, 'Устройство каркаса')).not.toContain('325');
  });
});

describe('места в родительном падеже и исполнительные схемы', () => {
  it('по словарю: «Входные группы» → «входной группы»; без правила — как есть', () => {
    expect(placeOf('Входные группы', [{ source: 'Входные группы', place: 'входной группы' }])).toBe(
      'входной группы',
    );
    expect(placeOf('Входные группы')).toBe('входные группы');
    expect(placeOf(null)).toBeNull();
  });

  it('схема — по ключевым словам наименования и места', () => {
    expect(schemeFor('Демонтажные работы', 'Демонтаж металлических столбов')).toBeNull();
    expect(schemeFor(null, 'Армирование подстилающих слоев')).toContain('Исполнительная схема');
    expect(schemeFor('Демонтажные работы', 'Демонтаж металлической лестницы')).toBeNull();
    expect(schemeFor(null, 'Армирование, не требуется')).toBeNull();
    expect(schemeFor('Металлические конструкции', 'Монтаж связей', [])).toBeNull();
  });

  it('разборка и демонтаж узнаются по-русски: \\b с кириллицей не работает', () => {
    expect(isDemolition('Демонтаж металлических конструкций')).toBe(true);
    expect(isDemolition('Разборка тротуаров')).toBe(true);
    expect(isDemolition('Монтаж металлических конструкций')).toBe(false);
    // «демонтаж металлических конструкций» содержит ключевое слово монтажа — схемы всё равно нет
    expect(schemeFor(null, 'Демонтаж металлических конструкций каркаса')).toBeNull();
    expect(schemeFor(null, 'Монтаж металлических конструкций каркаса')).not.toBeNull();
  });

  it('текст схемы — как у заказчика: работа и место в родительном падеже', () => {
    expect(
      schemeFor(
        'Выравнивание земли',
        'Армирование подстилающих слоев и набетонок',
        undefined,
        undefined,
        'входной группы',
      ),
    ).toBe('Исполнительная схема на армирование подстилающих слоев и набетонок входной группы');
    // Подраздел без правила (именительный падеж) в текст не попадает
    expect(schemeFor('Выравнивание земли', 'Армирование подстилающих слоев')).toBe(
      'Исполнительная схема на армирование подстилающих слоев',
    );
  });

  it('п.1: место из справочника идёт после наименования, перед объёмом', () => {
    const work = position({
      id: 'w1',
      row: 1,
      kind: 'work',
      name: 'Разборка тротуаров',
      code: 'ГЭСНр68-02-004-18',
      unit: '100 м2',
      qty: 0.16,
      subsection: 'Входные группы',
    });
    const places = [{ source: 'Входные группы', place: 'входной группы' }];
    expect(buildActs([work], { rules: { places } }).acts[0]?.works).toBe(
      'разборка тротуаров входной группы, 16м2',
    );
    expect(buildActs([work]).acts[0]?.works).toBe('разборка тротуаров, 16м2');
  });
});

describe('п.7 — только по связям', () => {
  const work = position({ id: 'w1', row: 1, kind: 'work', name: 'Разборка отмостки', code: Λ });
  const next = position({
    id: 'w2',
    row: 2,
    kind: 'work',
    name: 'Планировка участка',
    code: 'ГЭСН01-02-027-01',
  });

  it('без таблицы связей пункт пустой — «Очистка от мусора» не подставляется', () => {
    expect(subsequentWork(work, [work, next], [])).toBeNull();
  });

  it('связь по наименованию: берётся наименование работы из акта', () => {
    expect(
      subsequentWork(
        work,
        [work, next],
        [{ field: 'name', from: 'Разборка отмостки', to: 'Планировка участка' }],
      ),
    ).toBe('планировка участка');
  });

  it('связь по шифру', () => {
    expect(
      subsequentWork(
        work,
        [work, next],
        [{ field: 'code', from: '11-01-011-01', to: 'Планировка участка' }],
      ),
    ).toBe('планировка участка');
  });
});

describe('buildActs — сборка актов', () => {
  const positions: Position[] = [
    // Материал до первой работы — не теряется, попадает в отчёт
    position({
      id: 'm0',
      row: 9,
      kind: 'material',
      name: 'Песок до работы',
      code: 'ФСБЦ-02.3.01.02-1104',
      unit: 'м3',
      qty: 2,
    }),
    position({
      id: 'w1',
      row: 10,
      kind: 'work',
      name: 'Устройство стяжек: цементных',
      code: Λ,
      unit: '100 м2',
      qty: 0.01,
    }),
    position({
      id: 'c1',
      row: 11,
      kind: 'correction',
      name: 'Устройство стяжек: на каждые 5 мм добавлять или исключать к норме 11-01-011-01',
      code: 'ГЭСН11-01-011-02',
      unit: '100 м2',
      qty: 0.16,
    }),
    position({
      id: 'm1',
      row: 12,
      kind: 'material',
      name: 'Раствор готовый кладочный, цементный, М150',
      code: 'ФСБЦ-04.3.01.09-0015',
      unit: 'м3',
      qty: 0.102,
    }),
    position({
      id: 'm2',
      row: 13,
      kind: 'material',
      name: 'Раствор готовый кладочный, цементный, М100',
      code: 'ФСБЦ-04.3.01.09-0014',
      unit: 'м3',
      qty: -0.05,
      excluded: 'negative',
    }),
    position({
      id: 'm3',
      row: 14,
      kind: 'material',
      name: 'Круг алмазный отрезной сегментный',
      code: 'ФСБЦ-01.7.17.06-0061',
      unit: 'шт',
      qty: 1,
    }),
    position({
      id: 'w2',
      row: 15,
      kind: 'work',
      name: 'Устройство покрытий из плит керамогранитных',
      code: 'ГЭСН11-01-047-01',
      unit: '100 м2',
      qty: 0.072,
      subsection: 'Плитка - туалеты',
    }),
    position({
      id: 'm4',
      row: 16,
      kind: 'material',
      name: 'Плитка керамогранитная неполированная',
      code: 'ФСБЦ-06.2.05.03-0002',
      unit: 'м2',
      qty: 7.344,
      subsection: 'Плитка - туалеты',
    }),
  ];
  const { acts, unlinked } = buildActs(positions, {
    // Наименования в связях — нормализованные (нижний регистр, без «ё»)
    rules: {
      links: [
        {
          field: 'name',
          from: 'устройство стяжек: цементных',
          to: 'устройство покрытий из плит керамогранитных',
        },
      ],
    },
  });

  it('работа — акт; поправка не создаёт отдельного акта и не удваивает объём', () => {
    expect(acts).toHaveLength(2);
    expect(acts[0]?.works).toBe('устройство стяжек: цементных, 1м2');
    expect(acts[0]?.sources.filter((s) => s.kind === 'correction')).toHaveLength(1);
    expect(acts[0]?.volume).toBe('1');
  });

  it('п.3: отрицательный материал и расходник не идут в акт', () => {
    expect(acts[0]?.materials.map((m) => m.name)).toEqual([
      'Раствор готовый кладочный, цементный, М150',
    ]);
  });

  it('материал до первой работы не привязан молча — он в отчёте', () => {
    expect(unlinked).toHaveLength(1);
    expect(unlinked[0]?.positionId).toBe('m0');
    expect(unlinked[0]?.reason).toBe('no_work');
    expect(groupPositions(positions).unlinked).toHaveLength(1);
  });

  it('материал того же раздела, но другого подраздела — не уходит в чужой акт', () => {
    expect(acts[1]?.materials.map((m) => m.positionId)).toEqual(['m4']);
  });

  it('п.7 — по связи, иначе пусто', () => {
    expect(acts[0]?.subsequent).toBe('устройство покрытий из плит керамогранитных');
    expect(acts[1]?.subsequent).toBeNull();
  });

  it('подсказка п.7: следующий акт в том же подразделе', () => {
    expect(acts[0]?.nextInPlace).toBeNull();
    expect(acts[1]?.nextInPlace).toBeNull();
  });

  it('статус: без схемы — готов', () => {
    expect(acts[0]?.status).toBe('ready');
  });

  it('нумерация — строка, можно продолжить с другого номера', () => {
    const next = buildActs(positions, { startNumber: 10 });
    expect(next.acts.map((a) => a.number)).toEqual(['10', '11']);
  });
});

describe('сверка с файлом заказчика', () => {
  it('без id ключом становится номер строки (для чистой функции это допустимо)', () => {
    const { id: _id, ...noId } = position({
      id: '',
      row: 42,
      kind: 'work',
      name: 'Работа',
      unit: 'шт',
      qty: 1,
    });
    const { acts } = buildActs([noId]);
    expect(acts[0]?.workPositionId).toBe('42');
  });

  it('сравнение акта с файлом даёт расхождения по полям', () => {
    const diffs = compareAct(
      {
        works: 'устройство стяжек: цементных, 1м2',
        materials: [{ name: 'Раствор готовый кладочный, цементный, М150' }],
        scheme: null,
        standards: 'СП 12-135-2003 «Безопасность труда в строительстве»',
        subsequent: null,
        needsScheme: false,
      },
      {
        number: '1',
        works: 'Устройство стяжек цементных в санузлах 1м2',
        materials: 'не применялись',
        scheme: '',
        standards: 'СП 12-135-2003 «Безопасность труда в строительстве»',
        subsequent: 'Очистка помещений от строительного мусора',
      },
    );
    const by = Object.fromEntries(diffs.map((d) => [d.field, d.verdict]));
    expect(by).toMatchObject({
      works: 'differs',
      materials: 'differs',
      standards: 'same',
      subsequent: 'partial',
      status: 'same',
    });
  });
});

describe('объединение актов: п.6 и ссылки п.7', () => {
  it('СП без повторов базового документа', () => {
    expect(
      mergeStandards([
        'СП 12-135-2003 «Безопасность труда в строительстве», СП 70.13330.2012 «Несущие и ограждающие конструкции»',
        'СП 12-135-2003 «Безопасность труда в строительстве», СП 325.1325800.2017 «Здания и сооружения»',
        null,
      ]),
    ).toBe(
      'СП 12-135-2003 «Безопасность труда в строительстве», СП 70.13330.2012 «Несущие и ограждающие конструкции», СП 325.1325800.2017 «Здания и сооружения»',
    );
  });

  it('п.7 без объёма узнаёт акт с объёмом и местом', () => {
    expect(refersToWorks('планировка участка', 'планировка участка, 120м2')).toBe(true);
    expect(refersToWorks('планировка участка', 'планировка участка входной группы, 120м2')).toBe(
      true,
    );
    expect(refersToWorks('планировка', 'планировка участка, 120м2')).toBe(true);
    expect(refersToWorks('планировка участка', 'разборка отмостки, 12м2')).toBe(false);
    expect(refersToWorks(null, 'планировка участка')).toBe(false);
  });
});
