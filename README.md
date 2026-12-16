# opencode-angry-dario

A tiny Dario Amodei hanging out in the OpenCode 2 TUI sidebar, just above
the project directory (`prepend` on the `sidebar.footer` slot).

One mood only: **mad**. He simmers, bursts into a tantrum, simmers again,
and every line he says is in caps.

The sprite is the community "Dario" Codex pet by user-6bb09cf5
([codex-pets.net/#/pets/dario](https://codex-pets.net/#/pets/dario)),
rendered as pre-extracted native images with ping-pong placements:
two overlapping `<image>` elements; the hidden one takes the next frame,
is shown, and only then is the old one hidden — verified in the renderer
output to emit transmit-new → put-new → delete-old, so the area is never
uncovered. Frames are flattened onto the sidebar colour, extracted once
from the stabilised, sharpened 2× sheet at plugin load.

## Commands

- `/dario` — show/hide Dario
- `/dario-poke` — poke him; he yells something

## Install

TUI-only plugin: add the directory (or package name) to `plugins` in
`~/.config/opencode/cli.json`.

Options: `intervalMs` (animation tick, default `120`), `enabled`.

## Develop

```sh
bun install
bun test          # sprite + mood logic
bun run typecheck
python3 scripts/build-sheet-stable.py   # face-stabilised sheet
python3 scripts/build-sheet-2x.py       # 2x sharpened sheet (runtime source)
```

Layout:

- `src/sprites.ts` — mad-only animation sequencing (simmer ↔ tantrum bursts)
- `src/mood.ts` — the quote pool
- `src/tui.tsx` — sidebar slot, ping-pong image renderer, loader, commands
- `assets/dario-spritesheet*.webp` — source sheets (original + stabilised + 2×)
