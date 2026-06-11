/**
 * Counts how many times each media file is referenced across the package
 * (question/answer content items with isRef, nested group params, and the logo).
 * Keyed `Collection/fileName`, matching the validate/stats convention.
 */
import {
  collectionNameForContentType,
  type SiqPackage,
  type StepParameters,
} from '@siquesterplus/core';

export type UsageMap = Map<string, number>;

export function countMediaUsage(pkg: SiqPackage): UsageMap {
  const usage: UsageMap = new Map();

  const bump = (collection: string, name: string): void => {
    const k = `${collection}/${name}`;
    usage.set(k, (usage.get(k) ?? 0) + 1);
  };

  const logo = pkg.logo.startsWith('@') ? pkg.logo.slice(1) : pkg.logo;
  if (logo !== '') bump('Images', logo);

  for (const round of pkg.rounds) {
    for (const theme of round.themes) {
      for (const question of theme.questions) {
        scanParams(question.parameters, bump);
        for (const step of question.script?.steps ?? []) {
          scanParams(step.parameters, bump);
        }
      }
    }
  }

  return usage;
}

function scanParams(
  params: StepParameters,
  bump: (collection: string, name: string) => void,
): void {
  for (const param of params.values()) {
    for (const item of param.contentValue ?? []) {
      if (!item.isRef) continue;
      const collection = collectionNameForContentType(item.type);
      if (collection !== undefined) bump(collection, item.value);
    }
    if (param.groupValue !== undefined) {
      scanParams(param.groupValue, bump);
    }
  }
}
