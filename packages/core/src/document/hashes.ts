/**
 * Media file hashes: SHA-256 as uppercase hex (`Convert.ToHexString`,
 * SIDocument.ComputeHash) keyed `Collection/fileName` (SIDocument.GetFileHashKey).
 */

const HEX = '0123456789ABCDEF';

export async function sha256HexUpper(data: Blob | Uint8Array | ArrayBuffer): Promise<string> {
  // shared-memory views never occur here; narrow Uint8Array<ArrayBufferLike> for digest()
  const buffer: BufferSource =
    data instanceof Blob ? await data.arrayBuffer() : (data as BufferSource);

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
