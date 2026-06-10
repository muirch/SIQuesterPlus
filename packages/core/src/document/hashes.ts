/**
 * Media file hashes: SHA-256 as uppercase hex (`Convert.ToHexString`,
 * SIDocument.ComputeHash) keyed `Collection/fileName` (SIDocument.GetFileHashKey).
 *
 * In-memory data is digested with WebCrypto; blobs above a threshold are
 * streamed through the incremental implementation so hashing a 150 MB package
 * never buffers a whole media file (architecture.md memory rule).
 */

import { Sha256 } from './sha256.js';

const HEX = '0123456789ABCDEF';

/** Blobs above this size are hashed chunk-by-chunk instead of via WebCrypto. */
const STREAMING_THRESHOLD = 8 * 1024 * 1024;

export async function sha256HexUpper(data: Blob | Uint8Array | ArrayBuffer): Promise<string> {
  if (data instanceof Blob) {
    if (data.size > STREAMING_THRESHOLD) {
      return sha256StreamHexUpper(data.stream());
    }

    return digestWithWebCrypto(await data.arrayBuffer());
  }

  // shared-memory views never occur here; narrow Uint8Array<ArrayBufferLike>
  return digestWithWebCrypto(data as BufferSource);
}

/** Hashes a byte stream incrementally — O(one chunk) memory. */
export async function sha256StreamHexUpper(stream: ReadableStream<Uint8Array>): Promise<string> {
  const sha = new Sha256();
  const reader = stream.getReader();

  for (;;) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    sha.update(value);
  }

  return sha.digestHexUpper();
}

async function digestWithWebCrypto(buffer: BufferSource): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  let result = '';

  for (const byte of digest) {
    result += HEX.charAt(byte >> 4) + HEX.charAt(byte & 0x0f);
  }

  return result;
}

/** `SIDocument.GetFileHashKey` — the `<file name="...">` key format. */
export function fileHashKey(collectionName: string, fileName: string): string {
  return `${collectionName}/${fileName}`;
}
