/**
 * v4 → v5 question upgrade — exact port of `Question.Upgrade`
 * (Question.cs:303-441; rules codified in siq-format.md §5).
 */

import { defaultPlacement } from '../model/factory.js';
import { parseNumberSet } from '../model/numberSet.js';
import type { ContentItem, NumberSet, StepParameter } from '../model/types.js';
import { extractLink, isAtomLink, type Atom, type LegacyQuestion } from './legacy.js';

function simpleParameter(value: string): StepParameter {
  return { type: 'simple', isRef: false, simpleValue: value };
}

function numberSetParameter(value: NumberSet): StepParameter {
  return { type: 'numberSet', isRef: false, simpleValue: '', numberSetValue: value };
}

function clearLegacy(question: LegacyQuestion): void {
  delete question.legacyTypeName;
  delete question.legacyTypeParams;
  delete question.scenario;
}

export function upgradeQuestion(question: LegacyQuestion): void {
  // a price of -1 marks an empty question: reset it (Question.cs:305-311)
  if (question.price === -1) {
    question.typeName = '';
    clearLegacy(question);
    return;
  }

  // a v4 question without a <type> element is "simple" (QuestionType ctor)
  const legacyType = question.legacyTypeName ?? 'simple';
  const legacyParams = question.legacyTypeParams ?? new Map<string, string>();

  switch (legacyType) {
    case 'auction':
      question.typeName = 'stake';
      break;

    case 'sponsored':
      question.typeName = 'noRisk';
      break;

    case 'cat':
    case 'bagcat': {
      const theme = legacyParams.get('theme') ?? '';
      const cost = legacyParams.get('cost') ?? '';
      const knows = legacyType === 'bagcat' ? (legacyParams.get('knows') ?? 'after') : 'after';
      const canGiveSelf = legacyType === 'bagcat' ? (legacyParams.get('self') ?? 'false') : 'false';
      const selectionMode = canGiveSelf === 'true' ? 'any' : 'exceptCurrent';
      const numberSet = parseNumberSet(cost) ?? { minimum: 0, maximum: 0, step: 0 };

      if (knows === 'never') {
        question.typeName = 'secretNoQuestion';
        question.parameters.set('price', numberSetParameter(numberSet));
        question.parameters.set('selectionMode', simpleParameter(selectionMode));
        clearLegacy(question);
        return; // no question content for secretNoQuestion (Question.cs:349-362)
      }

      question.typeName = knows === 'before' ? 'secretPublicPrice' : 'secret';
      question.parameters.set('theme', simpleParameter(theme));
      question.parameters.set('price', numberSetParameter(numberSet));
      question.parameters.set('selectionMode', simpleParameter(selectionMode));
      break;
    }

    case 'simple':
      question.typeName = '';
      break;

    default:
      // unknown custom type keeps its name; its params become simple parameters
      question.typeName = legacyType;

      for (const [name, value] of legacyParams) {
        question.parameters.set(name, simpleParameter(value));
      }
      break;
  }

  // scenario atoms → question/answer content, split at the first marker
  let content: ContentItem[] = [];
  question.parameters.set('question', {
    type: 'content',
    isRef: false,
    simpleValue: '',
    contentValue: content,
  });

  let usedMarker = false;

  for (const atom of question.scenario ?? []) {
    if (atom.type === 'marker') {
      if (!usedMarker) {
        usedMarker = true;
        content = [];
      }
      continue;
    }

    content.push(atomToContentItem(atom));
  }

  if (usedMarker && content.length > 0) {
    question.parameters.set('answer', {
      type: 'content',
      isRef: false,
      simpleValue: '',
      contentValue: content,
    });
  }

  clearLegacy(question);
}

/** Core/AtomTypes mapping (Question.cs:443-457). */
function atomToContentItem(atom: Atom): ContentItem {
  const type = atom.type === 'say' ? 'text' : atom.type === 'voice' ? 'audio' : atom.type;
  const placement =
    atom.type === 'say' ? 'replic' : atom.type === 'voice' ? 'background' : 'screen';
  const isRef = isAtomLink(atom.text);

  const item: ContentItem = {
    type,
    value: isRef ? extractLink(atom.text) : atom.text,
    isRef,
    durationSeconds: atom.time !== -1 ? atom.time : 0,
    waitForFinish: atom.time !== -1,
  };

  // C# sets Placement explicitly; we store it only when it differs from the
  // type default, which serializes identically (siq-format.md §3.4)
  if (placement !== defaultPlacement(type)) {
    item.placement = placement;
  }

  return item;
}
