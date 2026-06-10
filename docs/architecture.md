# Architecture

## Goals

- **Byte-compatible `.siq` tooling.** Packages produced here must load in the real
  SIGame and the original SIQuester. The format is owned by the upstream C# project;
  we follow it exactly (see [siq-format.md](siq-format.md)).
- **Local-first.** Everything runs on the user's machine: the web editor is a static
  site, the CLI is a local tool. Packages never leave the device unless the user
  exports/shares them.
- **One core, many shells.** A single format library powers the CLI, the web editor,
  and the desktop wrapper.

## Non-goals

- Reimplementing the game itself (SIGame), the game server, or online play.
- A hosted backend. If a cloud feature ever appears, it must remain optional.

## Package topology

```
                ┌────────────────────┐
                │  @siquesterplus/core│   .siq model + read/write + validate
                │  (packages/core)    │   runs in Node AND browser
                └─────────┬──────────┘
            ┌─────────────┼──────────────┐
            ▼             ▼              ▼
   ┌────────────┐  ┌─────────────┐ ┌──────────────┐
   │ packages/  │  │  apps/web   │ │ apps/desktop │
   │ cli (M2)   │  │  (M3+)      │ │ (Tauri, M6)  │
   │ `siq` tool │  │ React+Vite  │ │ wraps web app│
   └────────────┘  └─────────────┘ └──────────────┘
```

**Dependency rules**

- `core` has zero UI dependencies and no Node-only APIs outside `*.node.ts` adapters.
  It uses platform-neutral primitives: `Blob`, Web Streams, `TextEncoder/Decoder`,
  WebCrypto (`crypto.subtle`).
- Apps never parse XML or zip structures themselves — all format work goes through
  `core`. If an app needs a new format capability, it is added to `core` with tests.
- `cli` may use Node APIs freely and shells out to **native ffmpeg** for media work.
- `web` uses **ffmpeg.wasm** for media work; everything client-side.

## Data flow (editor)

```
.siq file (Blob)
   │  zip.js ZipReader — central-directory random access, media stays on disk
   ▼
SiqContainer (lazy entry map, logical names unescaped)
   │  saxes SAX parse of content.xml only (~50 KB)
   ▼
Package model (plain mutable POJOs, Maps with insertion order)
   │  edited via Zustand store (web) / direct mutation (cli)
   ▼
XML writer (hand-rolled, byte-compatible with .NET XmlWriter)
   │  streaming save: new content.xml + untouched entries copied store-level
   ▼
.siq file (Blob)  ──► File System Access API / download / fs write
```

- **Autosave (web):** IndexedDB stores the source Blob reference + the serialized
  content.xml (and changed media blobs) — never a full re-zip per keystroke.
- **Memory rule:** a 150 MB package must never be fully buffered. Reads are lazy
  per-entry; saves stream entry-by-entry (O(one entry) memory).

## Runtime targets

- **Node ≥ 24** (CLI, tests). Gives `fs.openAsBlob()`, WebCrypto, fetch.
- **Evergreen browsers** (web). File System Access API is Chromium-only —
  every save path goes through a `saveBlob()` abstraction with download fallback.
- **Tauri 2** (desktop, M6) wrapping the built web app with native dialogs,
  `.siq` file association, and native ffmpeg sidecar.

## The `si/` reference

The original C# monorepo is cloned read-only at `si/` (git-ignored, pinned to
commit `87fb6563`). It is the **authoritative spec**:

- Format behavior: `si/src/Common/SIPackages/`
- Playback semantics (for preview mode): `si/src/Common/SIEngine.Core/`
- Editor feature reference: `si/src/SIQuester/`

Never edit it. When it is missing (fresh clone of this repo), re-clone:
`git clone https://github.com/VladimirKhil/SI.git si`. Format facts must be
codified into [siq-format.md](siq-format.md) and fixture-backed tests — code
must never depend on `si/` at runtime or build time.

## Testing strategy

1. **Golden byte-identity** — load `SIGameTestNew.siq`, re-emit content.xml,
   assert byte equality with the original (proves writer parity with .NET).
2. **Semantic round-trip** — read → write → re-read → deep-equal, all fixtures.
3. **Write idempotence** — write → read → write → byte-equal for mutated models.
4. **Container fidelity** — entry names, uncompressed media, unknown entries preserved.
5. **Advisory XSD validation** — `siq_5.xsd` via libxml2-wasm (two known upstream
   schema bugs; never a hard gate).
6. **(Stretch) CI .NET oracle** — a GitHub Actions job loads our outputs with the
   upstream `SIPackages` library. Local machines never need .NET.
