# The SIQ format (v5) — implementation spec

This is the working specification for `.siq` files as actually produced and consumed
by the original C# implementation. **The C# source under `si/src/Common/SIPackages/`
is normative**; this document codifies it for the TypeScript implementation. Every
claim cites its source. When in doubt, read the cited file — then update this doc and
add a fixture-backed test.

Verified against upstream commit `87fb6563` and the binary fixtures in
`packages/core/test/fixtures/`.

## 1. Container (zip)

A `.siq` file is a ZIP archive:

| Entry                                    | Required | Notes                                                                                                                                                                                                 |
| ---------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content.xml`                            | yes      | The package document (§2). Deflate-compressed (`CompressionLevel.Optimal`)                                                                                                                            |
| `quality.marker`                         | no       | Zero-byte entry; presence = package declares quality control (`SIDocument.cs`)                                                                                                                        |
| `Images/<name>`                          | no       | Image files                                                                                                                                                                                           |
| `Audio/<name>`                           | no       | Audio files                                                                                                                                                                                           |
| `Video/<name>`                           | no       | Video files                                                                                                                                                                                           |
| `Html/<name>`                            | no       | HTML files                                                                                                                                                                                            |
| `Texts/authors.xml`, `Texts/sources.xml` | legacy   | v4 author/source lists; merged into `<global>` on load (`SIDocument.Upgrade`). We drop them on save once merged — the C# code leaves them in place and re-merges (duplicates) on every load (ADR-009) |
| `[Content_Types].xml`                    | legacy   | Written by very old versions; current code never reads or writes it — tolerate on read, preserve on save, never create                                                                                |

Unknown entries must be preserved on save (third-party tools may store data in packages).

### 1.1 Entry-name escaping (critical)

`Containers/ZipSIPackageContainer.cs:111,128` — media entries are written as
`Category/Uri.EscapeUriString(name)`; line 35 — on read, names are mapped back with
`Uri.UnescapeDataString(entry.Name)`.

- `Uri.EscapeUriString` (RFC 3986): keeps unreserved `A-Z a-z 0-9 - . _ ~` and reserved
  `: / ? # [ ] @ ! $ & ' ( ) * + , ; =` literal; percent-encodes everything else —
  including space, `%` itself, and all non-ASCII (UTF-8 bytes → uppercase `%XX`).
  Result is pure ASCII.
- This is **not** `encodeURI` (escapes `[ ]`) and **not** `encodeURIComponent`
  (escapes `/ : ( ) , ;` …). Use `packages/core/src/zip/escape.ts`.
- Evidence (fixture `test.siq`):
  `Images/[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20E17-0-47-21-574.jpg`,
  `Video/videoplayback%20(8)_2%20(1).mp4` — spaces escaped, brackets/parens literal.
- Readers must do a **dual lookup**: try the raw link first, then the escaped variant
  (`SIDocument.TryGetMedia`, `SIDocument.cs`). Old/third-party packages may contain
  raw UTF-8 entry names.

### 1.2 Compression

- Media entries: **stored, no compression** (`CompressionLevel.NoCompression`) —
  re-deflating mp4/jpg wastes time and can grow files.
- `content.xml` and other root streams: deflate (`CompressionLevel.Optimal`).

## 2. content.xml — physical form

Verified by hex dump of `SIGameTestNew.siq`:

- **UTF-8 with BOM** (`EF BB BF`), declaration `<?xml version="1.0" encoding="utf-8"?>`.
- **No indentation/newlines** — the whole document is one line.
- Default namespace on the root only:
  `xmlns="https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd"`.
- Self-closing tags use a space: `<numberSet minimum="1" maximum="5" step="1" />`.
- Booleans serialize as `"True"` / `"False"` (C# `Boolean.ToString()`); parse
  case-insensitively.
- `version="5"` — written via `double.ToString()`, so no trailing `.0`
  (`Package.cs:406`).
- .NET `XmlWriter` escaping: `& < >` in text; additionally `"` and `\n → &#xA;`,
  `\r → &#xD;`, `\t → &#x9;` in attribute values.
- **Text-node newlines re-emit as literal `\r\n`** (`NewLineHandling.Replace`,
  the `XmlWriter.Create(stream)` default) — verified by hex dump of
  `SIGameTestNew.siq` (`0D 0A` bytes, no `&#xD;` entities in text). Conforming
  readers normalize `\r\n`/`\r` → `\n` on parse, so the model holds `\n` and the
  writer replaces `\r\n|\r|\n → \r\n` on emit.

## 3. Object model and serialization rules

Write order is fixed by the C# writers; read order must be tolerant (the XSD uses
`xs:all`). "Omit when" = attribute/element is absent under that condition.

### 3.1 `<package>` (`Package.cs:392-486`)

Attributes, in write order:

