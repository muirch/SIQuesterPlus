/**
 * content.xml serializer — model → bytes, matching the C# writers byte-for-byte.
 *
 * Element/attribute order is fixed by Package.cs:392-486, Round.cs, Theme.cs,
 * Question.cs:225-273, StepParameters.cs, StepParameter.cs:304-359,
 * ContentItem.cs:220-255, Serializers/InfoSerializer.cs:82-128, GlobalData.cs,
 * Serializers/AuthorInfoListSerializer.cs, SourceInfoList.cs, FileHashInfoList.cs.
 */

import { ContentTypes, RoundTypes, SIQ_XML_NAMESPACE } from '../model/constants.js';
import { defaultPlacement } from '../model/factory.js';
import type {
  AuthorInfo,
  ContentItem,
  FileHashes,
  Info,
  Question,
  Round,
  Script,
  SiqPackage,
  SourceInfo,
  StepParameters,
  Theme,
} from '../model/types.js';
import { formatDuration } from './duration.js';
import { XmlWriter } from './xmlWriter.js';

/** `Boolean.ToString()` (C#): capitalized. */
function formatBoolean(value: boolean): string {
  return value ? 'True' : 'False';
}

/** Serializes a package (and its file hashes, when any) to content.xml bytes. */
export function writeContentXml(pkg: SiqPackage, fileHashes?: FileHashes): Uint8Array {
  const w = new XmlWriter();
  w.startElement('package');
  w.attribute('name', pkg.name);
  // Package.cs:406 — version is written via double.ToString(), so "5", not "5.0"
  w.attribute('version', String(Math.max(5, pkg.version)));
  if (pkg.id !== '') w.attribute('id', pkg.id);
  if (pkg.restriction !== '') w.attribute('restriction', pkg.restriction);
  if (pkg.date !== '') w.attribute('date', pkg.date);
  if (pkg.publisher !== '') w.attribute('publisher', pkg.publisher);
  if (pkg.contactUri !== '') w.attribute('contactUri', pkg.contactUri);
  if (pkg.difficulty > 0) w.attribute('difficulty', String(pkg.difficulty));
  if (pkg.logo !== '') w.attribute('logo', pkg.logo);
  if (pkg.language !== '') w.attribute('language', pkg.language);

  for (const [name, value] of pkg.unknownAttributes) {
    w.attribute(name, value);
  }

  // .NET XmlWriter emits the namespace declaration after the explicit attributes
  w.attribute('xmlns', SIQ_XML_NAMESPACE);

  if (pkg.tags.length > 0) {
    w.startElement('tags');
    for (const tag of pkg.tags) w.elementString('tag', tag);
    w.endElement();
  }

  if (pkg.global.authors.length > 0 || pkg.global.sources.length > 0) {
    w.startElement('global');
    if (pkg.global.authors.length > 0) writeGlobalAuthors(w, pkg.global.authors);
    if (pkg.global.sources.length > 0) writeGlobalSources(w, pkg.global.sources);
    w.endElement();
  }

  if (fileHashes !== undefined && fileHashes.size > 0) {
    writeFileHashes(w, fileHashes);
  }

  writeInfo(w, pkg.info);

  if (pkg.rounds.length > 0) {
    w.startElement('rounds');
    for (const round of pkg.rounds) writeRound(w, round);
    w.endElement();
  }

  w.endElement();
  return w.toBytes();
}

/** GlobalData `<Authors>` block — capitalized names, empty fields self-close. */
function writeGlobalAuthors(w: XmlWriter, authors: AuthorInfo[]): void {
  w.startElement('Authors');

  for (const author of authors) {
    w.startElement('Author');
    w.attribute('id', author.id);
    w.elementString('Name', author.name ?? '');
    w.elementString('SecondName', author.secondName ?? '');
    w.elementString('Surname', author.surname ?? '');
    w.elementString('Country', author.country ?? '');
    w.elementString('City', author.city ?? '');
    w.endElement();
  }

  w.endElement();
}

/** GlobalData `<Sources>` block. */
function writeGlobalSources(w: XmlWriter, sources: SourceInfo[]): void {
  w.startElement('Sources');

  for (const source of sources) {
    w.startElement('Source');
    w.attribute('id', source.id);
    w.elementString('Author', source.author ?? '');
    w.elementString('Title', source.title ?? '');
    w.elementString('Year', String(source.year));
    w.elementString('Publish', source.publish ?? '');
    w.elementString('City', source.city ?? '');
    w.endElement();
  }

  w.endElement();
}

/** `<files>` — sorted ordinally by key (FileHashInfoList.WriteXml). */
function writeFileHashes(w: XmlWriter, fileHashes: FileHashes): void {
  w.startElement('files');

  // JS default string comparison is by UTF-16 code unit — same as StringComparer.Ordinal
  for (const key of [...fileHashes.keys()].sort()) {
    w.startElement('file');
    w.attribute('name', key);
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- key from fileHashes.keys()
    w.attribute('hash', fileHashes.get(key)!);
    w.endElement();
  }

  w.endElement();
}

