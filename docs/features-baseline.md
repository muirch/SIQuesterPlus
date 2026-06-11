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
- [ ] New-package templates: Classic (rounds×themes×questions + final), Custom sizes, Empty **[M3]**
- [x] Open `.siq` (v5 and v4 with auto-upgrade) **[M1]**
- [x] Save / Save As, preserving unknown entries and media bytes **[M1]**
- [ ] Autosave + crash recovery **[M3]** _(ext: IndexedDB, survives tab kill)_
- [ ] Recent files list **[M3]**
- [ ] Package templates (save current as template) **[M7]**

## Structure editing

- [ ] Round CRUD + clone + reorder **[M3]**
- [ ] Theme CRUD + clone + reorder **[M3]**
- [ ] Question CRUD + clone + reorder **[M3]**
- [ ] Copy/paste of rounds/themes/questions (JSON clipboard) **[M3]**
- [ ] Undo / redo for all edits **[M3]**
- [ ] Batch price update per round (cost setters: base price × index) **[M3]**
- [ ] Sort / shuffle questions within a theme **[M7]**
- [ ] Tree view (full hierarchy) **[M3]**
- [ ] Flat/table view at package/round/theme/question scale **[M7]**

## Question editing

- [ ] All question types: default, simple, stake, stakeAll, secret,
      secretPublicPrice, secretNoQuestion, noRisk, forAll **[M1 model / M3 UI]**
- [ ] Type-specific params: theme, price (numberSet editor), selectionMode **[M3]**
- [ ] Content items: text / image / audio / video / html **[M1 model / M3 UI]**
- [ ] Placements (screen / replic / background), duration, waitForFinish **[M3]**
- [ ] Multi-step content ("join with next", sequential script) **[M3]**
- [ ] Right answers (multiple) + wrong answers **[M3]**
- [ ] Answer types: text, select (with options count), number (+deviation),
      point (+deviation), client-managed **[M3]**
- [ ] Answer content (separate answer screen media) **[M3]**
- [ ] Answer duration (time limit) **[M3]**
- [ ] Custom question scripts (read/preserve **[M1]**; visual editor **[M7]**)

## Metadata

- [ ] Package: name, id, restriction, date, publisher, contactUri, difficulty,
      logo, language, tags **[M1 model / M3 UI]**
- [ ] Info block at every level: authors, sources, comments, showmanComments **[M1/M3]**
- [ ] Global authors/sources registry (v5 `<global>`) **[M1 model / M7 UI]**
- [x] Quality-control flag (`quality.marker`) + validation against quality limits **[M1/M2]**

## Media management

- [ ] Four collections (Images/Audio/Video/Html): list, add, remove, rename **[M1 model / M3 UI]**
- [ ] Reference integrity: find broken refs, find orphaned files, remove unused **[M1 lib / M2 CLI / M3 UI]** _(M1+M2 done: `siq validate`)_
- [ ] File size display + quality-limit warnings **[M2/M3]** _(M2 done: `siq stats`, `siq validate --quality`)_
- [ ] External URL content items + bulk "download external media into package" **[M7]**
- [ ] Media usage navigation (which questions use this file) **[M3]**

## Search & statistics

- [ ] Full-package text search **[M3]**
- [ ] Search & replace **[M7]**
- [ ] Statistics: counts per round/theme, package size breakdown **[M2 CLI / M3 UI]** _(M2 done: `siq stats`)_
- [ ] Validation warnings (empty authors/sources, unmatched brackets, missing
      answers, broken links) **[M2/M3]** _(M2 done: `siq validate`)_

## Import / export

- [x] Text import with template/separator system (port of QTxtConverter happy path) **[M2]**
- [ ] XML import (bare content.xml) **[M2]** _(deferred from M2; trivial once needed — core reads bare content.xml)_
- [ ] YAML export / import **[M2]** _(M2 done: `siq export --format json|yaml`; import deferred)_
- [ ] Table/HTML/print-friendly export **[M7]**
- [ ] Merge another package into current **[M7]**
- [ ] SIStorage browse/import **(deferred — needs CORS/API review)**
- [ ] GPT-assisted generation **(ext, optional, M7+)**

## Application

- [ ] i18n: English + Russian UI **[M2 CLI / M3 web]** _(M2 done: full EN+RU CLI catalogs)_
- [ ] Settings persistence (theme, language, editor defaults) **[M3]**
- [ ] Light/dark theme **[M3]** _(ext: original has it too)_
- [ ] Spell check **(browser-native in web)** **[M3]**
- [ ] Question play preview **[M5]**

## Explicitly not ported

- Export to Steam Workshop (original integrates with Steam client)
- Print/XPS pipeline (replaced by browser print / HTML export)
- Windows-specific installer logic (replaced by web + Tauri)