| Attr          | Omit when | Notes                                          |
| ------------- | --------- | ---------------------------------------------- |
| `name`        | never     |                                                |
| `version`     | never     | `"5"`                                          |
| `id`          | empty     | GUID string, assigned on creation              |
| `restriction` | empty     | e.g. `"12+"`, `"18+"`                          |
| `date`        | empty     | free text, typically `dd.MM.yyyy`              |
| `publisher`   | empty     |                                                |
| `contactUri`  | empty     |                                                |
| `difficulty`  | `<= 0`    | 0–10                                           |
| `logo`        | empty     | usually `@<imageName>` (legacy `@` ref prefix) |
| `language`    | empty     | e.g. `ru-RU`, `en-US`                          |

Child elements, in write order: `tags` (omit if none; contains `<tag>` items),
`global` (omit if absent; §3.6), `files` (omit if no hashes; §3.7), `info` (§3.5),
`rounds`.

Note: `generator` exists in the XSD but the current C# reader/writer ignores it.
Read-preserve unknown attributes; we set `generator` on packages we create.

### 3.2 `<round>` (`Round.cs`) and `<theme>` (`Theme.cs`)

- `round`: attrs `name`, `type` (omit when `"standart"`); children `info`, `themes`.
  Round types: `standart` (table) / `final` (theme list); `table`/`themeList` are
  reserved future replacements (`Core/RoundTypes.cs`).
- `theme`: attr `name`; children `info`, `questions`.

### 3.3 `<question>` (`Question.cs:225-270`)

- Attributes: `price` (always; `-1` = invalid/empty question), `type` (omit when `""`).
- Children in write order: `info`, `script` (rare, custom types), `params`
  (**always written, even when empty** → `<params />`; `Question.cs:244-249` has
  no emptiness check), `right` (**always written**; empty → `<right />`),
  `wrong` (omit when empty).
- `right`/`wrong` contain `<answer>` elements. Note: the `Right.Add("")` fallback
  for zero right answers (`Question.cs:218-221`) is **dead code** — the
  `</question>` end-element handler returns first (`Question.cs:208-214`), so a
  `<right />` question keeps zero answers. Verified by the v5 golden fixture,
  which contains `<question price="-1"><params /><right /></question>` and
  re-emits byte-identically.
- Question type names (`Core/QuestionTypes.cs`): `""` (default for round), `simple`,
  `withButton` (reserved), `stake`, `stakeAll`, `secret`, `secretPublicPrice`,
  `secretNoQuestion`, `noRisk`, `forYourself` (reserved), `forAll`.
  Legacy v4: `auction`, `cat`, `bagcat`, `sponsored` (§5).

Well-known question `params` (`Core/QuestionParameterNames.cs`):

| Param             | Type      | Used by                                                               |
| ----------------- | --------- | --------------------------------------------------------------------- |
| `question`        | content   | question body (all types)                                             |
| `answer`          | content   | answer screen content                                                 |
| `answerType`      | simple    | `text` (default) / `number` / `point` / `select` / `client`           |
| `answerOptions`   | group     | options for `select` (members are content params named A, B, …)       |
| `answerDeviation` | simple    | tolerance for `number`/`point`                                        |
| `theme`           | simple    | secret questions: announced theme                                     |
| `price`           | numberSet | stake/secret price range                                              |
| `selectionMode`   | simple    | secret questions: `any` / `exceptCurrent` / `allPossible` / `highest` |
| `answerDuration`  | simple    | answer time limit, seconds                                            |

### 3.4 `<param>` / `<item>` (StepParameter.cs, ContentItem.cs)

`<param name="..." type="...">`:

- `type` omitted when `simple` (`StepParameterTypes`: `simple` / `content` / `group` /
  `numberSet`).
- `simple`: value is the element text. `isRef="True"` marks the value as a reference.
- `content`: children are `<item>` elements.
- `group`: children are nested `<param>` elements. **Serialization order = insertion
  order of the parameters map. Never sort.**
- `numberSet`: child `<numberSet minimum="N" maximum="N" step="N" />` — all three
  attributes always written.
- Empty `<param />` elements are skipped on read.

`<item>` (ContentItem, `ContentItem.cs:220-255`), attribute write order:

| Attr            | Omit when                                          | Notes                                                                                           |
| --------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `type`          | `text`                                             | `text` / `image` / `audio` / `video` / `html`                                                   |
| `isRef`         | `False`                                            | `True` = value is a media file name in the matching collection                                  |
| `placement`     | equals default — **except audio always writes it** | defaults: `background` for audio, `screen` otherwise; values `screen` / `replic` / `background` |
| `duration`      | zero                                               | `HH:MM:SS` (TimeSpan.ToString)                                                                  |
| `waitForFinish` | `True` (default)                                   | `False` = engine does not pause for this item                                                   |

