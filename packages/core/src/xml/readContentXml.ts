/**
 * content.xml parser — saxes-based port of the C# `ReadXml` state machines
 * (Package.cs:224-361, Round.cs, Theme.cs, Question.cs:97-222, StepParameters.cs,
 * StepParameter.cs:181-301, ContentItem.cs:188-217, InfoSerializer.cs:20-75,
 * GlobalData.cs, FileHashInfoList.cs).
 *
 * Read tolerance (the XSD is `xs:all`): any child order is accepted, unknown
 * elements are skipped, booleans parse case-insensitively, and parse failures
 * fall back exactly like `TryParse` (`0` for ints, `false` for bools).
 */

import { SaxesParser, type SaxesTagNS } from 'saxes';

import { defaultPlacement } from '../model/factory.js';
import { parseInt32 } from '../model/numberSet.js';
import type {
  AuthorInfo,
  ContentItem,
  FileHashes,
  GlobalData,
  Info,
  Round,
  SiqPackage,
  SourceInfo,
  Step,
  StepParameter,
  StepParameters,
  Theme,
} from '../model/types.js';
import { createAuthorInfo, createInfo, createPackage, createSourceInfo } from '../model/factory.js';
import { upgradePackage } from '../upgrade/upgradePackage.js';
import { type Atom, type LegacyQuestion } from '../upgrade/legacy.js';
import { parseDuration } from './duration.js';

/** Thrown when `version` exceeds the maximum supported version (5). */
export class UnsupportedPackageVersionError extends Error {
  constructor(readonly version: number) {
    super(`Unsupported package version ${String(version)}; maximum supported version is 5`);
    this.name = 'UnsupportedPackageVersionError';
  }
}

export interface ReadContentXmlResult {
  package: SiqPackage;
  fileHashes: FileHashes;
}

export interface ReadContentXmlOptions {
  /** Apply the v4→v5 question upgrade when version < 5 (default true, as in C#). */
  upgrade?: boolean;
}

const PACKAGE_KNOWN_ATTRS = new Set([
  'name',
  'version',
  'id',
  'restriction',
  'date',
  'publisher',
  'contactUri',
  'difficulty',
  'logo',
  'language',
]);

/** `bool.TryParse` port: case-insensitive, trimmed; failure → false (the out default). */
function parseBoolOrFalse(value: string): boolean {
  return value.trim().toLowerCase() === 'true';
}

type Attrs = Record<string, string>;

function attrsOf(tag: SaxesTagNS): Attrs {
  const result: Attrs = {};

  for (const [key, attr] of Object.entries(tag.attributes)) {
    result[key] = attr.value;
  }

  return result;
}

/**
 * A parse frame for one open element. `onOpen` returns the child frame, or
 * undefined to skip the child's whole subtree.
 */
interface Frame {
  onOpen?(local: string, attrs: Attrs, selfClosing: boolean): Frame | undefined;
  onText?(text: string): void;
  onClose?(): void;
}

/** Captures the element's text content and hands it to `done` on close. */
function leaf(done: (text: string) => void): Frame {
  let text = '';
  return {
    onText(t) {
      text += t;
    },
    onClose() {
      done(text);
    },
  };
}

function infoFrame(info: Info): Frame {
  const container: Frame = {
    onOpen: (local) => {
      switch (local) {
        case 'authors':
        case 'sources':
          return container;
        case 'author':
          return leaf((t) => info.authors.push(t));
        case 'source':
          return leaf((t) => info.sources.push(t));
        case 'comments':
          return leaf((t) => (info.comments = t));
        case 'showmanComments':
          return leaf((t) => (info.showmanComments = t));
        default:
          return undefined;
      }
    },
  };

  return container;
}

function globalFrame(global: GlobalData): Frame {
  return {
    onOpen: (local) => {
      if (local === 'Authors') {
        return {
          onOpen: (child, attrs) => {
            if (child !== 'Author') return undefined;
            const author = createAuthorInfo(attrs.id ?? '');
            global.authors.push(author);
            return globalAuthorFrame(author);
          },
        };
      }

      if (local === 'Sources') {
        return {
          onOpen: (child, attrs) => {
            if (child !== 'Source') return undefined;
            const source = createSourceInfo(attrs.id ?? '');
            global.sources.push(source);
            return globalSourceFrame(source);
          },
        };
      }

      return undefined;
    },
  };
}

function globalAuthorFrame(author: AuthorInfo): Frame {
  return {
    onOpen: (local) => {
      switch (local) {
        case 'Name':
          return leaf((t) => (author.name = t));
        case 'SecondName':
          return leaf((t) => (author.secondName = t));
        case 'Surname':
          return leaf((t) => (author.surname = t));
        case 'Country':
          return leaf((t) => (author.country = t));
        case 'City':
          return leaf((t) => (author.city = t));
        default:
          return undefined;
      }
    },
  };
}

