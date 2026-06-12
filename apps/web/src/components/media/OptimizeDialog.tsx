/**
 * One-click "Optimize package": scans with the shared core predicate, shows
 * the candidates, runs the injected browser executors one file at a time with
 * per-file progress and cancel, then applies everything as a single
 * replaceMediaFiles commit and reports the savings. Cancelling applies nothing.
 */
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isFfmpegLoaded } from '../../media/ffmpeg.js';
import { createBrowserExecutors } from '../../media/executors.js';
import {
  runOptimization,
  scanOptimizeCandidates,
  type OptimizeProgress,
  type OptimizeReport,
} from '../../media/optimize.js';
import { useEditor } from '../../state/store.js';
import { formatBytes } from '../../util/format.js';

type Phase = 'idle' | 'running' | 'done';

export function OptimizeDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const replaceMediaFiles = useEditor((s) => s.replaceMediaFiles);

  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<OptimizeProgress | null>(null);
  const [report, setReport] = useState<OptimizeReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // the scan is cheap (sizes come from zip metadata) and the doc is frozen
  // while the modal is open
  const candidates = useMemo(() => (doc === null ? [] : scanOptimizeCandidates(doc)), [doc]);
  const wasmNeeded = candidates.some(
    (c) => c.collection !== 'Images' || c.name.toLowerCase().endsWith('.gif'),
  );

  const start = async (): Promise<void> => {
    if (doc === null) return;
    setPhase('running');
    setError(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await runOptimization(doc, createBrowserExecutors(controller.signal), {
        onProgress: setProgress,
        signal: controller.signal,
      });
      replaceMediaFiles(result.replacements);
      setReport(result);
      setPhase('done');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        onClose(); // cancelled: nothing applied
      } else {
        setError(err instanceof Error ? err.message : String(err));
        setPhase('idle');
      }
    } finally {
      abortRef.current = null;
    }
  };

  const totalSaved =
    report === null ? 0 : report.converted.reduce((sum, c) => sum + (c.before - c.after), 0);

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={phase === 'running' ? undefined : onClose}
    >
      <div
        className="flex max-h-full w-full max-w-xl flex-col overflow-y-auto rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <h2 className="mb-4">{t('optimizeDlg.heading')}</h2>

        {phase === 'idle' && candidates.length === 0 && (
          <p className="muted mb-4">{t('optimizeDlg.nothingToDo')}</p>
        )}

        {phase === 'idle' && candidates.length > 0 && (
          <>
            <p className="mb-2 text-sm">
              {t('optimizeDlg.candidates', { count: candidates.length })}
            </p>
            <table className="mb-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-400 uppercase">
                  <th className="pb-1 font-medium">{t('media.name')}</th>
                  <th className="pb-1 font-medium">{t('media.size')}</th>
                  <th className="pb-1 font-medium">{t('optimizeDlg.target')}</th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => (
                  <tr
                    key={`${c.collection}/${c.name}`}
                    className="border-t border-slate-100 dark:border-slate-800"
                  >
                    <td className="max-w-0 truncate py-1 pr-2" title={`${c.collection}/${c.name}`}>
                      {c.collection}/{c.name}
                    </td>
                    <td className="py-1 pr-2 text-slate-500">{formatBytes(c.size, t)}</td>
                    <td className="py-1 text-slate-500">{c.targetExt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {wasmNeeded && !isFfmpegLoaded() && (
              <p className="muted mb-3 text-sm">{t('trim.ffmpegHint')}</p>
            )}
          </>
        )}

        {phase === 'running' && (
          <div className="mb-3">
            <p className="mb-2 text-sm">
              {progress === null
                ? t('optimizeDlg.starting')
                : t('optimizeDlg.processing', {
                    index: progress.index + 1,
                    total: progress.total,
                    name: `${progress.collection}/${progress.name}`,
                  })}
            </p>
            <progress className="w-full" value={progress?.ratio ?? 0} max={1} />
          </div>
        )}

        {phase === 'done' && report !== null && (
          <div className="mb-3">
            {report.converted.length === 0 && report.failed.length === 0 ? (
              <p className="muted">{t('optimizeDlg.nothingToDo')}</p>
            ) : (
              <>
                <ul className="mb-2 space-y-1 text-sm">
                  {report.converted.map((c) => (
                    <li key={`${c.collection}/${c.name}`}>
                      {c.collection}/{c.name} → {c.newName}:{' '}
                      <span className="text-slate-500">
                        {formatBytes(c.before, t)} → {formatBytes(c.after, t)}
                      </span>
                    </li>
                  ))}
                  {report.failed.map((f) => (
                    <li
                      key={`${f.collection}/${f.name}`}
                      className="text-amber-600 dark:text-amber-400"
                    >
                      {f.collection}/{f.name}:{' '}
                      {f.reason === 'cap'
                        ? t('optimizeDlg.failedCap')
                        : t('optimizeDlg.failedError')}
                    </li>
                  ))}
                </ul>
                {report.converted.length > 0 && (
                  <p className="text-sm font-medium">
                    {t('optimizeDlg.totalSaved', { size: formatBytes(totalSaved, t) })}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {error !== null && (
          <p className="mb-3 text-sm text-red-600 dark:text-red-400">
            {t('optimizeDlg.failed', { message: error })}
          </p>
        )}

        <div className="mt-2 flex justify-end gap-2">
          {phase === 'running' ? (
            <button
              type="button"
              className="ghost-button"
              onClick={() => {
                abortRef.current?.abort();
              }}
            >
              {t('common.cancel')}
            </button>
          ) : (
            <button type="button" className="ghost-button" onClick={onClose}>
              {phase === 'done' ? t('optimizeDlg.close') : t('common.cancel')}
            </button>
          )}
          {phase === 'idle' && candidates.length > 0 && (
            <button type="button" className="primary-button" onClick={() => void start()}>
              {t('optimizeDlg.start')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
