/**
 * Audio/video trim dialog: a wavesurfer waveform (ADR-016) with one draggable
 * region as the trim range (a <video> preview doubles as the media element for
 * Video), numeric start/end fields, selection playback, and Apply running the
 * ffmpeg.wasm ladder via trimMedia. The result goes through replaceMediaFiles,
 * so the extension change (→ .opus/.mp4) rewrites references atomically.
 */
import { getFileExtension, getFile, hasMediaFile, pickReplacementName } from '@siquesterplus/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin, { type Region } from 'wavesurfer.js/plugins/regions';

import { cancelAndReset, isFfmpegLoaded, transcode } from '../../media/ffmpeg.js';
import {
  clampTrimRange,
  trimMedia,
  type TranscodeFn,
  type TrimCollection,
  type TrimRange,
} from '../../media/trim.js';
import { useEditor } from '../../state/store.js';
import { formatBytes } from '../../util/format.js';
import { NumberField } from '../fields.js';

interface Props {
  collection: TrimCollection;
  name: string;
  onClose: () => void;
}

export function TrimDialog({ collection, name, onClose }: Props) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const replaceMediaFiles = useEditor((s) => s.replaceMediaFiles);

  const [source, setSource] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [range, setRange] = useState<TrimRange>({ start: 0, end: 0 });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [appliedSize, setAppliedSize] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const regionRef = useRef<Region | null>(null);
  const rangeRef = useRef(range);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    rangeRef.current = range;
  }, [range]);

  // load the file and keep an object URL for the media element
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    if (doc !== null) {
      void getFile(doc, collection, name).then(
        (blob) => {
          if (cancelled || blob === null) return;
          objectUrl = URL.createObjectURL(blob);
          setSource(blob);
          setUrl(objectUrl);
        },
        () => undefined,
      );
    }
    return () => {
      cancelled = true;
      if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    };
    // the dialog instance is keyed by collection/name
    // (doc identity changes on every edit; the blob does not)
  }, [collection, name]);

  // build the waveform once the media URL exists
  useEffect(() => {
    const container = containerRef.current;
    if (url === null || container === null) return;

    const regions = RegionsPlugin.create();
    const ws = WaveSurfer.create({
      container,
      height: 96,
      waveColor: '#94a3b8',
      progressColor: '#0284c7',
      ...(collection === 'Video' && videoRef.current !== null
        ? { media: videoRef.current }
        : { url }),
    });
    ws.registerPlugin(regions);
    wsRef.current = ws;

    ws.on('decode', (total) => {
      setDuration(total);
      setRange({ start: 0, end: total });
      regionRef.current = regions.addRegion({
        start: 0,
        end: total,
        drag: true,
        resize: true,
        color: 'rgba(56, 189, 248, 0.25)',
      });
    });

    regions.on('region-updated', (region) => {
      setRange({ start: region.start, end: region.end });
    });

    // stop selection playback at the region's end
    ws.on('timeupdate', (time) => {
      if (ws.isPlaying() && time >= rangeRef.current.end) {
        ws.pause();
      }
    });

    return () => {
      regionRef.current = null;
      wsRef.current = null;
      ws.destroy();
    };
  }, [url, collection]);

  const commitRange = (next: TrimRange): void => {
    if (duration === null) return;
    const clamped = clampTrimRange(next, duration);
    setRange(clamped);
    regionRef.current?.setOptions({ start: clamped.start, end: clamped.end });
  };

  const playSelection = (): void => {
    const ws = wsRef.current;
    if (ws === null) return;
    ws.setTime(range.start);
    void ws.play();
  };

  const apply = async (): Promise<void> => {
    if (doc === null || source === null || duration === null) return;
    setBusy(true);
    setProgress(0);
    setError(null);
    wsRef.current?.pause();

    const controller = new AbortController();
    abortRef.current = controller;

    const transcodeFn: TranscodeFn = (input, inputExt, args, outputExt, onProgress) =>
      transcode({
        input,
        inputExt,
        args,
        outputExt,
        signal: controller.signal,
        ...(onProgress === undefined ? {} : { onProgress }),
      });

    try {
      const result = await trimMedia(
        transcodeFn,
        source,
        getFileExtension(name),
        collection,
        clampTrimRange(range, duration),
        setProgress,
      );
      const newName = pickReplacementName(name, result.ext, (candidate) =>
        hasMediaFile(doc, collection, candidate),
      );
      replaceMediaFiles([{ collection, oldName: name, newName, data: result.blob }]);

      if (result.fitsCap) {
        onClose();
      } else {
        // applied, but over the quality cap — keep the dialog to say so
        setAppliedSize(result.blob.size);
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? `${err.name}: ${err.message}` : String(err));
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  const cancelTranscode = (): void => {
    abortRef.current?.abort();
    cancelAndReset();
  };

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-full w-full max-w-3xl flex-col overflow-y-auto rounded-xl bg-white p-6 shadow-xl dark:bg-slate-900"
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <h2 className="mb-4">{t('trim.heading', { name })}</h2>

        {collection === 'Video' && (
          <video
            ref={videoRef}
            src={url ?? undefined}
            className="mb-3 max-h-[40vh] rounded bg-black"
            playsInline
          />
        )}

        <div ref={containerRef} className="mb-3 min-h-24 rounded bg-slate-100 dark:bg-slate-800" />

        <div className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumberField
            label={t('trim.start')}
            value={Number(range.start.toFixed(3))}
            min={0}
            {...(duration === null ? {} : { max: duration })}
            step={0.1}
            onCommit={(value) => {
              commitRange({ start: value, end: range.end });
            }}
          />
          <NumberField
            label={t('trim.end')}
            value={Number(range.end.toFixed(3))}
            min={0}
            {...(duration === null ? {} : { max: duration })}
            step={0.1}
            onCommit={(value) => {
              commitRange({ start: range.start, end: value });
            }}
          />
          <div className="field">
            <span className="field-label">{t('trim.selection')}</span>
            <span className="py-1 text-sm">
              {t('trim.selectionLength', { seconds: (range.end - range.start).toFixed(1) })}
            </span>
          </div>
        </div>

        <div className="mb-3 flex gap-2">
          <button
            type="button"
            className="ghost-button"
            disabled={duration === null || busy}
            onClick={playSelection}
          >
            {t('trim.playSelection')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={duration === null}
            onClick={() => {
              wsRef.current?.pause();
            }}
          >
            {t('trim.stop')}
          </button>
        </div>

        {!isFfmpegLoaded() && !busy && appliedSize === null && (
          <p className="muted mb-2 text-sm">{t('trim.ffmpegHint')}</p>
        )}
        {busy && (
          <div className="mb-2 flex items-center gap-2">
            <progress className="w-full" value={progress} max={1} />
            <span className="text-sm text-slate-500">{Math.round(progress * 100)}%</span>
          </div>
        )}
        {error !== null && (
          <div className="mb-2 text-sm text-red-600 dark:text-red-400">
            <p>{t('trim.failed')}</p>
            <p className="font-mono text-xs break-all opacity-80">{error}</p>
          </div>
        )}
        {appliedSize !== null && (
          <p className="mb-2 text-sm text-amber-600 dark:text-amber-400">
            {t('trim.capWarning', { size: formatBytes(appliedSize, t) })}
          </p>
        )}

        <div className="mt-2 flex justify-end gap-2">
          {busy ? (
            <button type="button" className="ghost-button" onClick={cancelTranscode}>
              {t('common.cancel')}
            </button>
          ) : (
            <button type="button" className="ghost-button" onClick={onClose}>
              {appliedSize === null ? t('common.cancel') : t('trim.close')}
            </button>
          )}
          <button
            type="button"
            className="primary-button"
            disabled={
              busy ||
              source === null ||
              duration === null ||
              appliedSize !== null ||
              range.end <= range.start
            }
            onClick={() => void apply()}
          >
            {t('trim.apply')}
          </button>
        </div>
      </div>
    </div>
  );
}
