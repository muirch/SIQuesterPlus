import { describe, expect, it } from 'vitest';

import {
  createContentItem,
  createPackage,
  createQuestion,
  createRound,
  createTheme,
  defaultPlacement,
  effectivePlacement,
  formatPackageDate,
  GENERATOR_NAME,
} from '../src/model/factory.js';
import { formatNumberSet, parseInt32, parseNumberSet } from '../src/model/numberSet.js';

describe('createPackage', () => {
  it('uses the C# defaults for an empty package', () => {
    const pkg = createPackage();

    expect(pkg.version).toBe(5);
    expect(pkg.difficulty).toBe(5);
    expect(pkg.id).toBe('');
    expect(pkg.date).toBe('');
    expect(pkg.rounds).toEqual([]);
    expect(pkg.info).toEqual({ authors: [], sources: [], comments: '' });
    expect(pkg.unknownAttributes.size).toBe(0);
  });

  it('mirrors SIDocument.CreateCore when an author is given', () => {
    const pkg = createPackage('My pack', 'Me');

    expect(pkg.name).toBe('My pack');
    expect(pkg.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(pkg.date).toMatch(/^\d{2}\.\d{2}\.\d{4}$/);
    expect(pkg.info.authors).toEqual(['Me']);
    expect(pkg.unknownAttributes.get('generator')).toBe(GENERATOR_NAME);
  });
});

describe('formatPackageDate', () => {
  it('formats dd.MM.yyyy in UTC', () => {
    expect(formatPackageDate(new Date(Date.UTC(2022, 6, 7)))).toBe('07.07.2022');
    expect(formatPackageDate(new Date(Date.UTC(2026, 11, 31, 23, 59)))).toBe('31.12.2026');
  });
});

describe('question/round/theme factories', () => {
  it('creates a question with one empty right answer', () => {
    const q = createQuestion(100);
    expect(q.right).toEqual(['']);
    expect(q.wrong).toEqual([]);
    expect(q.typeName).toBe('');
    expect(q.parameters.size).toBe(0);
  });

  it('creates standart rounds and empty themes', () => {
    expect(createRound('R').type).toBe('standart');
    expect(createTheme('T').questions).toEqual([]);
  });
});

describe('placement defaults', () => {
  it('audio defaults to background, the rest to screen', () => {
    expect(defaultPlacement('audio')).toBe('background');
    expect(defaultPlacement('text')).toBe('screen');
    expect(defaultPlacement('video')).toBe('screen');
  });

  it('effectivePlacement falls back to the type default', () => {
    const item = createContentItem('audio', 'a.mp3');
    expect(effectivePlacement(item)).toBe('background');
    item.placement = 'screen';
    expect(effectivePlacement(item)).toBe('screen');
  });
});

describe('parseNumberSet (NumberSetTypeConverter port)', () => {
  it('parses a single number as a collapsed range', () => {
    expect(parseNumberSet('700')).toEqual({ minimum: 700, maximum: 700, step: 0 });
    expect(parseNumberSet('0')).toEqual({ minimum: 0, maximum: 0, step: 0 });
  });

  it('parses [min;max] with step defaulting to max - min', () => {
    expect(parseNumberSet('[100;500]')).toEqual({ minimum: 100, maximum: 500, step: 400 });
  });

  it('parses [min;max]/step', () => {
    expect(parseNumberSet('[100;1000]/200')).toEqual({ minimum: 100, maximum: 1000, step: 200 });
  });

  it('returns undefined for garbage', () => {
    expect(parseNumberSet('')).toBeUndefined();
    expect(parseNumberSet('[a;b]')).toBeUndefined();
    expect(parseNumberSet('min-max')).toBeUndefined();
  });
});

describe('formatNumberSet (NumberSet.ToString port)', () => {
  it('collapses single values', () => {
    expect(formatNumberSet({ minimum: 700, maximum: 700, step: 0 })).toBe('700');
  });

  it('omits the step when redundant or zero', () => {
    expect(formatNumberSet({ minimum: 100, maximum: 500, step: 400 })).toBe('[100;500]');
    expect(formatNumberSet({ minimum: 100, maximum: 500, step: 0 })).toBe('[100;500]');
  });

  it('writes the step otherwise', () => {
    expect(formatNumberSet({ minimum: 100, maximum: 1000, step: 200 })).toBe('[100;1000]/200');
  });
});

describe('parseInt32 (int.TryParse port)', () => {
  it('parses signed decimal integers', () => {
    expect(parseInt32('42')).toBe(42);
    expect(parseInt32('-1')).toBe(-1);
    expect(parseInt32(' 5 ')).toBe(5);
  });

  it('rejects non-integers and out-of-range values', () => {
    expect(parseInt32('4.5')).toBeUndefined();
    expect(parseInt32('1e3')).toBeUndefined();
    expect(parseInt32('')).toBeUndefined();
    expect(parseInt32(undefined)).toBeUndefined();
    expect(parseInt32('2147483648')).toBeUndefined();
    expect(parseInt32('2147483647')).toBe(2147483647);
  });
});
