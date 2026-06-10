/**
 * Package-level v4 → v5 upgrade (Package.Upgrade, Package.cs:366-386) and the
 * legacy `Texts/` merge (SIDocument.Upgrade, SIDocument.cs:335-355).
 */

import type { AuthorInfo, SiqPackage, SourceInfo } from '../model/types.js';
import { upgradeQuestion } from './upgradeQuestion.js';

/** Upgrades every question and bumps the version. Returns true when work was done. */
export function upgradePackage(pkg: SiqPackage): boolean {
  if (pkg.version >= 5) {
    return false;
  }

  for (const round of pkg.rounds) {
    for (const theme of round.themes) {
      for (const question of theme.questions) {
        upgradeQuestion(question);
      }
    }
  }

  pkg.version = 5;
  return true;
}

/** Merges legacy `Texts/authors.xml` + `Texts/sources.xml` lists into `<global>`. */
export function mergeTextsIntoGlobal(
  pkg: SiqPackage,
  authors: AuthorInfo[],
  sources: SourceInfo[],
): void {
  pkg.global.authors.push(...authors);
  pkg.global.sources.push(...sources);
}
