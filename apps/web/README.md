# @siquesterplus/web

Browser editor for SIGame `.siq` packages — pure client-side (React 19 + Vite +
Zustand + i18next), built on `@siquesterplus/core`. Open, edit, and save packages
that load in the real SIGame; nothing leaves the device.

## Develop

```bash
pnpm -F @siquesterplus/web dev        # Vite dev server
pnpm -F @siquesterplus/web build      # typecheck + production build (dist/)
pnpm -F @siquesterplus/web preview     # serve the production build
pnpm -F @siquesterplus/web test        # vitest (jsdom)
```

## What it does

- **Open / save** `.siq` via the File System Access API (Chromium), with a
  download/upload fallback everywhere else — every save goes through `saveBlob()`.
- **New package** from a Classic (filled rounds × themes × questions + final) or
  Empty template.
- **Tree navigation** of package → rounds → themes → questions with create,
  duplicate, delete, and reorder.
- **Question editor** for every type (default, simple, stake, stakeAll, secret /
  secretPublicPrice / secretNoQuestion, noRisk, forAll): body & answer content
  items (text/image/audio/video/html with placement, duration, wait-for-finish),
  answer input types (text/number/point/select/client) with deviation and
  options, stake/secret price ranges, announced theme, who-answers, answer time
  limit, right/wrong answers.
- **Metadata** editor at every level (package fields + authors/sources/comments).
- **Media manager**: the four collections with size, reference count, add,
  rename, remove.
- **Validation** panel (core `validatePackage`) with click-to-navigate.
- **Undo / redo** for every edit (immutable edit-state history).
- **Autosave + crash recovery** in IndexedDB: the source archive once, the model
  on every edit, changed media on media ops — never a full re-zip per keystroke.
  An unsaved package is offered for recovery after a tab close.
- **i18n** English + Russian; light/dark theme; both persisted.

## Architecture notes

- All format work (XML/zip) lives in `@siquesterplus/core`; this app only
  assembles and edits the model (see `docs/architecture.md`).
- The model is held immutably in the Zustand store: each edit clones only the
  part it changes (package model, or media overlay), so history snapshots are
  cheap and React re-renders correctly.
- Built as a static site for GitHub Pages (`base` defaults to `/siquesterplus/`,
  override with `VITE_BASE`). A service worker (vite-plugin-pwa) precaches the
  app shell for offline-ish use.
