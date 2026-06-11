# Roadmap

Milestones are sequential; each has a hard acceptance gate. Feature details live in
[features-baseline.md](features-baseline.md) and
[features-extended.md](features-extended.md).

| M                          | Deliverable                                                                                                                                                         | Acceptance gate                                                                                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M0 — Bootstrap** ✅      | Repo scaffolding: git, CLAUDE.md, `.claude/settings.json`, docs, pnpm workspace, lint/typecheck/test toolchain, CI, fixtures, `escape.ts` port                      | `pnpm install && pnpm lint && pnpm typecheck && pnpm test` green; CI workflow present; fixtures committed; `si/` git-ignored                                                                                                      |
| **M1 — Core library** ✅   | `@siquesterplus/core` complete: model, saxes reader, .NET-compatible writer, zip container, v4→v5 upgrade, media collections, hashes, validate, stats               | **Byte-identical** re-emit of `SIGameTestNew.siq` content.xml; semantic round-trip on all fixtures; v4 upgrade matches §5 of siq-format.md; 150 MB synthetic package saves with bounded memory; coverage ≥ 90% on `xml/` + `zip/` |
| **M2 — CLI** ✅            | `siq` binary: `new`, `validate`, `stats`, `unpack`, `pack`, `media optimize` (native ffmpeg), `import txt`, `export json\|yaml`                                     | End-to-end on fixtures; `validate` exit codes usable in CI; `unpack → pack` byte-stable content.xml; EN+RU output                                                                                                                 |
| **M3 — Web editor MVP** ✅ | apps/web: open/edit/save `.siq`; tree navigation; question editor (all types); metadata; media list; undo/redo; IndexedDB autosave; i18n EN+RU; GitHub Pages deploy | A package edited in the browser **loads in real SIGame**; autosave restores after tab kill; deployed URL works offline-ish (assets cached)                                                                                        |
| **M4 — Media editing**     | Image crop/resize/compress; audio/video trim with waveform/timeline; ffmpeg.wasm transcode; "Optimize package"                                                      | Optimizing a fixture package reduces size, stays valid, plays in SIGame; all processing client-side                                                                                                                               |
| **M5 — Preview/play**      | Question playback engine port (content steps, durations, answer flow) + live preview pane                                                                           | Every question type previews per SIGame behavior on a demo package                                                                                                                                                                |
| **M6 — Desktop**           | Tauri apps for Windows + Linux; `.siq` association; native dialogs + ffmpeg sidecar                                                                                 | Installers build in CI; open-from-file-manager works on both OSes                                                                                                                                                                 |
| **M7 — Polish**            | PWA install; keyboard-first pass; flat/table view; search&replace; remaining baseline parity; full i18n audit; perf pass                                            | Lighthouse PWA installable; every baseline item checked or explicitly deferred with reason                                                                                                                                        |

## M2 CLI command sketch

```
siq new <file.siq> --name --author [--rounds 3 --themes 6 --questions 5] [--template classic|empty]
siq validate <file.siq> [--quality] [--xsd] [--json]     # semantic lint + advisory XSD; exit 1 on errors
siq stats <file.siq> [--json]                            # counts, media sizes, hash status
siq unpack <file.siq> <dir> [--pretty]                   # git-friendly folder (logical names, pretty XML copy)
siq pack <dir> <file.siq>                                # inverse; re-escapes names, stores media uncompressed
siq media optimize <file.siq> [-o out.siq] [--images webp] [--audio opus] [--video mp4]
siq import txt <in.txt> -o <out.siq> [--template <tpl>]
siq export <file.siq> --format json|yaml -o <out>
```

## Standing stretch goals

- **CI .NET oracle**: GitHub Actions job with the .NET SDK + a tiny C# harness that
  `SIDocument.Load()`s every package our tests write (true cross-validation against
  the upstream library). Target: alongside M1.
- **Upstream sync check**: periodic diff of `si/src/Common/SIPackages` against the
  pinned commit to catch format changes upstream.
