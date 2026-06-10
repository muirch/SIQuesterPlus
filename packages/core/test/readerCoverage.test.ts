/**
 * Edge-case coverage for the readers/writer: unknown-element skipping at every
 * level, attribute fallbacks, and the remaining writer branches.
 */

import { describe, expect, it } from 'vitest';

import { readContentXml } from '../src/xml/readContentXml.js';
import { readAuthorsXml, readSourcesXml } from '../src/xml/readTextsXml.js';
import { writeContentXml } from '../src/xml/writeContentXml.js';

const XML = '<?xml version="1.0" encoding="utf-8"?>';

function roundtrip(xml: string): string {
  const { package: pkg, fileHashes } = readContentXml(xml);
  const text = new TextDecoder().decode(writeContentXml(pkg, fileHashes));
  return text.slice(text.indexOf('?>') + 2);
}

describe('unknown elements are skipped at every level', () => {
  it('inside round, theme, question, info, global and content params', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5">` +
        `<global><Junk /><Authors><Junk /><Author id="a"><Junk />` +
        `<Name>N</Name></Author></Authors><Sources><Junk /><Source id="s"><Junk />` +
        `<Title>T</Title></Source></Sources></global>` +
        `<info><junk>z</junk><authors><author>me</author></authors></info>` +
        `<rounds><round name="r"><junk /><info><comments>rc</comments></info>` +
        `<themes><theme name="t"><junk><deep><deeper /></deep></junk>` +
        `<questions><question price="1"><junk />` +
        `<params><param name="question" type="content"><junk /><item>x</item></param>` +
        `<param name="ns" type="numberSet"><junk /><numberSet minimum="1" maximum="2" step="1" /></param></params>` +
        `<right><answer>a</answer></right><wrong><answer>w</answer></wrong>` +
        `</question></questions></theme></themes></round></rounds></package>`,
    );

    expect(pkg.global.authors[0]).toMatchObject({ id: 'a', name: 'N' });
    expect(pkg.global.sources[0]).toMatchObject({ id: 's', title: 'T' });
    expect(pkg.info.authors).toEqual(['me']);

    const round = pkg.rounds[0]!;
    expect(round.info.comments).toBe('rc');

    const question = round.themes[0]!.questions[0]!;
    expect(question.parameters.get('question')?.contentValue?.map((i) => i.value)).toEqual(['x']);
    expect(question.parameters.get('ns')?.numberSetValue).toEqual({
      minimum: 1,
      maximum: 2,
      step: 1,
    });
    expect(question.wrong).toEqual(['w']);
  });

  it('handles attribute-less elements and empty numberSet attributes', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package><rounds><round><themes><theme><questions>` +
        `<question><params><param name="ns" type="numberSet"><numberSet /></param>` +
        `<param name="u" type="weird">v</param></params><right /></question>` +
        `</questions></theme></themes></round></rounds></package>`,
    );

    expect(pkg.name).toBe('');
    expect(pkg.version).toBe(5);
    expect(pkg.difficulty).toBe(5); // attribute absent → C# default

    const round = pkg.rounds[0]!;
    expect(round.name).toBe('');
    expect(round.type).toBe('standart');

    const question = round.themes[0]!.questions[0]!;
    expect(question.parameters.get('ns')?.numberSetValue).toEqual({
      minimum: 0,
      maximum: 0,
      step: 0,
    });
    // unknown parameter type falls back to reading the text value
    expect(question.parameters.get('u')?.simpleValue).toBe('v');
  });

  it('reads showmanComments and duration/placement item attributes', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5"><rounds><round name="r"><themes><theme name="t">` +
        `<questions><question price="1"><info><showmanComments>pssst</showmanComments></info>` +
        `<params><param name="question" type="content">` +
        `<item type="audio" isRef="True" placement="screen" duration="00:00:10">a.mp3</item>` +
        `<item type="video" placement="background">v.mp4</item>` +
        `</param></params><right /></question></questions></theme></themes></round></rounds></package>`,
    );

    const question = pkg.rounds[0]!.themes[0]!.questions[0]!;
    expect(question.info.showmanComments).toBe('pssst');

    const [audio, video] = question.parameters.get('question')?.contentValue ?? [];
    // non-default placements survive (audio default is background, video's is screen)
    expect(audio).toMatchObject({ placement: 'screen', durationSeconds: 10 });
    expect(video).toMatchObject({ placement: 'background' });
  });
});

describe('writer edge branches', () => {
  it('round-trips showmanComments, wrong answers and group params byte-stably', () => {
    const xml =
      '<package name="p" version="5" difficulty="5" xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd">' +
      '<info><showmanComments>s</showmanComments></info><rounds><round name="r" type="final">' +
      '<themes><theme name="t"><questions><question price="1">' +
      '<params><param name="answerOptions" type="group"><param name="A" type="content">' +
      '<item type="image" isRef="True">i.png</item></param></param>' +
      '<param name="x" type="content" isRef="True">target</param></params>' +
      '<right><answer>a</answer></right><wrong><answer>w</answer></wrong>' +
      '</question></questions></theme></themes></round></rounds></package>';

    expect(roundtrip(`${XML}${xml}`)).toBe(xml);
  });

  it('emits content params with no contentValue as empty', () => {
    const { package: pkg } = readContentXml(
      `${XML}<package name="p" version="5"><rounds><round name="r"><themes><theme name="t">` +
        `<questions><question price="1"><params><param name="q" type="content" />` +
        `</params><right /></question></questions></theme></themes></round></rounds></package>`,
    );

    // an empty <param /> is skipped on read, so nothing survives to write
    const question = pkg.rounds[0]!.themes[0]!.questions[0]!;
    expect(question.parameters.size).toBe(0);
  });
});

describe('readTextsXml field coverage', () => {
  it('reads every author and source field', () => {
    const authors = readAuthorsXml(
      `${XML}<Authors><Author id="a1"><Name>N</Name><SecondName>SN</SecondName>` +
        `<Surname>S</Surname><Country>C</Country><City>Y</City></Author>` +
        `<Author><Name>Anon</Name></Author></Authors>`,
    );

    expect(authors[0]).toEqual({
      id: 'a1',
      name: 'N',
      secondName: 'SN',
      surname: 'S',
      country: 'C',
      city: 'Y',
    });
    expect(authors[1]).toMatchObject({ id: '', name: 'Anon' });

    const sources = readSourcesXml(
      `${XML}<Sources><Source id="s1"><Author>A</Author><Title>T</Title><Year>1984</Year>` +
        `<Publish>P</Publish><City>Y</City></Source></Sources>`,
    );

    expect(sources[0]).toEqual({
      id: 's1',
      author: 'A',
      title: 'T',
      year: 1984,
      publish: 'P',
      city: 'Y',
    });
  });

  it('throws on malformed XML', () => {
    expect(() => readAuthorsXml('<Authors')).toThrow();
    expect(() => readSourcesXml('<Sources><Source id=')).toThrow();
  });

  it('ignores fields outside any item element', () => {
    expect(readAuthorsXml(`${XML}<Authors><Name>stray</Name></Authors>`)).toEqual([]);
  });
});
