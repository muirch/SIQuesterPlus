/**
 * Canvas image pipeline: decode → rotate (90° steps) → crop → downscale →
 * encode to webp/jpeg. The ladder walk (first encode that fits a byte cap)
 * is pure and unit-tested; the pixel work itself is browser-only.
 */
import type { ImageLadderStep } from '@siquesterplus/core';

export interface PixelCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type RotateQuarter = 0 | 90 | 180 | 270;

/** Crop coordinates are in the rotated image's pixel space. */
export interface ImageTransform {
  crop?: PixelCrop | undefined;
  rotate?: RotateQuarter | undefined;
  /** Downscale cap; never upscales (mirrors ffmpeg's `scale=min(W,iw)`). */
  maxWidth?: number | undefined;
}

export type ImageMimeType = 'image/webp' | 'image/jpeg';

export interface ImageEncodeOptions {
  type: ImageMimeType;
  /** 0..1, the canvas encoder scale (libwebp's 0–100 divided by 100). */
  quality: number;
}

export function extensionForImageType(type: ImageMimeType): '.webp' | '.jpg' {
  return type === 'image/webp' ? '.webp' : '.jpg';
}

/**
 * Walks the quality ladder and returns the first encode that fits `maxBytes`
 * with the rung that produced it, or null when even the last rung is too large.
 */
export async function walkImageLadder(
  ladder: readonly ImageLadderStep[],
  maxBytes: number,
  encode: (step: ImageLadderStep) => Promise<Blob>,
): Promise<{ blob: Blob; step: ImageLadderStep } | null> {
  for (const step of ladder) {
    const blob = await encode(step);

    if (blob.size <= maxBytes) {
      return { blob, step };
    }
  }

  return null;
}

/** Applies a transform to an image and encodes it. */
export async function transformImage(
  input: Blob,
  transform: ImageTransform,
  encode: ImageEncodeOptions,
): Promise<Blob> {
  const bitmap = await createImageBitmap(input);

  try {
    return await encodeBitmap(bitmap, transform, encode);
  } finally {
    bitmap.close();
  }
}

/**
 * Re-encodes an image down the ladder until it fits `maxBytes` (webp, like the
 * CLI's Images plan); null when even the smallest rung does not fit.
 */
export async function compressImageToCap(
  input: Blob,
  ladder: readonly ImageLadderStep[],
  maxBytes: number,
): Promise<Blob | null> {
  const bitmap = await createImageBitmap(input);

  try {
    const fit = await walkImageLadder(ladder, maxBytes, (step) =>
      encodeBitmap(
        bitmap,
        { maxWidth: step.maxWidth },
        { type: 'image/webp', quality: step.quality },
      ),
    );
    return fit?.blob ?? null;
  } finally {
    bitmap.close();
  }
}

async function encodeBitmap(
  bitmap: ImageBitmap,
  transform: ImageTransform,
  encode: ImageEncodeOptions,
): Promise<Blob> {
  const canvas = renderToCanvas(bitmap, transform, encode.type);

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, encode.type, encode.quality);
  });

  if (blob === null) {
    throw new Error(`Canvas encoding failed for ${encode.type}`);
  }

  // per spec the browser silently falls back to png for unsupported encoders
  if (blob.type !== encode.type) {
    throw new Error(`Canvas cannot encode ${encode.type} in this browser`);
  }

  return blob;
}

function renderToCanvas(
  bitmap: ImageBitmap,
  transform: ImageTransform,
  type: ImageMimeType,
): HTMLCanvasElement {
  const rotate = transform.rotate ?? 0;
  const swapped = rotate === 90 || rotate === 270;
  const rotatedWidth = swapped ? bitmap.height : bitmap.width;
  const rotatedHeight = swapped ? bitmap.width : bitmap.height;

  const crop = transform.crop ?? { x: 0, y: 0, width: rotatedWidth, height: rotatedHeight };
  const cropX = Math.max(0, Math.min(Math.round(crop.x), rotatedWidth - 1));
  const cropY = Math.max(0, Math.min(Math.round(crop.y), rotatedHeight - 1));
  const cropWidth = Math.max(1, Math.min(Math.round(crop.width), rotatedWidth - cropX));
  const cropHeight = Math.max(1, Math.min(Math.round(crop.height), rotatedHeight - cropY));

  const scale =
    transform.maxWidth !== undefined && cropWidth > transform.maxWidth
      ? transform.maxWidth / cropWidth
      : 1;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cropWidth * scale));
  canvas.height = Math.max(1, Math.round(cropHeight * scale));

  const ctx = canvas.getContext('2d');

  if (ctx === null) {
    throw new Error('Canvas 2D context is unavailable');
  }

  // jpeg has no alpha channel — transparent pixels must become white, not black
  if (type === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.imageSmoothingQuality = 'high';

  // applied to the bitmap right-to-left: rotate, then crop, then scale
  ctx.scale(scale, scale);
  ctx.translate(-cropX, -cropY);

  switch (rotate) {
    case 90:
      ctx.translate(rotatedWidth, 0);
      ctx.rotate(Math.PI / 2);
      break;
    case 180:
      ctx.translate(rotatedWidth, rotatedHeight);
      ctx.rotate(Math.PI);
      break;
    case 270:
      ctx.translate(0, rotatedHeight);
      ctx.rotate(-Math.PI / 2);
      break;
    case 0:
      break;
  }

  ctx.drawImage(bitmap, 0, 0);
  return canvas;
}
