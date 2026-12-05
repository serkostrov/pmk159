import { describe, expect, it } from 'vitest';
import {
  digitsOnly,
  innError,
  isValidInn,
  isValidOgrn,
  matchOrganization,
  ogrnError,
} from './requisites.js';

describe('ИНН', () => {
  it('принимает ИНН юрлица и ИП', () => {
    expect(isValidInn('7700000016')).toBe(true);
    expect(isValidInn('7700000023')).toBe(true);
    expect(isValidInn('7707083893')).toBe(true);
    expect(isValidInn('500100732259')).toBe(true);
  });

  it('не принимает ИНН с ошибкой в контрольной сумме', () => {
    expect(isValidInn('7700000017')).toBe(false);
    expect(isValidInn('500100732258')).toBe(false);
  });

  it('не принимает ИНН неверной длины и пустой', () => {
    expect(isValidInn('123')).toBe(false);
    expect(isValidInn('')).toBe(false);
  });

  it('не считает пустое поле ошибкой формы', () => {
    expect(innError('')).toBeNull();
    expect(innError('7700000017')).toContain('контрольной суммы');
  });

  it('убирает пробелы и дефисы', () => {
    expect(digitsOnly('770 000-0016')).toBe('7700000016');
    expect(isValidInn('165 400 6250')).toBe(true);
  });
});

describe('ОГРН', () => {
  it('принимает ОГРН юрлица и ОГРНИП', () => {
    expect(isValidOgrn('1027700000019')).toBe(true);
    expect(isValidOgrn('1027700000020')).toBe(true);
    expect(isValidOgrn('304500116000157')).toBe(true);
  });

  it('не принимает ОГРН с ошибкой в контрольной сумме', () => {
    expect(isValidOgrn('1027700000010')).toBe(false);
    expect(isValidOgrn('304500116000158')).toBe(false);
  });

  it('не принимает ОГРН неверной длины', () => {
    expect(isValidOgrn('102770000001')).toBe(false);
    expect(ogrnError('')).toBeNull();
  });
});

describe('matchOrganization', () => {
  const orgs = [
    { id: '1', name: 'ООО «Стройсервис»', inn: '1603002962', ogrn: '1021605355881' },
    { id: '2', name: 'ГКУ «ГИСУ РТ»', inn: '1654006250', ogrn: null },
  ];

  it('находит по ИНН, ОГРН и названию без учёта кавычек и регистра', () => {
    expect(matchOrganization('1603002962', orgs)?.id).toBe('1');
    expect(matchOrganization('1021605355881', orgs)?.id).toBe('1');
    expect(matchOrganization('ооо "стройсервис"', orgs)?.id).toBe('1');
    expect(matchOrganization(' ГКУ  «ГИСУ РТ» ', orgs)?.id).toBe('2');
  });

  it('не находит — null, пусто — null', () => {
    expect(matchOrganization('7700000000', orgs)).toBeNull();
    expect(matchOrganization('ООО «Портал»', orgs)).toBeNull();
    expect(matchOrganization('', orgs)).toBeNull();
    expect(matchOrganization(null, orgs)).toBeNull();
  });
});
