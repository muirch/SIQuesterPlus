# SiQuester+

A modern editor and toolset for **SIGame** question packages (`.siq` files) — the
quiz game by [Vladimir Khil](https://github.com/VladimirKhil/SI).

SiQuester+ reimplements the original [SIQuester](https://github.com/VladimirKhil/SI)
editor as a TypeScript monorepo, and extends it with the things the original lacks:
in-editor **photo/video/audio editing**, a modern web UI, a scriptable CLI, and
cross-platform standalone builds (Windows + Linux).

> Status: **early development** — the core format library and the `siq` CLI
> are done; the web editor is next.

## Packages

| Path            | What it is                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `packages/core` | `.siq` read/write library — byte-compatible with the original format, runs in Node and the browser                             |
| `packages/cli`  | `siq` command-line tool (new, validate, stats, pack/unpack, media optimize, import/export), EN+RU output                       |
| `apps/web`      | React editor, pure client-side (your packages never leave your machine), IndexedDB autosave, EN+RU, deployable to GitHub Pages |
| `apps/desktop`  | Tauri wrapper for Windows/Linux — planned                                                                                      |

## Documentation

- [docs/architecture.md](docs/architecture.md) — system overview and data flow
- [docs/siq-format.md](docs/siq-format.md) — the SIQ format specification (the "format bible")
- [docs/features-baseline.md](docs/features-baseline.md) — feature parity checklist with the original SIQuester
- [docs/features-extended.md](docs/features-extended.md) — new features beyond the original
- [docs/roadmap.md](docs/roadmap.md) — development roadmap
- [docs/decisions.md](docs/decisions.md) — architecture decision records

## Development

Requirements: Node ≥ 24, pnpm ≥ 10.

```bash
pnpm install
pnpm test        # vitest across all packages
pnpm lint        # eslint
pnpm typecheck   # tsc --noEmit across all packages
pnpm format      # prettier
```

The original C# monorepo is expected as a read-only reference clone at `si/`
(git-ignored). It is the authoritative source for format behavior:

```bash
git clone https://github.com/VladimirKhil/SI.git si
```

## Compatibility promise

Packages produced by SiQuester+ must load in the real SIGame. The core library
is tested against golden fixtures taken from the original repository, including
a byte-identity test for `content.xml` re-emission. See
[docs/siq-format.md](docs/siq-format.md) for the rules.

## License

MIT. SiQuester+ is an independent reimplementation of SIQuester from the
[SI project](https://github.com/VladimirKhil/SI) by Vladimir Khil (MIT,
Copyright 2002–2020). Test fixtures and the format schema are derived from
that project. See [LICENSE](LICENSE).
