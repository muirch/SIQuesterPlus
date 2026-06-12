/**
 * Image editor: crop (react-image-crop selection, ADR-017), 90° rotation,
 * max-width resize and webp/jpeg re-encode with a live output-size estimate
 * and a one-click "fit to quality cap" (the shared core ladder). Applying
 * goes through replaceMediaFiles, so an extension change rewrites every
 * reference and the hash invalidates.
 */
import {
  getFile,
  getFileExtension,
  hasMediaFile,
  IMAGE_OPTIMIZE_LADDER,
  pickReplacementName,
  qualityMaxBytes,
} from '@siquesterplus/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ReactCrop, { type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

import {
  extensionForImageType,
  transformImage,
  walkImageLadder,
  type ImageMimeType,
  type PixelCrop,
  type RotateQuarter,
} from '../../media/imageEdit.js';
import { useEditor } from '../../state/store.js';
import { formatBytes } from '../../util/format.js';

const ESTIMATE_DEBOUNCE_MS = 300;

interface Props {
  name: string;
  onClose: () => void;
}

/** A percent crop covering (almost) everything is "no crop". */
function toNaturalCrop(
  crop: PercentCrop | undefined,
  naturalWidth: number,
  naturalHeight: number,
): PixelCrop | undefined {
  if (crop === undefined || crop.width <= 0 || crop.height <= 0) return undefined;
  if (crop.x <= 0 && crop.y <= 0 && crop.width >= 100 && crop.height >= 100) return undefined;
  return {
    x: (crop.x / 100) * naturalWidth,
    y: (crop.y / 100) * naturalHeight,
    width: (crop.width / 100) * naturalWidth,
    height: (crop.height / 100) * naturalHeight,
  };
}

