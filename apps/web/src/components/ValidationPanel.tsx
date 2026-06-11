/**
 * Lists semantic validation issues (core `validatePackage`): broken/orphaned
 * media, missing answers, limit overruns, quality-control violations. Clicking
 * an issue jumps to the offending question when its path points at one.
 */
import { validatePackage, type ValidationIssue } from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import type { Selection } from '../state/selection.js';
import { useEditor } from '../state/store.js';

const QUESTION_PATH = /rounds\[(\d+)]\.themes\[(\d+)]\.questions\[(\d+)]/;

function selectionForPath(path: string): Selection | null {
  const match = QUESTION_PATH.exec(path);
  if (match === null) return null;
  return {
    kind: 'question',
    round: Number(match[1]),
    theme: Number(match[2]),
    question: Number(match[3]),
  };
}

export function ValidationPanel() {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const select = useEditor((s) => s.select);
  if (doc === null) return null;

  const issues = validatePackage(doc);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.length - errors;

  return (
    <div className="editor">
      <h2>{t('validation.heading')}</h2>
      {issues.length === 0 ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          ✓ {t('validation.none')}
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-500">
            {t('validation.summary', {
              errors: t('validation.errors', { count: errors }),
              warnings: t('validation.warnings', { count: warnings }),
            })}
          </p>
          <ul className="flex flex-col gap-2">
            {issues.map((issue, index) => (
              <IssueRow
                key={index}
                issue={issue}
                onSelect={() => {
                  const target = selectionForPath(issue.path);
                  if (target !== null) select(target);
                }}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function IssueRow({ issue, onSelect }: { issue: ValidationIssue; onSelect: () => void }) {
  const { t } = useTranslation();
  const isError = issue.severity === 'error';
  const navigable = QUESTION_PATH.test(issue.path);

  return (
    <li
      className={`rounded-md border p-3 text-sm ${
        isError
          ? 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'
          : 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30'
      } ${navigable ? 'cursor-pointer' : ''}`}
      onClick={navigable ? onSelect : undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold uppercase ${
            isError ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
          }`}
        >
          {isError ? t('validation.severityError') : t('validation.severityWarning')}
        </span>
        <span className="font-mono text-xs text-slate-400">{issue.path}</span>
      </div>
      <p className="mt-1 text-slate-700 dark:text-slate-200">{issue.message}</p>
    </li>
  );
}