function globalSourceFrame(source: SourceInfo): Frame {
  return {
    onOpen: (local) => {
      switch (local) {
        case 'Author':
          return leaf((t) => (source.author = t));
        case 'Title':
          return leaf((t) => (source.title = t));
        case 'Year':
          return leaf((t) => (source.year = parseInt32(t) ?? 0));
        case 'Publish':
          return leaf((t) => (source.publish = t));
        case 'City':
          return leaf((t) => (source.city = t));
        default:
          return undefined;
      }
    },
  };
}

function contentItemFrame(items: ContentItem[], attrs: Attrs): Frame {
  const item: ContentItem = {
    type: attrs.type ?? 'text',
    value: '',
    isRef: attrs.isRef === undefined ? false : parseBoolOrFalse(attrs.isRef),
    durationSeconds: attrs.duration === undefined ? 0 : (parseDuration(attrs.duration) ?? 0),
    waitForFinish: attrs.waitForFinish === undefined ? true : parseBoolOrFalse(attrs.waitForFinish),
  };

  // store the placement only when it differs from the type default; the writer
  // re-derives the default (ContentItem.Placement semantics, see siq-format.md §3.4)
  const placement = attrs.placement;

  if (placement !== undefined && placement !== defaultPlacement(item.type)) {
    item.placement = placement;
  }

  items.push(item);
  return leaf((t) => (item.value = t));
}

/** `<param>` body for all four parameter types; empty `<param />` was skipped upstream. */
function parameterFrame(param: StepParameter): Frame {
  if (param.isRef || param.type === 'simple') {
    return leaf((t) => (param.simpleValue = t));
  }

  if (param.type === 'content') {
    param.contentValue = [];
    const items = param.contentValue;
    return {
      onOpen: (local, attrs) => (local === 'item' ? contentItemFrame(items, attrs) : undefined),
    };
  }

  if (param.type === 'group') {
    param.groupValue = new Map();
    return parametersFrame(param.groupValue);
  }

  if (param.type === 'numberSet') {
    param.numberSetValue = { minimum: 0, maximum: 0, step: 0 };
    const target = param.numberSetValue;
    return {
      onOpen: (local, attrs) => {
        if (local === 'numberSet') {
          target.minimum = parseInt32(attrs.minimum) ?? 0;
          target.maximum = parseInt32(attrs.maximum) ?? 0;
          target.step = parseInt32(attrs.step) ?? 0;
        }
        return undefined;
      },
    };
  }

  // unknown parameter type: read the text value like C# ReadValue
  return leaf((t) => (param.simpleValue = t));
}

/** Reads `<param>` children into a parameters map (StepParameters.ReadXml). */
function parametersFrame(parameters: StepParameters): Frame {
  return {
    onOpen: (local, attrs, selfClosing) => {
      if (local !== 'param' || selfClosing) {
        return undefined; // empty <param /> elements are skipped on read
      }

      const param: StepParameter = {
        type: attrs.type ?? 'simple',
        isRef: attrs.isRef === undefined ? false : parseBoolOrFalse(attrs.isRef),
        simpleValue: '',
      };

      parameters.set(attrs.name ?? '', param);
      return parameterFrame(param);
    },
  };
}

function questionFrame(question: LegacyQuestion): Frame {
  // answers before an explicit <right>/<wrong> marker are right (Question.cs:107)
  let currentAnswers = question.right;

  const frame: Frame = {
    onOpen: (local, attrs, selfClosing) => {
      switch (local) {
        case 'info':
          return infoFrame(question.info);
        case 'script': {
          question.script = { steps: [] };
          const steps = question.script.steps;
          return {
            onOpen: (child, childAttrs) => {
              if (child !== 'step') return undefined;
              const step: Step = { type: childAttrs.type ?? 'showContent', parameters: new Map() };
              steps.push(step);
              return parametersFrame(step.parameters);
            },
          };
        }
        case 'params':
          return parametersFrame(question.parameters);
        case 'right':
          currentAnswers = question.right;
          return frame;
        case 'wrong':
          currentAnswers = question.wrong;
          return frame;
        case 'answer':
          return leaf((t) => currentAnswers.push(t));
        case 'type': {
          // legacy v4 type element; its params land in legacyTypeParams
          question.legacyTypeName = attrs.name ?? '';
          return frame;
        }
        case 'param': {
          // legacy v4 type param (child of <type>, or stray under <question>)
          if (selfClosing) return undefined;
          const name = attrs.name ?? '';
          question.legacyTypeParams ??= new Map();
          const params = question.legacyTypeParams;
          // first occurrence wins, like the C# QuestionType indexer
          return leaf((t) => {
            if (!params.has(name)) params.set(name, t);
          });
        }
        case 'scenario':
          return frame;
        case 'atom': {
          const atom: Atom = {
            type: attrs.type ?? 'text',
            time: parseInt32(attrs.time) ?? 0,
            text: '',
          };
          question.scenario ??= [];
          question.scenario.push(atom);
          return leaf((t) => (atom.text = t));
        }
        default:
          return undefined;
      }
    },
  };

  return frame;
}

