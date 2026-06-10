/**
 * Minimal XML writer reproducing the byte output of .NET `XmlWriter.Create(stream)`
 * with default settings, as used by `SIDocument.SaveCore` (ADR-003):
 *
 * - UTF-8 with BOM, declaration `<?xml version="1.0" encoding="utf-8"?>`.
 * - No indentation; self-closing tags as `<x />`.
 * - Text nodes: `& < >` escaped; newlines (`\r\n`, `\r`, `\n`) re-emitted as `\r\n`
 *   (`NewLineHandling.Replace`, verified against the SIGameTestNew.siq fixture bytes).
 * - Attribute values: `& < > "` escaped; `\n → &#xA;`, `\r → &#xD;`, `\t → &#x9;`
 *   so whitespace survives attribute-value normalization on re-read.
 * - Control characters that are invalid in XML 1.0 throw (CheckCharacters=true).
 */

const BOM = '\uFEFF';
const DECLARATION = '<?xml version="1.0" encoding="utf-8"?>';

// eslint-disable-next-line no-control-regex
const INVALID_XML_CHAR = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/;

function assertValidChars(value: string, context: string): void {
  if (INVALID_XML_CHAR.test(value)) {
    throw new Error(`Invalid XML character in ${context}`);
  }
}

function escapeText(value: string): string {
  assertValidChars(value, 'text');
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r\n|\r|\n/g, '\r\n');
}

function escapeAttribute(value: string): string {
  assertValidChars(value, 'attribute value');
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '&#xA;')
    .replace(/\r/g, '&#xD;')
    .replace(/\t/g, '&#x9;');
}

/** Streams XML into an internal string buffer; `toBytes()` yields the final document. */
export class XmlWriter {
  private out = DECLARATION;
  private readonly stack: string[] = [];
  private tagOpen = false;

  /** Closes a pending start tag (when the element turns out to have content). */
  private closeStartTag(): void {
    if (this.tagOpen) {
      this.out += '>';
      this.tagOpen = false;
    }
  }

  startElement(name: string): this {
    this.closeStartTag();
    this.out += `<${name}`;
    this.stack.push(name);
    this.tagOpen = true;
    return this;
  }

  /** Writes an attribute on the currently open start tag. */
  attribute(name: string, value: string): this {
    if (!this.tagOpen) {
      throw new Error(`Cannot write attribute "${name}": no open start tag`);
    }

    this.out += ` ${name}="${escapeAttribute(value)}"`;
    return this;
  }

  text(value: string): this {
    if (value.length === 0) {
      return this;
    }

    this.closeStartTag();
    this.out += escapeText(value);
    return this;
  }

  endElement(): this {
    const name = this.stack.pop();

    if (name === undefined) {
      throw new Error('endElement without a matching startElement');
    }

    if (this.tagOpen) {
      this.out += ' />';
      this.tagOpen = false;
    } else {
      this.out += `</${name}>`;
    }

    return this;
  }

  /** `WriteElementString` port: empty value yields a self-closing element. */
  elementString(name: string, value: string): this {
    return this.startElement(name).text(value).endElement();
  }

  toBytes(): Uint8Array {
    if (this.stack.length > 0) {
      throw new Error(`Unclosed element <${this.stack.join('>, <')}>`);
    }

    return new TextEncoder().encode(BOM + this.out);
  }
}
