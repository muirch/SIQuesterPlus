# @siquesterplus/cli

`siq` — command-line tool for SIGame `.siq` packages, built on
[`@siquesterplus/core`](../core). All format work happens in core; the CLI is
a thin Node shell (architecture.md).

```
siq new <file.siq> --name <name> --author <author>
        [--rounds 3] [--themes 6] [--questions 5]
        [--template classic|empty] [--force]
siq validate <file.siq> [--quality] [--json]
siq stats <file.siq> [--json]
siq unpack <file.siq> <dir> [--pretty]
siq pack <dir> <file.siq>
siq media optimize <file.siq> [-o out.siq]
siq import txt <in.txt> -o <out.siq> [--name <name>] [--author <author>]
siq export <file.siq> [--format json|yaml] [-o <out>]
```

## Conventions

- **Exit codes**: `0` success · `1` failure or validation errors (CI-friendly:
  `siq validate pkg.siq` fails a pipeline on errors, warnings pass) · `2` usage
  error.
- **Language**: all output is localized (English/Russian), picked from
  `--lang <en|ru>` → `SIQ_LANG` → `LC_ALL`/`LC_MESSAGES`/`LANG`.
- **`--json`**: stdout carries exactly one machine-readable JSON document with
  stable, unlocalized codes and data.

## unpack / pack

`unpack` extracts at the container level — every entry verbatim, media under
their logical (unescaped) names, so the folder diffs nicely in git. `pack` is
the exact inverse: re-escaped entry names, media stored uncompressed,
`content.xml` byte-identical. Two helper files may appear in the folder and are
ignored by `pack`: `content.pretty.xml` (from `--pretty`, an indented reading
copy) and `.siq-meta.json` (records raw entry names that aren't the canonical
escape of their logical name, so even third-party archives round-trip exactly).

## media optimize

Requires **ffmpeg** on `PATH` (or `SIQ_FFMPEG=/path/to/ffmpeg`). Files above
the quality-control caps (Images 1 MB / Audio 5 MB / Video 10 MB) or outside
the extension whitelists are transcoded down a quality ladder (images → webp,
audio → opus, video → mp4/h264) until they fit; references and the logo follow
renames. Without `-o` the package is replaced in place.

## import txt

Deliberately small happy-path format (the original Spard template engine is
out of scope); keywords work in English and Russian, case-insensitively:

```
# comment
Round: First round      Раунд: Первый раунд    (optional)
Theme: Capitals         Тема: Столицы
100. Capital of France
Answer: Paris           Ответ: Париж
```

`<price>. text` starts a question; later non-keyword lines append to the
question text (or to the answer after an `Answer:` line); repeated `Answer:`
lines add more accepted answers.