function themeFrame(theme: Theme): Frame {
  const container: Frame = {
    onOpen: (local, attrs) => {
      switch (local) {
        case 'info':
          return infoFrame(theme.info);
        case 'questions':
          return container;
        case 'question': {
          const question: LegacyQuestion = {
            price: parseInt32(attrs.price) ?? 0,
            typeName: attrs.type ?? '',
            info: createInfo(),
            parameters: new Map(),
            right: [],
            wrong: [],
          };
          // note: the Right.Add("") fallback in Question.cs:218-221 is dead code —
          // the </question> handler returns first — so zero right answers survive
          theme.questions.push(question);
          return questionFrame(question);
        }
        default:
          return undefined;
      }
    },
  };

  return container;
}

function roundFrame(round: Round): Frame {
  const container: Frame = {
    onOpen: (local, attrs) => {
      switch (local) {
        case 'info':
          return infoFrame(round.info);
        case 'themes':
          return container;
        case 'theme': {
          const theme: Theme = { name: attrs.name ?? '', info: createInfo(), questions: [] };
          round.themes.push(theme);
          return themeFrame(theme);
        }
        default:
          return undefined;
      }
    },
  };

  return container;
}

function packageFrame(pkg: SiqPackage, fileHashes: FileHashes): Frame {
  const container: Frame = {
    onOpen: (local, attrs) => {
      switch (local) {
        case 'tags':
          return container;
        case 'tag':
          return leaf((t) => pkg.tags.push(t));
        case 'info':
          return infoFrame(pkg.info);
        case 'global':
          return globalFrame(pkg.global);
        case 'files':
          return {
            onOpen: (child, childAttrs) => {
              if (child === 'file') {
                fileHashes.set(childAttrs.name ?? '', childAttrs.hash ?? '');
              }
              return undefined;
            },
          };
        case 'rounds':
          return container;
        case 'round': {
          const round: Round = {
            name: attrs.name ?? '',
            type: attrs.type ?? 'standart',
            info: createInfo(),
            themes: [],
          };
          pkg.rounds.push(round);
          return roundFrame(round);
        }
        default:
          return undefined;
      }
    },
  };

  return container;
}

/** Swallows a whole unknown subtree. */
const SKIP_FRAME: Frame = {};

/**
 * Parses content.xml. Mirrors `SIDocument.LoadXml`: locates the `package`
 * element, reads it leniently, then applies the v4→v5 upgrade.
 */
export function readContentXml(
  source: Uint8Array | string,
  options: ReadContentXmlOptions = {},
): ReadContentXmlResult {
  const xml = typeof source === 'string' ? source : new TextDecoder().decode(source);

  let pkg: SiqPackage | undefined;
  const fileHashes: FileHashes = new Map();

  const parser = new SaxesParser({ xmlns: true });
  const stack: Frame[] = [];
  let error: Error | undefined;

  parser.on('error', (e) => {
    error ??= e;
  });

  parser.on('opentag', (tag: SaxesTagNS) => {
    const attrs = attrsOf(tag);

    if (stack.length === 0) {
      if (tag.local === 'package' && pkg === undefined) {
        pkg = readPackageAttributes(attrs);
        stack.push(packageFrame(pkg, fileHashes));
      } else {
        stack.push(SKIP_FRAME);
      }
      return;
    }

    const child = stack.at(-1)?.onOpen?.(tag.local, attrs, tag.isSelfClosing);
    stack.push(child ?? SKIP_FRAME);
  });

  parser.on('text', (text: string) => {
    stack[stack.length - 1]?.onText?.(text);
  });

  parser.on('closetag', () => {
    stack.pop()?.onClose?.();
  });

  parser.write(xml).close();

  if (error !== undefined) {
    throw error;
  }

  if (pkg === undefined) {
    throw new Error('content.xml contains no <package> element');
  }

  if (options.upgrade !== false) {
    upgradePackage(pkg);
  }

  return { package: pkg, fileHashes };
}

function readPackageAttributes(attrs: Attrs): SiqPackage {
  const pkg = createPackage(attrs.name ?? '');

  const versionString = attrs.version;

  if (versionString !== undefined) {
    const version = Number(versionString);

    if (!Number.isNaN(version) && versionString.trim() !== '') {
      if (version > 5) {
        throw new UnsupportedPackageVersionError(version);
      }

      pkg.version = version;
    }
  }

  pkg.id = attrs.id ?? '';
  pkg.restriction = attrs.restriction ?? '';
  pkg.date = attrs.date ?? '';
  pkg.publisher = attrs.publisher ?? '';
  pkg.contactUri = attrs.contactUri ?? '';
  pkg.logo = attrs.logo ?? '';
  pkg.language = attrs.language ?? '';

  if (attrs.difficulty !== undefined) {
    // int.TryParse semantics: failure leaves the out value 0
    pkg.difficulty = parseInt32(attrs.difficulty) ?? 0;
  }

  for (const [name, value] of Object.entries(attrs)) {
    if (!PACKAGE_KNOWN_ATTRS.has(name) && name !== 'xmlns' && !name.startsWith('xmlns:')) {
      pkg.unknownAttributes.set(name, value);
    }
  }

  return pkg;
}