Element text = item value (file name when `isRef`, inline text otherwise).

### 3.5 `<info>` (`Serializers/InfoSerializer.cs:85+`)

Written only when non-empty; child order: `authors` (`<author>` items), `sources`
(`<source>` items), `comments`, `showmanComments`. The `extension` element exists in
the XSD and the model but is neither read nor written by the current serializer
(vestigial — model it, don't rely on it). Every level (package/round/theme/question)
carries an `info`.

### 3.6 `<global>` (`GlobalData.cs`, v5+)

```xml
<global>
  <Authors>
    <Author id="...">
      <Name>…</Name><SecondName>…</SecondName><Surname>…</Surname>
      <Country>…</Country><City>…</City>
    </Author>
  </Authors>
  <Sources>
    <Source id="...">
      <Author>…</Author><Title>…</Title><Year>…</Year>
      <Publish>…</Publish><City>…</City>
    </Source>
  </Sources>
</global>
```

Capitalized element names. Replaces the v4 `Texts/authors.xml` + `Texts/sources.xml`
entries (merged on load by `SIDocument.Upgrade`).

### 3.7 `<files>` (`FileHashInfoList.cs`)

`<files><file name="Images/x.png" hash="…" /></files>` — SHA-256, **uppercase hex**
(`Convert.ToHexString`), sorted ordinally by the `Collection/fileName` key. Recomputed
on save for files missing hashes; adding/renaming a media file invalidates its hash.

## 4. Durations and number sets

- `duration`: `HH:MM:SS`, whole seconds (XSD pattern `\d{2}:\d{2}:\d{2}`). Beware:
  .NET `TimeSpan.ToString()` would emit `1.00:00:00` for ≥ 24 h and fractional digits
  for sub-second values — clamp to whole seconds < 24 h on write.
- `numberSet`: element form in §3.4. Legacy v4 _string_ syntax found in old type
  params: a plain number `N`, or `[min;max]`, or `[min;max]/step`. Parse rule from
  `NumberSetTypeConverter`: brackets collapse when `step == max - min || step == 0`.

## 5. v4 → v5 upgrade (`Question.cs:303-441`, `SIDocument.Upgrade`)

Applied automatically on load when `version < 5`:

- Type renames: `auction → stake`; `sponsored → noRisk`; `simple → ""`;
  `cat`/`bagcat` → `secret` / `secretPublicPrice` / `secretNoQuestion` depending on
  the legacy `knows`/`canGiveSelf` params; legacy type params become question params
  (`theme`, `price` numberSet from the legacy string syntax, `selectionMode`).
  Unknown custom types keep their name; their params become simple parameters.
- `scenario` atoms → `question`/`answer` content params, split at the `marker` atom.
  Atom mapping (`Core/AtomTypes.cs`): `say`/`oral` → text item with `replic`
  placement; `voice`/`audio` → audio item with `background` placement; `@`-prefixed
  atom text → `isRef="True"` (prefix stripped); atom `time != -1` → `duration` +
  `waitForFinish=True`.
- `Texts/authors.xml` + `Texts/sources.xml` → `<global>`.
- A `price == -1` question resets to the empty-question default.

## 6. Byte-fidelity contract (what our tests enforce)

1. **v5 golden**: `SIGameTestNew.siq` content.xml re-emits **byte-identical**.
2. **Semantic round-trip**: read → write → re-read → deep-equal, all fixtures.
3. **Idempotence**: after one write, further read/write cycles are byte-stable.
4. v4 fixtures are _not_ byte-stable by design (the upgrade rewrites them; §5) —
   they get semantic + structural oracles instead.
5. Entry names, media bytes, and unknown entries survive save unchanged.

## 7. Known upstream XSD bugs (`siq_5.xsd`)

1. The `files` element (§3.7) is missing from the schema although the writer emits it.
2. The schema's `global` shape doesn't match the serializer output (real files use
   `Author`/`Source` wrapper elements with `id`, per §3.6 and `GlobalDataTest.xml`).

Therefore XSD validation is **advisory only** — never a hard gate.

## 8. Limits and quality control

From `Models/PackageLimits.cs` (server-side read limits) and `Models/Quality.cs`:

- Structural defaults: 10 per common collection; 50 rounds; 30 themes/round;
  30 questions/theme; 30 steps/params/content-items; 350 chars common text;
  1500 chars content value.
- Quality-controlled packages (`quality.marker` present): per-file caps
  Images 1 MB / Audio 5 MB / Video 10 MB / Html 10 MB; extension whitelists
  `.jpg .jpe .jpeg .png .gif .webp .avif` | `.mp3 .opus` | `.mp4` | `.html`;
  package cap 150 MB. The original editor warns at 100 MB for regular packages
  (`SIQuester QDocument.cs`).
