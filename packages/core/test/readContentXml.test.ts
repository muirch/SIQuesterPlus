import { describe, expect, it } from 'vitest';

import { readContentXml, UnsupportedPackageVersionError } from '../src/xml/readContentXml.js';
import { readAuthorsXml, readSourcesXml } from '../src/xml/readTextsXml.js';
import { readFixture } from './helpers.js';

const XML = '<?xml version="1.0" encoding="utf-8"?>';

describe('readContentXml on XML fixtures (upstream SIPackages.Tests parity)', () => {
  it('reads ScriptTest.xml scripts and steps', async () => {
    const { package: pkg } = readContentXml(await readFixture('ScriptTest.xml'));

    expect(pkg.name).toBe('Script Test Package');
    expect(pkg.version).toBe(5);

    const questions = pkg.rounds[0]!.themes[0]!.questions;
    const script = questions[0]!.script;
    expect(script).toBeDefined();
    expect(script?.steps.map((s) => s.type)).toEqual(['showContent', 'accept']);

    const content = script?.steps[0]?.parameters.get('content');
    expect(content?.type).toBe('content');
    expect(content?.contentValue?.[0]?.value).toBe('Question text in script');
  });

  it('reads AdvancedTypesTest.xml typed questions and numberSet params', async () => {
    const { package: pkg } = readContentXml(await readFixture('AdvancedTypesTest.xml'));
    const questions = pkg.rounds[0]!.themes[0]!.questions;

    const secret = questions[0]!;
    expect(secret.typeName).toBe('secret');
    expect(secret.parameters.get('theme')?.simpleValue).toBe('Secret Theme');
    expect(secret.parameters.get('price')?.numberSetValue).toEqual({
      minimum: 100,
      maximum: 500,
      step: 100,
    });
    expect(secret.parameters.get('selectionMode')?.simpleValue).toBe('any');
  });

  it('reads ContentPlacementTest.xml normalizing default placements', async () => {
    const { package: pkg } = readContentXml(await readFixture('ContentPlacementTest.xml'));
    const questions = pkg.rounds[0]!.themes[0]!.questions;

    // explicit placement="screen" on a text item equals the default → dropped
    const first = questions[0]!.parameters.get('question')?.contentValue?.[0];
    expect(first?.placement).toBeUndefined();
    expect(first?.type).toBe('text');
  });

  it('reads GlobalDataTest.xml global authors/sources and file hashes', async () => {
    const { package: pkg, fileHashes } = readContentXml(await readFixture('GlobalDataTest.xml'));

    expect(pkg.global.authors.map((a) => a.id)).toEqual(['auth1', 'auth2']);
    expect(pkg.global.authors[0]!.name).toBe('Author One');
    expect(pkg.global.sources.map((s) => s.title)).toEqual(['Source One', 'Source Two']);
    expect(pkg.tags).toEqual(['Test Tag 1', 'Test Tag 2', 'Test Tag 3']);
    expect(fileHashes).toBeInstanceOf(Map);
  });
});

