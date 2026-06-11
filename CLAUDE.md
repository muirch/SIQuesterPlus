# SiQuester+ — Claude development guide

Modern TypeScript reimplementation of SIQuester, the package editor for SIGame
(https://github.com/VladimirKhil/SI, MIT). Produces/edits `.siq` files that the
real SIGame must accept — byte-level format compatibility is the core constraint.

## Repository map

- `packages/core` — .siq read/write library (no UI deps, runs in Node + browser)
- `packages/cli` — `siq` command-line tool (new/validate/stats/unpack/pack/media
  optimize/import/export, EN+RU; see packages/cli/README.md)
- `apps/web` — React 19 + Vite editor (Zustand, i18next, Tailwind v4), pure
  client-side, IndexedDB autosave, GitHub Pages deploy (see apps/web/README.md)
- `docs/` — architecture, **siq-format.md (the format bible)**, feature checklists,
  roadmap, ADRs (`docs/decisions.md`)
- `si/` — **read-only reference clone of the original C# repo (upstream commit
  `87fb6563`). Never edit. Not part of the build. Git-ignored.** If missing:
  `git clone https://github.com/VladimirKhil/SI.git si`

## Git workflow

- **Conventional Commits**: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`,
  `test:`, `ci:` — with scope where useful, e.g. `feat(core): add xml reader`.
- **GitHub Flow**: `main` stays green; all work happens on short-lived branches
  named `<type>/<slug>` (e.g. `feat/xml-reader`, `fix/escape-percent`) and lands
  via PR/merge. Keep changes small and focused.
- Commit with the repo-local git identity (already configured). Never include
  internal milestone codes in commit messages, README.md, or this file — the
  milestone plan lives only inside `docs/` (roadmap, feature checklists).

## Commands

- `pnpm install` — bootstrap (pnpm 10, Node 24)
- `pnpm test` — all tests · one package: `pnpm -F @siquesterplus/core test`
- single file: `pnpm -F @siquesterplus/core exec vitest run test/escape.test.ts`
- `pnpm lint` / `pnpm format` / `pnpm typecheck` / `pnpm build`
- Before declaring any task done: `pnpm lint && pnpm typecheck && pnpm test`

## Non-negotiable format rules

1. **Never break round-trip tests.** The golden tests (byte-identical re-emit of
   `SIGameTestNew.siq` content.xml; semantic read→write→read equality) are release
   gates. If a change seems to require altering them, stop and re-read the C#
   source first.
2. **The C# code in `si/src/Common/SIPackages/` is the spec.** Serialization
   questions (attribute order, defaults, omissions, escaping) are answered by
   `Package.cs`, `Question.cs`, `ContentItem.cs`, `StepParameter.cs`,
   `Serializers/InfoSerializer.cs`, `Containers/ZipSIPackageContainer.cs` — then
   codified in `docs/siq-format.md` with a fixture-backed test.
3. Format gotchas (full list in `docs/siq-format.md`):
   - content.xml: UTF-8 **with BOM**, no indentation, `version="5"`, namespace on
     root only, self-closing tags as `<x />`.
   - Booleans serialize `"True"`/`"False"`; parse case-insensitively.
   - Zip media entry names are `Uri.EscapeUriString`-escaped (spaces/cyrillic/`%`
     → `%XX`; `[]()!$&'*+,;=:@` stay literal). **Never use `encodeURIComponent`
     or `encodeURI`** — use `packages/core/src/zip/escape.ts`. Readers accept both
     escaped and raw names (dual lookup).
   - Audio items always write `placement="background"`; media entries are stored
     **uncompressed** (`level: 0`).
   - XSD is `xs:all`: accept any element order on read; emit the exact C# writer
     order. Upstream XSD has 2 known bugs (`files`, `global`) — XSD validation is
     advisory only.
   - `params` Map insertion order is the serialization order — never sort it.
4. New format behavior requires a fixture-backed test before implementation.

## Code conventions

- Strict TS, ESM only (`.js` extensions in relative imports). No `any`; no
  non-null `!` outside tests without a justifying comment.
- `packages/core` stays dependency-light (zip.js + saxes) and browser-safe: no
  `node:` imports outside `*.node.ts` adapters and tests; use WebCrypto, Blob,
  TextEncoder/Decoder, Web Streams.
- Model = plain mutable data (interfaces) + module functions, not behavior-classes
  (ADR-007; keeps it Zustand-friendly and serializable).
- All user-facing strings in cli/web go through i18next (EN + RU) from day one.
- Tests live in each package's `test/`; `test/fixtures/` are immutable golden
  oracles — never regenerate, edit, or "fix" them.

## Common pitfalls

- Don't reformat or pretty-print emitted XML — whitespace is part of byte-fidelity.
- Don't buffer whole `.siq` archives in memory; use lazy per-entry access
  (packages can be 150 MB).
- Don't re-compress media on save (recompression wastes time and breaks hashes).
- Preserve unknown zip entries and unknown XML attributes on save — third-party
  tools store data in packages.
- Check `docs/decisions.md` before proposing a library swap — choices are
  deliberate ADRs.
- Dependencies are the **latest stable** release, pinned to **exact** versions
  (no `^`/`~`), toolchain in lockstep across packages (ADR-014). Bump as a batch
  behind the green gate; never add an experimental or knowingly-outdated version.
