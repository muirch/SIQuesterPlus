import { describe, expect, it } from 'vitest';

import { formatDuration, parseDuration } from '../src/xml/duration.js';
import { XmlWriter } from '../src/xml/xmlWriter.js';

function emit(build: (w: XmlWriter) => void): string {
  const w = new XmlWriter();
  build(w);
  // TextDecoder strips the BOM; drop the declaration for readable assertions
  const text = new TextDecoder().decode(w.toBytes());
  return text.slice(text.indexOf('?>') + 2);
}

describe('XmlWriter (.NET XmlWriter byte parity)', () => {
  it('writes BOM and the exact declaration', () => {
    const w = new XmlWriter();
    w.startElement('a').endElement();
    const bytes = w.toBytes();
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder().decode(bytes.slice(3))).toBe(
      '<?xml version="1.0" encoding="utf-8"?><a />',
    );
  });

  it('self-closes empty elements with a space', () => {
    expect(emit((w) => w.startElement('x').attribute('a', '1').endElement())).toBe('<x a="1" />');
  });

  it('writes nested elements without indentation', () => {
    expect(
      emit((w) => {
        w.startElement('a');
        w.startElement('b').text('t').endElement();
        w.startElement('c').endElement();
        w.endElement();
      }),
    ).toBe('<a><b>t</b><c /></a>');
  });

  it('escapes & < > in text and re-emits newlines as CRLF', () => {
    expect(emit((w) => w.startElement('a').text('1 < 2 & 3 > 2').endElement())).toBe(
      '<a>1 &lt; 2 &amp; 3 &gt; 2</a>',
    );
    expect(emit((w) => w.startElement('a').text('x\ny\rz\r\nw').endElement())).toBe(
      '<a>x\r\ny\r\nz\r\nw</a>',
    );
  });

  it('does not escape quotes in text', () => {
    expect(emit((w) => w.startElement('a').text('"q" \'a\'').endElement())).toBe(
      '<a>"q" \'a\'</a>',
    );
  });

  it('escapes & < > " and entitizes whitespace in attributes', () => {
    expect(emit((w) => w.startElement('a').attribute('v', '<&>"\n\r\t').endElement())).toBe(
      '<a v="&lt;&amp;&gt;&quot;&#xA;&#xD;&#x9;" />',
    );
  });

  it('elementString self-closes for empty values (WriteElementString)', () => {
    expect(emit((w) => w.startElement('r').elementString('answer', '').endElement())).toBe(
      '<r><answer /></r>',
    );
    expect(emit((w) => w.startElement('r').elementString('answer', 'x').endElement())).toBe(
      '<r><answer>x</answer></r>',
    );
  });

  it('throws on invalid XML 1.0 characters (CheckCharacters)', () => {
    expect(() =>
      emit((w) =>
        w
          .startElement('a')
          .text('bad' + String.fromCharCode(0))
          .endElement(),
      ),
    ).toThrow(/invalid xml character/i);
    expect(() =>
      emit((w) => w.startElement('a').attribute('v', String.fromCharCode(7)).endElement()),
    ).toThrow(/invalid xml character/i);
  });

  it('throws on unbalanced or misplaced calls', () => {
    expect(() => new XmlWriter().endElement()).toThrow(/without a matching/);
    expect(() => {
      const w = new XmlWriter();
      w.startElement('a').text('t').attribute('late', '1');
    }).toThrow(/no open start tag/);
    expect(() => {
      const w = new XmlWriter();
      w.startElement('a');
      w.toBytes();
    }).toThrow(/unclosed element/i);
  });
});

describe('duration codec (TimeSpan)', () => {
  it('formats whole seconds as HH:MM:SS', () => {
    expect(formatDuration(8)).toBe('00:00:08');
    expect(formatDuration(3671)).toBe('01:01:11');
  });

  it('clamps to whole seconds below 24 h', () => {
    expect(formatDuration(8.9)).toBe('00:00:08');
    expect(formatDuration(-5)).toBe('00:00:00');
    expect(formatDuration(86400 * 2)).toBe('23:59:59');
  });

  it('parses hh:mm:ss and tolerant TimeSpan forms', () => {
    expect(parseDuration('00:00:08')).toBe(8);
    expect(parseDuration('01:02:03')).toBe(3723);
    expect(parseDuration('01:02')).toBe(3720);
    expect(parseDuration('1.01:00:00')).toBe(90000);
    expect(parseDuration('00:00:01.5')).toBe(1.5);
    expect(parseDuration('-00:00:10')).toBe(-10);
  });

  it('rejects garbage and out-of-range fields like TimeSpan.TryParse', () => {
    expect(parseDuration('')).toBeUndefined();
    expect(parseDuration('abc')).toBeUndefined();
    expect(parseDuration('25:00:00')).toBeUndefined();
    expect(parseDuration('00:61:00')).toBeUndefined();
    expect(parseDuration('00:00:61')).toBeUndefined();
  });
});