describe('read tolerance (xs:all)', () => {
  it('accepts shuffled child order', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5"><rounds><round name="r"><themes><theme name="t"><questions>` +
        `<question price="100"><right><answer>a</answer></right><params><param name="question" type="content">` +
        `<item>text</item></param></params><info><comments>c</comments></info></question>` +
        `</questions></theme></themes></round></rounds><info><authors><author>me</author></authors></info>` +
        `<tags><tag>x</tag></tags></package>`,
    );

    expect(pkg.info.authors).toEqual(['me']);
    expect(pkg.tags).toEqual(['x']);
    const q = pkg.rounds[0]!.themes[0]!.questions[0]!;
    expect(q.right).toEqual(['a']);
    expect(q.info.comments).toBe('c');
    expect(q.parameters.get('question')?.contentValue?.[0]?.value).toBe('text');
  });

  it('skips unknown elements and preserves unknown package attributes', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5" generator="X" custom="y">` +
        `<mystery><tag>not-a-real-tag</tag></mystery><tags><tag>real</tag></tags></package>`,
    );

    expect(pkg.tags).toEqual(['real']);
    expect([...pkg.unknownAttributes]).toEqual([
      ['generator', 'X'],
      ['custom', 'y'],
    ]);
  });

  it('parses booleans case-insensitively and falls back like TryParse', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5" difficulty="garbage"><rounds><round name="r"><themes>` +
        `<theme name="t"><questions><question price="oops"><params><param name="question" type="content">` +
        `<item type="image" isRef="true" waitForFinish="nonsense">pic.png</item></param></params>` +
        `<right /></question></questions></theme></themes></round></rounds></package>`,
    );

    expect(pkg.difficulty).toBe(0); // present-but-garbage → TryParse out default
    const q = pkg.rounds[0]!.themes[0]!.questions[0]!;
    expect(q.price).toBe(0);
    const item = q.parameters.get('question')?.contentValue?.[0];
    expect(item?.isRef).toBe(true);
    expect(item?.waitForFinish).toBe(false);
    expect(q.right).toEqual([]); // <right /> stays empty (Question.cs:218 is dead code)
  });

  it('skips empty <param /> elements', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5"><rounds><round name="r"><themes><theme name="t"><questions>` +
        `<question price="1"><params><param /><param name="k">v</param></params><right /></question>` +
        `</questions></theme></themes></round></rounds></package>`,
    );

    const params = pkg.rounds[0]!.themes[0]!.questions[0]!.parameters;
    expect([...params.keys()]).toEqual(['k']);
    expect(params.get('k')?.simpleValue).toBe('v');
  });

  it('reads group params preserving insertion order', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5"><rounds><round name="r"><themes><theme name="t"><questions>` +
        `<question price="1"><params><param name="answerOptions" type="group">` +
        `<param name="B" type="content"><item>b</item></param>` +
        `<param name="A" type="content"><item>a</item></param>` +
        `</param></params><right /></question></questions></theme></themes></round></rounds></package>`,
    );

    const group = pkg.rounds[0]!.themes[0]!.questions[0]!.parameters.get('answerOptions');
    expect(group?.type).toBe('group');
    expect([...(group?.groupValue?.keys() ?? [])]).toEqual(['B', 'A']);
  });

  it('throws on versions above 5', () => {
    expect(() => readContentXml(`${XML}<package name="p" version="6" />`)).toThrow(
      UnsupportedPackageVersionError,
    );
  });

  it('throws on malformed XML and on missing package element', () => {
    expect(() => readContentXml('<package name="p"')).toThrow();
    expect(() => readContentXml(`${XML}<other />`)).toThrow(/no <package> element/);
  });

  it('reads isRef parameters as simple values', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5"><rounds><round name="r"><themes><theme name="t"><questions>` +
        `<question price="1"><params><param name="x" type="content" isRef="True">target</param></params>` +
        `<right /></question></questions></theme></themes></round></rounds></package>`,
    );

    const param = pkg.rounds[0]!.themes[0]!.questions[0]!.parameters.get('x');
    expect(param?.isRef).toBe(true);
    expect(param?.simpleValue).toBe('target');
    expect(param?.contentValue).toBeUndefined();
  });
});

describe('readTextsXml (legacy Texts/ entries)', () => {
  it('parses empty lists', async () => {
    expect(readAuthorsXml(`${XML}<Authors />`)).toEqual([]);
    expect(readSourcesXml(`${XML}<Sources />`)).toEqual([]);

    // the actual v4 fixture entries are empty lists
    const { extractZipEntry } = await import('./helpers.js');
    const siq = await readFixture('SIGameTest.siq');
    expect(readAuthorsXml(await extractZipEntry(siq, 'Texts/authors.xml'))).toEqual([]);
    expect(readSourcesXml(await extractZipEntry(siq, 'Texts/sources.xml'))).toEqual([]);
  });

  it('parses populated lists', () => {
    const authors = readAuthorsXml(
      `${XML}<Authors><Author id="a1"><Name>N</Name><Surname>S</Surname><Country>C</Country></Author></Authors>`,
    );
    expect(authors).toEqual([
      { id: 'a1', name: 'N', secondName: '', surname: 'S', country: 'C', city: '' },
    ]);

    const sources = readSourcesXml(
      `${XML}<Sources><Source id="s1"><Title>T</Title><Year>1999</Year></Source></Sources>`,
    );
    expect(sources).toEqual([
      { id: 's1', author: '', title: 'T', year: 1999, publish: '', city: '' },
    ]);
  });
});
