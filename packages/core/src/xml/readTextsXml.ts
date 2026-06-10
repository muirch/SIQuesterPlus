/**
 * Legacy v4 `Texts/authors.xml` and `Texts/sources.xml` readers
 * (Serializers/AuthorInfoListSerializer.cs, SourceInfoList.cs). The lists are
 * merged into `<global>` on load (SIDocument.Upgrade) and never written back.
 */

import { SaxesParser, type SaxesTagNS } from 'saxes';

import { createAuthorInfo, createSourceInfo } from '../model/factory.js';
import { parseInt32 } from '../model/numberSet.js';
import type { AuthorInfo, SourceInfo } from '../model/types.js';

type FieldSetter<T> = Partial<Record<string, (target: T, text: string) => void>>;

const AUTHOR_FIELDS: FieldSetter<AuthorInfo> = {
  Name: (a, t) => (a.name = t),
  SecondName: (a, t) => (a.secondName = t),
  Surname: (a, t) => (a.surname = t),
  Country: (a, t) => (a.country = t),
  City: (a, t) => (a.city = t),
};

const SOURCE_FIELDS: FieldSetter<SourceInfo> = {
  Author: (s, t) => (s.author = t),
  Title: (s, t) => (s.title = t),
  Year: (s, t) => (s.year = parseInt32(t) ?? 0),
  Publish: (s, t) => (s.publish = t),
  City: (s, t) => (s.city = t),
};

function readList<T>(
  source: Uint8Array | string,
  itemElement: string,
  create: (id: string) => T,
  fields: FieldSetter<T>,
): T[] {
  const xml = typeof source === 'string' ? source : new TextDecoder().decode(source);
  const result: T[] = [];

  let current: T | undefined;
  let setter: ((target: T, text: string) => void) | undefined;
  let text = '';

  const parser = new SaxesParser({ xmlns: true });
  let error: Error | undefined;

  parser.on('error', (e) => {
    error ??= e;
  });

  parser.on('opentag', (tag: SaxesTagNS) => {
    if (tag.local === itemElement) {
      current = create(tag.attributes.id?.value ?? '');
      result.push(current);
      return;
    }

    setter = fields[tag.local];
    text = '';
  });

  parser.on('text', (t: string) => {
    text += t;
  });

  parser.on('closetag', (tag: SaxesTagNS) => {
    if (current !== undefined && setter !== undefined && tag.local !== itemElement) {
      setter(current, text);
    }

    setter = undefined;
  });

  parser.write(xml).close();

  if (error !== undefined) {
    throw error;
  }

  return result;
}

/** Parses a legacy `Texts/authors.xml` document. */
export function readAuthorsXml(source: Uint8Array | string): AuthorInfo[] {
  return readList(source, 'Author', createAuthorInfo, AUTHOR_FIELDS);
}

/** Parses a legacy `Texts/sources.xml` document. */
export function readSourcesXml(source: Uint8Array | string): SourceInfo[] {
  return readList(source, 'Source', createSourceInfo, SOURCE_FIELDS);
}