export function ImageEditorDialog({ name, onClose }: Props) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const replaceMediaFiles = useEditor((s) => s.replaceMediaFiles);

  const [source, setSource] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [crop, setCrop] = useState<PercentCrop | undefined>(undefined);
  const [rotate, setRotate] = useState<RotateQuarter>(0);
  const [maxWidth, setMaxWidth] = useState(0); // 0 = keep original width
  const [format, setFormat] = useState<ImageMimeType>('image/webp');
  const [quality, setQuality] = useState(0.8);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [error, setError] = useState<'decode' | 'encode' | null>(null);
  const [busy, setBusy] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // load the file once
  useEffect(() => {
    let cancelled = false;
    if (doc !== null) {
      void getFile(doc, 'Images', name).then(
        (blob) => {
          if (!cancelled) {
            setSource(blob);
            if (blob === null) setError('decode');
          }
        },
        () => {
          if (!cancelled) setError('decode');
        },
      );
    }
    return () => {
      cancelled = true;
    };
    // the dialog instance is keyed by the file name; doc edits close it
  }, [name]);

  // (re)build the preview for the current rotation; crop coordinates live in
  // the rotated space, so the displayed image must be the rotated image
  useEffect(() => {
    if (source === null) return;
    let cancelled = false;
    let url: string | null = null;

    const preview = rotate === 0 ? Promise.resolve(source) : rotatedPreview(source, rotate);
    void preview.then(
      (blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setCrop(undefined);
        setError(null);
      },
      () => {
        if (!cancelled) setError('decode');
      },
    );

    return () => {
      cancelled = true;
      if (url !== null) URL.revokeObjectURL(url);
    };
  }, [source, rotate]);

  // debounced output-size estimate
  useEffect(() => {
    if (source === null || natural === null) return;
    let cancelled = false;
    setEstimate(null);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const blob = await transformImage(
            source,
            {
              crop: toNaturalCrop(crop, natural.width, natural.height),
              rotate,
              ...(maxWidth > 0 ? { maxWidth } : {}),
            },
            { type: format, quality },
          );
          if (!cancelled) {
            setEstimate(blob.size);
            setError(null);
          }
        } catch {
          if (!cancelled) setError('encode');
        }
      })();
    }, ESTIMATE_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [source, natural, crop, rotate, maxWidth, format, quality]);

  const cap = qualityMaxBytes('Images');

  const fitToCap = async (): Promise<void> => {
    if (source === null || natural === null) return;
    setBusy(true);
    try {
      const naturalCrop = toNaturalCrop(crop, natural.width, natural.height);
      const fit = await walkImageLadder(IMAGE_OPTIMIZE_LADDER, cap, (step) =>
        transformImage(
          source,
          { crop: naturalCrop, rotate, maxWidth: step.maxWidth },
          { type: 'image/webp', quality: step.quality },
        ),
      );
      if (fit !== null) {
        // reflect the winning rung in the controls; the estimate effect re-runs
        setFormat('image/webp');
        setQuality(fit.step.quality);
        setMaxWidth(fit.step.maxWidth);
      }
    } catch {
      setError('encode');
    } finally {
      setBusy(false);
    }
  };

  const apply = async (): Promise<void> => {
    if (doc === null || source === null || natural === null) return;
    setBusy(true);
    try {
      const data = await transformImage(
        source,
        {
          crop: toNaturalCrop(crop, natural.width, natural.height),
          rotate,
          ...(maxWidth > 0 ? { maxWidth } : {}),
        },
        { type: format, quality },
      );
      const newName = pickReplacementName(name, extensionForImageType(format), (candidate) =>
        hasMediaFile(doc, 'Images', candidate),
      );
      replaceMediaFiles([{ collection: 'Images', oldName: name, newName, data }]);
      onClose();
    } catch {
      setError('encode');
      setBusy(false);
    }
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
        <h2 className="mb-4">{t('imageEditor.heading', { name })}</h2>

        <div className="mb-4 flex min-h-48 items-center justify-center overflow-auto rounded bg-slate-100 dark:bg-slate-800">
          {previewUrl !== null && (
            <ReactCrop
              {...(crop === undefined ? {} : { crop })}
              onChange={(_, percentCrop) => {
                setCrop(percentCrop);
              }}
            >
              <img
                ref={imgRef}
                src={previewUrl}
                alt={name}
                className="max-h-[55vh]"
                onLoad={(e) => {
                  setNatural({
                    width: e.currentTarget.naturalWidth,
                    height: e.currentTarget.naturalHeight,
                  });
                }}
              />
            </ReactCrop>
          )}
        </div>

        <div className="mb-3 flex flex-wrap items-end gap-3">
          <button
            type="button"
            className="ghost-button"
            title={t('imageEditor.rotateLeft')}
            onClick={() => {
              setRotate(((rotate + 270) % 360) as RotateQuarter);
            }}
          >
            ⟲
          </button>
          <button
            type="button"
            className="ghost-button"
            title={t('imageEditor.rotateRight')}
            onClick={() => {
              setRotate(((rotate + 90) % 360) as RotateQuarter);
            }}
          >
            ⟳
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={crop === undefined}
            onClick={() => {
              setCrop(undefined);
            }}
          >
            {t('imageEditor.resetCrop')}
          </button>
          <button
            type="button"
            className="ghost-button"
            disabled={busy || source === null}
            onClick={() => void fitToCap()}
          >
            {t('imageEditor.fitToCap', { size: formatBytes(cap, t) })}
          </button>
        </div>

        <div className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <label className="field">
            <span className="field-label">{t('imageEditor.format')}</span>
            <select
              value={format}
              onChange={(e) => {
                setFormat(e.target.value as ImageMimeType);
              }}
            >
              <option value="image/webp">WebP</option>
              <option value="image/jpeg">JPEG</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">
              {t('imageEditor.quality')} ({Math.round(quality * 100)}%)
            </span>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={Math.round(quality * 100)}
              onChange={(e) => {
                setQuality(Number(e.target.value) / 100);
              }}
            />
          </label>
          <label className="field">
            <span className="field-label">{t('imageEditor.maxWidth')}</span>
            <input
              type="number"
              min={0}
              step={10}
              value={maxWidth}
              onChange={(e) => {
                setMaxWidth(Math.max(0, Number(e.target.value) || 0));
              }}
            />
            <span className="field-hint">{t('imageEditor.maxWidthHint')}</span>
          </label>
        </div>

        <p className="muted mb-1 text-sm">
          {estimate !== null
            ? t('imageEditor.outputSize', { size: formatBytes(estimate, t) })
            : t('imageEditor.estimating')}
        </p>

        {getFileExtension(name) === '.gif' && (
          <p className="mb-1 text-sm text-amber-600 dark:text-amber-400">
            {t('imageEditor.gifNote')}
          </p>
        )}
        {error === 'decode' && (
          <p className="mb-1 text-sm text-red-600 dark:text-red-400">
            {t('imageEditor.decodeError')}
          </p>
        )}
        {error === 'encode' && (
          <p className="mb-1 text-sm text-red-600 dark:text-red-400">
            {t('imageEditor.encodeError', { format })}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="ghost-button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={busy || source === null || natural === null}
            onClick={() => void apply()}
          >
            {t('imageEditor.apply')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** The source re-rendered at the given rotation, for crop-space display. */
async function rotatedPreview(source: Blob, rotate: RotateQuarter): Promise<Blob> {
  try {
    return await transformImage(source, { rotate }, { type: 'image/webp', quality: 0.92 });
  } catch {
    // Safari ships jpeg encoding before webp; preview quality loss is fine
    return transformImage(source, { rotate }, { type: 'image/jpeg', quality: 0.92 });
  }
}