/** `<info>` — written only when non-empty (InfoSerializer.WriteXml). */
function writeInfo(w: XmlWriter, info: Info): void {
  const anyComments = info.comments.length > 0;
  const anyShowman = info.showmanComments !== undefined && info.showmanComments.length > 0;

  if (info.authors.length === 0 && info.sources.length === 0 && !anyComments && !anyShowman) {
    return;
  }

  w.startElement('info');

  if (info.authors.length > 0) {
    w.startElement('authors');
    for (const author of info.authors) w.elementString('author', author);
    w.endElement();
  }

  if (info.sources.length > 0) {
    w.startElement('sources');
    for (const source of info.sources) w.elementString('source', source);
    w.endElement();
  }

  if (anyComments) w.elementString('comments', info.comments);
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- anyShowman implies defined
  if (anyShowman) w.elementString('showmanComments', info.showmanComments!);

  w.endElement();
}

function writeRound(w: XmlWriter, round: Round): void {
  w.startElement('round');
  w.attribute('name', round.name);
  if (round.type !== RoundTypes.Standart) w.attribute('type', round.type);
  writeInfo(w, round.info);

  if (round.themes.length > 0) {
    w.startElement('themes');
    for (const theme of round.themes) writeTheme(w, theme);
    w.endElement();
  }

  w.endElement();
}

function writeTheme(w: XmlWriter, theme: Theme): void {
  w.startElement('theme');
  w.attribute('name', theme.name);
  writeInfo(w, theme.info);

  if (theme.questions.length > 0) {
    w.startElement('questions');
    for (const question of theme.questions) writeQuestion(w, question);
    w.endElement();
  }

  w.endElement();
}

function writeQuestion(w: XmlWriter, question: Question): void {
  w.startElement('question');
  w.attribute('price', String(question.price));
  if (question.typeName !== '') w.attribute('type', question.typeName);

  writeInfo(w, question.info);

  if (question.script !== undefined) {
    w.startElement('script');
    writeScript(w, question.script);
    w.endElement();
  }

  // Question.cs:244-249 — params is written unconditionally, even when empty
  w.startElement('params');
  writeParameters(w, question.parameters);
  w.endElement();

  w.startElement('right');
  for (const answer of question.right) w.elementString('answer', answer);
  w.endElement();

  if (question.wrong.length > 0) {
    w.startElement('wrong');
    for (const answer of question.wrong) w.elementString('answer', answer);
    w.endElement();
  }

  w.endElement();
}

function writeScript(w: XmlWriter, script: Script): void {
  for (const step of script.steps) {
    w.startElement('step');
    if (step.type !== 'showContent') w.attribute('type', step.type);
    writeParameters(w, step.parameters);
    w.endElement();
  }
}

/** Insertion order of the map is the serialization order — never sort. */
function writeParameters(w: XmlWriter, parameters: StepParameters): void {
  for (const [name, param] of parameters) {
    w.startElement('param');
    w.attribute('name', name);

    if (param.type !== 'simple') w.attribute('type', param.type);

    if (param.isRef) {
      w.attribute('isRef', formatBoolean(true));
      w.text(param.simpleValue);
    } else if (param.type === 'content') {
      for (const item of param.contentValue ?? []) writeContentItem(w, item);
    } else if (param.type === 'group') {
      if (param.groupValue !== undefined) writeParameters(w, param.groupValue);
    } else if (param.type === 'numberSet') {
      if (param.numberSetValue !== undefined) {
        w.startElement('numberSet');
        w.attribute('minimum', String(param.numberSetValue.minimum));
        w.attribute('maximum', String(param.numberSetValue.maximum));
        w.attribute('step', String(param.numberSetValue.step));
        w.endElement();
      }
    } else {
      w.text(param.simpleValue);
    }

    w.endElement();
  }
}

function writeContentItem(w: XmlWriter, item: ContentItem): void {
  w.startElement('item');

  if (item.type !== ContentTypes.Text) w.attribute('type', item.type);
  if (item.isRef) w.attribute('isRef', formatBoolean(true));

  // ContentItem.cs:234-241 — explicit non-default placement is written;
  // audio always writes its default ("background") even when not set
  if (item.placement !== undefined && item.placement !== defaultPlacement(item.type)) {
    w.attribute('placement', item.placement);
  } else if (item.type === ContentTypes.Audio) {
    w.attribute('placement', defaultPlacement(item.type));
  }

  if (item.durationSeconds !== 0) w.attribute('duration', formatDuration(item.durationSeconds));
  if (!item.waitForFinish) w.attribute('waitForFinish', formatBoolean(false));

  w.text(item.value);
  w.endElement();
}
