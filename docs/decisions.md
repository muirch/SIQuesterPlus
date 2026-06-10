# Architecture Decision Records

Newest first. An ADR is changed by adding a superseding entry, not by editing history.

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
