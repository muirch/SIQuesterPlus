/**
 * Lossless plain-data view of a package for `siq export`. Maps become arrays
 * of named entries (parameter order is meaningful and names are arbitrary —
 * plain objects would reorder numeric-looking keys). One-way by design: the
 * authoritative format stays content.xml.
 */

import {
  listFiles,
  MEDIA_COLLECTIONS,
  mediaFileSize,
  type Info,
  type SiqDocument,
  type StepParameter,
  type StepParameters,
} from '@siquesterplus/core';

interface JsonInfo {
  authors: string[];
  sources: string[];
  comments: string;
  showmanComments?: string;
}

interface JsonParameter {
  name: string;
  type: string;
  isRef?: boolean;
  value?: string;
  items?: JsonContentItem[];
  group?: JsonParameter[];
  numberSet?: { minimum: number; maximum: number; step: number };
}

interface JsonContentItem {
  type: string;
  value: string;
  isRef: boolean;
  placement?: string;
  durationSeconds: number;
  waitForFinish: boolean;
}

export function serializePackage(doc: SiqDocument): Record<string, unknown> {
  const pkg = doc.package;

  return {
    name: pkg.name,
    version: pkg.version,
    id: pkg.id,
    restriction: pkg.restriction,
    date: pkg.date,
    publisher: pkg.publisher,
    contactUri: pkg.contactUri,
    difficulty: pkg.difficulty,
    logo: pkg.logo,
    language: pkg.language,
    qualityControl: pkg.hasQualityControl,
    tags: pkg.tags,
    info: serializeInfo(pkg.info),
    global: pkg.global,
    rounds: pkg.rounds.map((round) => ({
      name: round.name,
      type: round.type,
      info: serializeInfo(round.info),
      themes: round.themes.map((theme) => ({
        name: theme.name,
        info: serializeInfo(theme.info),
        questions: theme.questions.map((question) => ({
          price: question.price,
          type: question.typeName,
          info: serializeInfo(question.info),
          ...(question.script === undefined
            ? {}
            : {
                script: question.script.steps.map((step) => ({
                  type: step.type,
                  params: serializeParameters(step.parameters),
                })),
              }),
          params: serializeParameters(question.parameters),
          right: question.right,
          wrong: question.wrong,
        })),
      })),
    })),
    media: Object.fromEntries(
      MEDIA_COLLECTIONS.map((collection) => [
        collection,
        listFiles(doc, collection).map((name) => ({
          name,
          size: mediaFileSize(doc, collection, name) ?? null,
          hash: doc.fileHashes.get(`${collection}/${name}`) ?? null,
        })),
      ]),
    ),
  };
}

function serializeInfo(info: Info): JsonInfo {
  return {
    authors: info.authors,
    sources: info.sources,
    comments: info.comments,
    ...(info.showmanComments === undefined ? {} : { showmanComments: info.showmanComments }),
  };
}

function serializeParameters(parameters: StepParameters): JsonParameter[] {
  return [...parameters.entries()].map(([name, param]) => serializeParameter(name, param));
}

function serializeParameter(name: string, param: StepParameter): JsonParameter {
  const out: JsonParameter = { name, type: param.type };

  if (param.isRef) {
    out.isRef = true;
  }

  if (param.contentValue !== undefined) {
    out.items = param.contentValue.map((item) => ({
      type: item.type,
      value: item.value,
      isRef: item.isRef,
      ...(item.placement === undefined ? {} : { placement: item.placement }),
      durationSeconds: item.durationSeconds,
      waitForFinish: item.waitForFinish,
    }));
  } else if (param.groupValue !== undefined) {
    out.group = serializeParameters(param.groupValue);
  } else if (param.numberSetValue !== undefined) {
    out.numberSet = param.numberSetValue;
  } else {
    out.value = param.simpleValue;
  }

  return out;
}
