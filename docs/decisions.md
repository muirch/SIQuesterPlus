# Architecture Decision Records

Newest first. An ADR is changed by adding a superseding entry, not by editing history.

## ADR-018 — Web audio transcodes target mp3, not opus

**Decision.** The browser's audio ladder (trim and "Optimize package") encodes
with libmp3lame to `.mp3` (128/96/64 kbps), implemented as a web-local plan
override (`apps/web/src/media/plans.ts`) — the canonical shared plan in core
stays opus and remains what the CLI's native ffmpeg uses. Partially supersedes
the "CLI ladders run verbatim" claim in ADR-015 for audio.

**Why.** libopus in the single-thread `@ffmpeg/core` 0.12.10 build (ADR-015)
crashes the wasm with `memory access out of bounds` on **any stereo input** —
reproduced headlessly against the production bundle with the fixture mp3;
mono encodes fine, as do libmp3lame, aac and x264. Upstream this is
[ffmpeg.wasm#591](https://github.com/ffmpegwasm/ffmpeg.wasm/issues/591): a
**stack overflow** in the emscripten build (libopus's stereo encode path
outgrows the default wasm stack); the `-sSTACK_SIZE=5MB` fix merged as
PR #824 in 2025-04, but the newest released core (0.12.10, 2025-01)
predates it — no installable artifact carries it. Alternatives rejected:
`-ac 1` silently destroys stereo; ffmpeg's native `opus` encoder
(`-strict -2`, suggested in the issue) does work in this build — verified —
but is experimental-grade with quality well below libopus and lame; a custom
core build would abandon pinned upstream artifacts (ADR-014) for a heavy
toolchain we'd have to maintain. `.mp3` sits in the same quality whitelist
and plays everywhere SIGame runs. Revisit when an `@ffmpeg/core` release
raises the stack size.

## ADR-017 — react-image-crop for the crop selection UI

**Decision.** The web image editor uses `react-image-crop` (11.0.10) for the
crop rectangle UI only. All pixel work — rotation, cropping, downscaling,
encoding to webp/jpeg — is our own canvas code (`createImageBitmap` → canvas →
`toBlob`), so the library never touches image data.

**Why.** It is dependency-free, ~5 KB, React-19-compatible, and ships as a
controlled component that fits our store-driven dialogs. cropperjs is an
imperative DOM widget that fights React ownership; react-easy-crop imposes a
zoom-gesture model we don't need. Hand-rolling an accessible 8-handle crop
rectangle is several hundred lines of pointer math with no format payoff.

## ADR-016 — wavesurfer.js 7 for the waveform/trim timeline

**Decision.** Audio and video trimming render their timeline with
`wavesurfer.js` (7.12.7) plus its bundled regions plugin
(`wavesurfer.js/plugins/regions`) for the draggable trim range. For video the
instance attaches to the preview `<video>` element, so one component serves
both collections. 7.12.8 was skipped at adoption time: it was published the
same day, inside the ~24h `minimumReleaseAge` window.

**Why.** Dependency-free, TypeScript-native, Shadow-DOM-isolated, and the
regions plugin ships in the same package — no plugin version skew. peaks.js
pulls in heavier dependencies; a hand-rolled canvas waveform plus drag handles
plus media sync is needless reinvention for a non-format feature.

## ADR-015 — ffmpeg.wasm (single-thread core) for in-browser transcoding

**Decision.** The web editor transcodes audio/video (and animated GIFs) with
`@ffmpeg/ffmpeg` (0.12.15) driving the **single-threaded** `@ffmpeg/core`
(0.12.10). The ~31 MB core is self-hosted via Vite `?url` asset imports —
never fetched from a CDN — lazy-loaded on first use, and excluded from the PWA
precache (`globIgnores`). We do not add `@ffmpeg/util`; the Blob↔Uint8Array
helpers it would provide are two lines each. The CLI keeps shelling out to
native ffmpeg (ADR-012); both consume the shared `FFMPEG_OPTIMIZE_PLANS`
ladders from core.

**Why.** The multithreaded core needs `SharedArrayBuffer`, which requires
COOP/COEP headers GitHub Pages cannot send — single-thread is the only build
that works on our deploy target (the M6 desktop build gets a native ffmpeg
sidecar instead). Self-hosting keeps the editor local-first (architecture.md)
and pins the exact core bytes against CDN drift. The st core build includes
libx264, libopus, libmp3lame and libwebp plus the native aac encoder, so the
CLI's quality ladders run verbatim in the browser.

## ADR-014 — Dependencies: latest stable, pinned to exact versions

**Decision.** Every package in the workspace (`packages/*`, `apps/*`, and the
root) tracks the **latest stable** release of each dependency — never an
experimental, beta, `next`, or knowingly-outdated version. Versions are pinned
**exactly** (`"vite": "8.0.16"`, not `"^8.0.0"`); `pnpm-lock.yaml` stays the
source of truth and upgrades are deliberate edits, not install-time drift. The
toolchain (TypeScript, Vite, Vitest, ESLint, typescript-eslint, Prettier) moves
in lockstep across all packages so there is a single resolved version of each.

**Why.** Exact pins make installs reproducible on every machine and in CI, and
make a version change show up as an explicit, reviewable diff instead of a silent
range resolution. Staying on the latest stable line keeps us ahead of the
churn (React 19, Vite 8, Vitest 4, ESLint 10, TypeScript 6) rather than
accumulating a painful catch-up later, and a uniform toolchain version avoids
cross-package type/lint skew. Bumps are done as a batch with the full
`pnpm lint && pnpm typecheck && pnpm test` gate green before landing.
User approved 2026-06-11.

## ADR-013 — `unpack` writes logical names; raw-name exceptions go to `.siq-meta.json`

**Decision.** `siq unpack` extracts media under their **logical** (unescaped)
names so the folder is human/git-friendly; `siq pack` re-escapes with the core
`escapeUriString` port. When a source entry's raw zip name is not the canonical
escape of its logical name (third-party packages storing raw UTF-8 names),
unpack records the exception in a `.siq-meta.json` manifest and pack replays it,
so `unpack → pack` reproduces entry names byte-for-byte even for non-canonical
archives. The manifest is only written when needed; `content.pretty.xml` (from
`--pretty`) and `.siq-meta.json` are ignored by pack.

**Why.** For packages written by the reference C# writer,
`escape(unescape(name))` round-trips exactly, so no manifest appears and the
folder stays clean. Raw-named entries (tolerated on read via the dual lookup,
siq-format.md §1.1) would otherwise come back escaped and break the
"entry names identical" fidelity contract.

## ADR-012 — Media transcoding shells out to system ffmpeg

**Decision.** `siq media optimize` invokes the `ffmpeg` binary found on `PATH`
(overridable via `SIQ_FFMPEG`) through `node:child_process` — no `ffmpeg-static`,
`fluent-ffmpeg`, or ffmpeg.wasm dependency in the CLI.

**Why.** architecture.md already commits the CLI to native ffmpeg (wasm is the
web app's concern, M4). `ffmpeg-static` adds a ~70 MB platform-specific binary
to installs that may never run `media optimize`; `fluent-ffmpeg` is a thin,
semi-maintained wrapper around argv we can build ourselves. A missing binary is
reported with a clear localized error and exit 1.

## ADR-011 — `yaml` package for YAML export

**Decision.** `siq export --format yaml` uses the `yaml` package (eemeli/yaml).

**Why.** Actively maintained, dependency-free, ESM-friendly, full YAML 1.2.
`js-yaml` is the main alternative but is in maintenance mode and CommonJS-first.
Only the CLI depends on it; core stays zip.js + saxes only.

## ADR-010 — commander as the CLI framework; in-process integration tests

**Decision.** The `siq` tool is built on `commander`, with i18next-localized
command/option descriptions, `exitOverride()` and injected output streams. The
binary shim (`bin/siq.js`) delegates to an exported
`runCli(argv, io, env): Promise<exit code>`; integration tests call `runCli`
in-process against fixture packages in temp dirs. Exit codes: 0 = success,
1 = failure/validation errors, 2 = usage error. `--json` prints exactly one
unlocalized machine-readable JSON document to stdout.

**Why.** commander is dependency-free, ubiquitous, and its `exitOverride` +
`configureOutput` hooks make the full command path (parsing → action → output →
exit code) testable without subprocesses or a build step. yargs is heavier with
a large dependency tree; clipanion/citty would add a less common idiom for no
capability we need. Framework chrome ("Usage:", "Options:") stays in English;
all strings we own go through i18next (EN + RU), per the project-wide rule.

## ADR-009 — Merged legacy `Texts/` entries are dropped on save

**Decision.** `Texts/authors.xml` and `Texts/sources.xml` are merged into
`<global>` on load (per `SIDocument.Upgrade`) and the consumed zip entries are
**not** copied back on save. All other non-model entries (e.g.
`[Content_Types].xml`) are preserved verbatim.

**Why.** The C# implementation leaves the Texts entries in the archive after
merging, so every subsequent load appends the same authors/sources to
`<global>` again — data duplicates on each load/save cycle (confirmed in
`SIDocument.Upgrade` + `SaveCore`; `_authors` is cleared by the merge, so the
entries are neither rewritten nor deleted). Dropping the consumed entries keeps
saves idempotent; the C# loader tolerates their absence.

## ADR-008 — The reader never truncates; limits are enforced by `validate`

**Decision.** Our content.xml reader ignores `PackageLimits` (the C# readers
optionally truncate collections and text to server limits while parsing).
Limit overruns are reported as warnings by `validatePackage` instead.

**Why.** Read-truncation is a game-server concern (defense against hostile
packages), not an editor's: silently dropping a user's 31st question on open
would lose data. The editor must read everything the format allows and _warn_
where servers would cut; the limits themselves stay codified in
`model/limits.ts` (ported from `Models/PackageLimits.cs`).

## ADR-007 — Model as plain data + module functions

**Decision.** The package model consists of plain mutable interfaces (POJOs, `Map`
for parameters) with behavior in standalone module functions; no behavior-classes.

**Why.** Zustand/immer-friendly, structured-clone-able for autosave, serializable
across workers, trivially testable. The C# OO design (PropertyChangedNotifier,
bindable collections) solves WPF problems we don't have.

## ADR-006 — XSD validation is advisory only

**Decision.** We vendor `siq_5.xsd` and may validate against it (libxml2-wasm) in
tests/CLI, but validation failures are warnings, never gates.

**Why.** The upstream schema has two confirmed bugs: the `files` element is missing,
and the `global` shape contradicts the actual serializer output (see
siq-format.md §7). Real packages produced by the original tools fail naive XSD
validation. Our correctness oracle is golden-file testing instead.

## ADR-005 — Fixtures committed directly, no git-lfs

**Decision.** Copy upstream test fixtures (~4.8 MB total) into
`packages/core/test/fixtures/` and commit them as regular files.

**Why.** They are immutable (zero churn), well under git pain thresholds, and LFS
would break "clone and `pnpm test`" for casual contributors and CI. Provenance is
documented in the fixtures README (MIT, upstream commit `87fb6563`).

## ADR-004 — Golden-file oracle instead of a local .NET dependency

**Decision.** Format fidelity is proven by byte-identity and round-trip tests
against fixtures produced by the original C# implementation — not by running the
C# library locally.

**Why.** No .NET SDK on the dev machine, and we don't want one in the dev loop.
The strongest practical guarantee is "our writer reproduces the .NET writer's
bytes on a real package". A CI-only .NET cross-validation job remains a stretch
goal (roadmap), not a local requirement.

## ADR-003 — saxes reader + hand-rolled XML writer (no fast-xml-parser)

**Decision.** Parse content.xml with the `saxes` SAX parser, mirroring the C#
`XmlReader` state machines. Write XML with our own ~150-line writer that reproduces
.NET `XmlWriter` byte behavior (BOM, no indentation, ` />` self-closing, `"True"`
booleans, `&#xD;/&#xA;/&#x9;` escaping rules).

**Why.** Byte-identical output is a test target; no off-the-shelf serializer
guarantees .NET's exact whitespace/escaping. The format also relies on mixed
content and ordered children, which tree-mappers like fast-xml-parser handle
lossily. SAX keeps memory flat and lets read-tolerance rules (skip unknown
elements, accept any `xs:all` order) be explicit.

## ADR-002 — @zip.js/zip.js for the container (not fflate / jszip)

**Decision.** Use `@zip.js/zip.js` for reading and writing `.siq` archives in both
Node and the browser.

**Why.** It is the only mainstream library with random-access entry reads from a
`Blob` via the central directory — a 150 MB package opens by parsing only the
~50 KB content.xml, leaving media untouched until requested. It supports per-entry
`level: 0` (store — required: media must not be recompressed), streaming writes,
zip64, and filename-encoding fallbacks for legacy archives. JSZip buffers whole
archives and is in maintenance mode; fflate is an excellent codec but offers no
random-access container API. Node ≥ 20 `fs.openAsBlob()` gives the CLI the same
low-memory path.

## ADR-001 — TypeScript pnpm monorepo; React web app; pure client-side

**Decision.** One TypeScript monorepo (pnpm workspaces): `packages/core` (format
library), `packages/cli`, `apps/web` (React 19 + Vite + Zustand, static/client-only,
GitHub Pages), later `apps/desktop` (Tauri). i18n EN+RU from day one (i18next).

**Why.** The goals (web editor, CLI, Linux support, GitHub sharing, in-browser
media editing) all favor the TS ecosystem (ffmpeg.wasm, canvas, wavesurfer); one
language end-to-end; the dev machine has Node/pnpm/Rust but no .NET. Reusing the
C# `SIPackages` library would have required Avalonia/Blazor and given up the web
or the ecosystem. Format compatibility is guaranteed by tests instead (ADR-004).
User approved 2026-06-10.
