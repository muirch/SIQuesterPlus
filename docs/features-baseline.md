# Feature baseline — parity with the original SIQuester

Inventory of user-facing features of the original SIQuester (from
`si/src/SIQuester/`, mainly `SIQuester.ViewModel/Workspaces/QDocument.cs`,
`Items/*ViewModel.cs`, `Workspaces/Sidebar/*`). Each item is tagged with the
milestone where we reach parity. Unchecked = not yet implemented in SiQuester+.

Legend: **[M1]** core lib · **[M2]** CLI · **[M3]** web editor MVP · **[M4]** media
· **[M5]** preview · **[M7]** polish. _(ext)_ = we go beyond the original, see
[features-extended.md](features-extended.md).

## Document lifecycle

- [x] Create package (name, author) with correct v5 defaults **[M1]**
- [x] New-package templates: Classic (rounds×themes×questions + final), Custom sizes, Empty **[M3]**
- [x] Open `.siq` (v5 and v4 with auto-upgrade) **[M1]**
- [x] Save / Save As, preserving unknown entries and media bytes **[M1]**
- [x] Autosave + crash recovery **[M3]** _(ext: IndexedDB, survives tab kill)_
- [ ] Recent files list **[M3]** _(deferred; needs persisted FS handles)_
- [ ] Package templates (save current as template) **[M7]**

## Structure editing

- [x] Round CRUD + clone + reorder **[M3]**
- [x] Theme CRUD + clone + reorder **[M3]**
- [x] Question CRUD + clone + reorder **[M3]**
- [ ] Copy/paste of rounds/themes/questions (JSON clipboard) **[M3]** _(deferred to a follow-up)_
- [x] Undo / redo for all edits **[M3]**
- [ ] Batch price update per round (cost setters: base price × index) **[M3]** _(deferred to a follow-up)_
- [ ] Sort / shuffle questions within a theme **[M7]**
- [x] Tree view (full hierarchy) **[M3]**
- [ ] Flat/table view at package/round/theme/question scale **[M7]**

## Question editing

- [x] All question types: default, simple, stake, stakeAll, secret,
      secretPublicPrice, secretNoQuestion, noRisk, forAll **[M1 model / M3 UI]**
- [x] Type-specific params: theme, price (numberSet editor), selectionMode **[M3]**
- [x] Content items: text / image / audio / video / html **[M1 model / M3 UI]**
- [x] Placements (screen / replic / background), duration, waitForFinish **[M3]**
- [x] Multi-step content (ordered content items per question/answer) **[M3]**
- [x] Right answers (multiple) + wrong answers **[M3]**
- [x] Answer types: text, select (with options count), number (+deviation),
      point (+deviation), client-managed **[M3]**
- [x] Answer content (separate answer screen media) **[M3]**
- [x] Answer duration (time limit) **[M3]**
- [ ] Custom question scripts (read/preserve **[M1]**; visual editor **[M7]**)

## Metadata

- [x] Package: name, id, restriction, date, publisher, contactUri, difficulty,
      logo, language, tags **[M1 model / M3 UI]**
- [x] Info block at every level: authors, sources, comments, showmanComments **[M1/M3]**
- [ ] Global authors/sources registry (v5 `<global>`) **[M1 model / M7 UI]**
- [x] Quality-control flag (`quality.marker`) + validation against quality limits **[M1/M2]**

## Media management

- [x] Four collections (Images/Audio/Video/Html): list, add, remove, rename **[M1 model / M3 UI]**
- [x] Reference integrity: find broken refs, find orphaned files, remove unused **[M1 lib / M2 CLI / M3 UI]** _(validation panel surfaces both; per-file usage count in media panel)_
- [x] File size display + quality-limit warnings **[M2/M3]** _(M2: `siq stats`/`siq validate --quality`; M3: media panel sizes + validation panel)_
- [ ] External URL content items + bulk "download external media into package" **[M7]**
- [ ] Media usage navigation (which questions use this file) **[M3]** _(usage count shown; jump-to-question deferred)_

## Search & statistics

- [ ] Full-package text search **[M3]**
- [ ] Search & replace **[M7]**
- [ ] Statistics: counts per round/theme, package size breakdown **[M2 CLI / M3 UI]** _(M2 done: `siq stats`)_
- [x] Validation warnings (empty authors/sources, unmatched brackets, missing
      answers, broken links) **[M2/M3]** _(M2: `siq validate`; M3: validation panel with click-to-navigate)_

## Import / export

- [x] Text import with template/separator system (port of QTxtConverter happy path) **[M2]**
- [ ] XML import (bare content.xml) **[M2]** _(deferred from M2; trivial once needed — core reads bare content.xml)_
- [ ] YAML export / import **[M2]** _(M2 done: `siq export --format json|yaml`; import deferred)_
- [ ] Table/HTML/print-friendly export **[M7]**
- [ ] Merge another package into current **[M7]**
- [ ] SIStorage browse/import **(deferred — needs CORS/API review)**
- [ ] GPT-assisted generation **(ext, optional, M7+)**

## Application

- [x] i18n: English + Russian UI **[M2 CLI / M3 web]** _(M2: CLI catalogs; M3: full EN+RU web UI)_
- [x] Settings persistence (theme, language) **[M3]** _(localStorage)_
- [x] Light/dark theme **[M3]** _(ext: original has it too)_
- [x] Spell check **(browser-native in web)** **[M3]**
- [ ] Question play preview **[M5]**

## Explicitly not ported

- Export to Steam Workshop (original integrates with Steam client)
- Print/XPS pipeline (replaced by browser print / HTML export)
- Windows-specific installer logic (replaced by web + Tauri)
