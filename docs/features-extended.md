# Extended features — why SiQuester+ exists

Features the original SIQuester does not have. Each item: what it is, why it
matters, and its target milestone. This list is the product backlog; check items
off as they ship.

## Media pipeline (M4) — the headline feature

- [ ] **Inline media preview** — play video/audio and view images directly in the
      editor (the original cannot even preview video). Waveform for audio
      (wavesurfer.js), thumbnail strips for video. _(M4 ships preview inside the
      edit dialogs — image preview while cropping, waveform + video playback while
      trimming; a general preview pane arrives with M5)_
- [x] **Image editing** — crop, rotate, resize, and compress to quality limits
      (canvas-based; output webp/jpeg — avif is read-only, browsers don't encode
      it). One click "fit to 1 MB quality cap". **[M4]**
- [ ] **Audio trim** — select start/end on a waveform, fade in/out, normalize
      loudness; transcode to mp3/opus (ffmpeg.wasm in browser, native ffmpeg in CLI).
      _(M4: waveform trim + opus transcode shipped; fade/normalize pending)_
- [x] **Video trim & transcode** — timeline trim, resolution capping, transcode to
      mp4 (h264/aac) within the 10 MB quality cap; burn-in subtitles (stretch).
      **[M4]** _(subtitle burn-in still stretch)_
- [x] **One-click "Optimize package"** — batch-convert all media to fit quality
      limits, report size savings, never touching originals outside the package.
      **[M2 CLI / M4 web]**
- [ ] **Paste/drag anything** — paste images from clipboard, drag files from the OS,
      drag a YouTube/URL to create a linked item (with a "download into package"
      offer where licensing allows).

## Editing UX (M3–M7)

- [ ] **Modern responsive UI** — works on a laptop half-screen; dark/light themes.
- [ ] **Keyboard-first editing** — command palette (Ctrl+K), arrow-key navigation
      across the question grid, Enter-to-edit, consistent shortcuts.
- [ ] **Drag-drop structure editing** — reorder rounds/themes/questions by drag;
      drag media from the sidebar into questions.
- [ ] **Live question preview (M5)** — play any question exactly as SIGame would
      (content timing, placements, answer reveal), powered by a TypeScript port of
      the question engine semantics (`si/src/Common/SIEngine.Core/`).
- [ ] **Package linter with autofix** — missing right answers, empty themes,
      oversized media, broken/orphaned refs, suspicious durations, non-quality
      extensions; "fix all" where safe. CLI exit codes for CI. _(M2: `siq
validate` covers the lint + exit codes; autofix pending)_
- [ ] **Round-table overview** — see the whole round as a SIGame-style board.

## Interop & sharing (M2+)

- [x] **Git-friendly unpacked format** — `siq unpack` / `siq pack`: a folder with
      pretty-printed XML + media files (logical names), so packages can live in git
      with reviewable diffs; byte-stable repack of the compact form.
- [ ] **JSON/YAML export & import** — automate package generation from scripts and
      spreadsheets. _(export done in M2: `siq export`; import pending)_
- [ ] **CSV / Google Sheets import** — author questions in a spreadsheet, import
      with a column-mapping wizard (CSV first; Sheets via file export).
- [ ] **Text import** — port of the original template-based txt converter.
      _(happy-path line format shipped in M2: `siq import txt`; the Spard
      template engine itself is explicitly out of scope)_
- [ ] **Shareable static web app** — the editor itself deploys to GitHub Pages;
      packages stay local. Project README documents a workflow for sharing packages
      via GitHub releases.

## Platform (M3–M7)

- [ ] **PWA offline mode** — installable, fully functional without network.
- [ ] **Standalone desktop (Tauri)** — Windows + Linux builds, `.siq` file
      association, native dialogs, native ffmpeg for fast media work.
- [x] **CLI for automation** — `siq` commands (new, validate, stats, pack, unpack,
      optimize, import, export) usable in CI and scripts.

## Future / explicitly out of near-term scope

- [ ] **Optional AI assistance** — theme/question generation behind a pluggable
      interface (bring-your-own-key), never required for any workflow. The original
      has a basic OpenAI integration; ours must also support local models (Ollama)
      if implemented.
- [ ] **Collaborative editing** — CRDT-based multi-user editing (Yjs). Far-future;
      requires rethinking autosave and identity. Single-user local-first remains
      the default.
- [ ] **SIStorage publishing** — direct upload to the public package storage, if a
      stable public API exists and CORS permits.
