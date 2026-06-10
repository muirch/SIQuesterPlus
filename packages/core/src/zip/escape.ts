/**
 * Exact port of the .NET URI escaping pair used for .siq zip entry names.
 *
 * The original container (si/src/Common/SIPackages/Containers/ZipSIPackageContainer.cs)
 * stores media entries as `Category/Uri.EscapeUriString(name)` and reads them back with
 * `Uri.UnescapeDataString(entry.Name)`. Compatibility requires reproducing those exact
 * semantics — `encodeURIComponent`/`encodeURI` do NOT match:
 *
 * - `Uri.EscapeUriString` keeps RFC 3986 unreserved (`A-Z a-z 0-9 - . _ ~`) and reserved
 *   (`: / ? # [ ] @ ! $ & ' ( ) * + , ; =`) characters literal, and percent-encodes
 *   everything else (including `%` itself and all non-ASCII, as uppercase UTF-8 `%XX`).
 * - `encodeURI` (RFC 2396 era) escapes `[` and `]`, which real packages contain literally
 *   (e.g. `Images/[alliance]%20%20King...jpg` in the upstream test fixture);
 *   `encodeURIComponent` additionally escapes `/ : ( ) , ;` and more.
 */

const ASCII_TABLE_SIZE = 128;

const KEEP_LITERAL: Readonly<Uint8Array> = (() => {
  const keep = new Uint8Array(ASCII_TABLE_SIZE);
  const unreserved = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const reserved = ":/?#[]@!$&'()*+,;=";
  for (const ch of unreserved + reserved) keep[ch.charCodeAt(0)] = 1;
  return keep;
})();

const HEX_DIGITS = '0123456789ABCDEF';

function isHexDigit(ch: string): boolean {
  return (ch >= '0' && ch <= '9') || (ch >= 'A' && ch <= 'F') || (ch >= 'a' && ch <= 'f');
}

/**
 * Port of .NET `Uri.EscapeUriString` (RFC 3986 semantics of .NET Core 3.0+).
 *
 * Output contains only ASCII. Divergence from .NET: unpaired surrogates are encoded as
 * U+FFFD bytes instead of throwing `UriFormatException` — such strings are not valid
 * filenames in packages anyway.
 */
export function escapeUriString(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let result = '';
  for (const byte of bytes) {
    if (byte < ASCII_TABLE_SIZE && KEEP_LITERAL[byte] === 1) {
      result += String.fromCharCode(byte);
    } else {
      result += '%' + HEX_DIGITS.charAt(byte >> 4) + HEX_DIGITS.charAt(byte & 0x0f);
    }
  }
  return result;
}

/**
 * Port of .NET `Uri.UnescapeDataString`: decodes every `%XX` sequence (the inverse of
 * `escapeUriString`, but also decodes characters that escaping would keep literal).
 *
 * Maximal runs of `%XX` sequences are decoded as UTF-8. Divergence from .NET: a run that
 * is not valid UTF-8 is left escaped as-is (the .NET decoder salvages valid prefixes);
 * names produced by `escapeUriString` always decode identically.
 */
export function unescapeDataString(value: string): string {
  if (!value.includes('%')) {
    return value;
  }

  const decoder = new TextDecoder('utf-8', { fatal: true });
  let result = '';
  let i = 0;

  while (i < value.length) {
    if (
      value.charAt(i) === '%' &&
      i + 3 <= value.length &&
      isHexDigit(value.charAt(i + 1)) &&
      isHexDigit(value.charAt(i + 2))
    ) {
      const start = i;
      const bytes: number[] = [];
      while (
        i + 3 <= value.length &&
        value.charAt(i) === '%' &&
        isHexDigit(value.charAt(i + 1)) &&
        isHexDigit(value.charAt(i + 2))
      ) {
        bytes.push(parseInt(value.slice(i + 1, i + 3), 16));
        i += 3;
      }
      try {
        result += decoder.decode(Uint8Array.from(bytes));
      } catch {
        result += value.slice(start, i);
      }
    } else {
      result += value.charAt(i);
      i += 1;
    }
  }

  return result;
}
