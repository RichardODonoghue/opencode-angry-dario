// The community "Dario" Codex pet (by user-6bb09cf5, codex-pets.net),
// rendered from his sheet by scripts/build-sheet-stable.py (face
// stabilisation) and scripts/build-sheet-2x.py (2x sharpened sheet).
//
// One mood only: MAD. He simmers on the WAITING row (breathing), then
// bursts into a TANTRUM (WAVING arm-up shouting + JUMPING bounce), then
// simmers again.
//
// Frame order per sequence is a seeded random walk over its frames
// (adjacent poses only, random direction flips and holds).

export type Mood = "mad"

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Random-walk index sequence: neighbouring frames only, flips + holds. */
function walkSequence(len: number, seed: number, steps = 96): number[] {
  const rng = mulberry32(seed)
  const seq = [0]
  let idx = 0
  let dir = 1
  for (let i = 1; i < steps; i++) {
    if (rng() < 0.16) dir *= -1
    if (rng() < 0.14) {
      seq.push(idx) // hold this pose a beat
      continue
    }
    let next = idx + dir
    if (next < 0 || next >= len) {
      dir *= -1
      next = idx + dir
    }
    idx = next
    seq.push(idx)
  }
  return seq
}

const CELL_SEQ: Record<"tantrum" | "simmer", [number, number][]> = {
  tantrum: [[3, 1], [3, 2], [3, 3], [3, 2], [4, 1], [4, 2], [4, 3], [4, 4], [4, 0]],
  simmer: [0, 1, 2, 3, 4, 5].map((c) => [6, c] as [number, number]),
}

const SEQ = {
  tantrum: { cells: CELL_SEQ.tantrum, walk: walkSequence(CELL_SEQ.tantrum.length, 33), per: 1 },
  simmer: { cells: CELL_SEQ.simmer, walk: walkSequence(CELL_SEQ.simmer.length, 66), per: 3 },
}

/** Every atlas cell used (for pre-extraction). */
export const ALL_CELLS: [number, number][] = [
  ...new Set(Object.values(CELL_SEQ).flat().map(([r, c]) => `${r},${c}`)),
].map((k) => k.split(",").map(Number) as [number, number])

/** Tantrum burst: 42 ticks (~5s) of every 100 (~12s), then simmer again. */
export function inTantrum(tick: number): boolean {
  return ((tick % 100) + 100) % 100 < 42
}

export interface FrameOptions {
  /** Animation clock (ticks, 120ms each). */
  tick?: number
}

/** Atlas [row, col] to show at a tick. */
export function frameCell(opts: FrameOptions = {}): [number, number] {
  const tick = opts.tick ?? 0
  const key = inTantrum(tick) ? "tantrum" : "simmer"
  const { cells, walk, per } = SEQ[key]
  const block = Math.floor(Math.max(0, tick) / per)
  return cells[walk[block % walk.length]!]!
}
