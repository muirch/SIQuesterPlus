/**
 * Factories producing model objects with the exact defaults of the C# reference
 * (Package.cs, Round.cs, Theme.cs, Question.cs, ContentItem.cs, SIDocument.CreateCore).
 */

import {
  ContentPlacements,
  ContentTypes,
  QuestionTypes,
  RoundTypes,
  SIQ_VERSION,
} from './constants.js';
import type {
  AuthorInfo,
  ContentItem,
  GlobalData,
  Info,
  Question,
  Round,
  SiqPackage,
  SourceInfo,
  StepParameter,
  Theme,
} from './types.js';

export function createInfo(): Info {
  return { authors: [], sources: [], comments: '' };
}

export function createGlobalData(): GlobalData {
  return { authors: [], sources: [] };
}

export function createAuthorInfo(id: string): AuthorInfo {
  return { id, name: '', secondName: '', surname: '', country: '', city: '' };
}

export function createSourceInfo(id: string): SourceInfo {
  return { id, author: '', title: '', year: 0, publish: '', city: '' };
}

/** Identifier of this implementation, written to the `generator` package attribute. */
export const GENERATOR_NAME = 'SiQuester+';

/**
 * Creates an empty package. With `name`/`author` given, mirrors
 * `SIDocument.CreateCore`: fresh GUID id, `dd.MM.yyyy` UTC date, single author.
 */
export function createPackage(name = '', author?: string): SiqPackage {
  const pkg: SiqPackage = {
    name,
    version: SIQ_VERSION,
    id: '',
    restriction: '',
    date: '',
    publisher: '',
    contactUri: '',
    difficulty: 5,
    logo: '',
    language: '',
    hasQualityControl: false,
    tags: [],
    global: createGlobalData(),
    info: createInfo(),
    rounds: [],
    unknownAttributes: new Map(),
  };

  if (author !== undefined) {
    pkg.id = crypto.randomUUID();
    pkg.date = formatPackageDate(new Date());
    pkg.info.authors.push(author);
    pkg.unknownAttributes.set('generator', GENERATOR_NAME);
  }

  return pkg;
}

/** Formats a date as `dd.MM.yyyy` (UTC), the conventional `date` attribute form. */
export function formatPackageDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${String(date.getUTCFullYear())}`;
}

export function createRound(name = '', type: string = RoundTypes.Standart): Round {
  return { name, type, info: createInfo(), themes: [] };
}

export function createTheme(name = ''): Theme {
  return { name, info: createInfo(), questions: [] };
}

export function createQuestion(price = 0, typeName: string = QuestionTypes.Default): Question {
  return {
    price,
    typeName,
    info: createInfo(),
    parameters: new Map(),
    right: [''],
    wrong: [],
  };
}

export function createContentItem(type: string = ContentTypes.Text, value = ''): ContentItem {
  return { type, value, isRef: false, durationSeconds: 0, waitForFinish: true };
}

export function createSimpleParameter(value: string): StepParameter {
  return { type: 'simple', isRef: false, simpleValue: value };
}

/**
 * The placement used when none is stored: `background` for audio, `screen`
 * otherwise (ContentItem.GetDefaultPlacement).
 */
export function defaultPlacement(contentType: string): string {
  return contentType === ContentTypes.Audio
    ? ContentPlacements.Background
    : ContentPlacements.Screen;
}

/** The placement in effect for an item (ContentItem.Placement getter). */
export function effectivePlacement(item: ContentItem): string {
  return item.placement ?? defaultPlacement(item.type);
}
