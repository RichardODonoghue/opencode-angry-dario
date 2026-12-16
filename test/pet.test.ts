import { describe, expect, test } from "bun:test"
import { ALL_CELLS, frameCell, inTantrum } from "../src/sprites.ts"
import { lineFor } from "../src/mood.ts"

describe("sprites (mad only)", () => {
  test("tantrum burst alternates with simmer on a 100-tick cycle", () => {
    expect(inTantrum(0)).toBe(true)
    expect(inTantrum(41)).toBe(true)
    expect(inTantrum(42)).toBe(false)
    expect(inTantrum(99)).toBe(false)
    expect(inTantrum(100)).toBe(true)
    expect(inTantrum(-5)).toBe(false)
  })

  test("frameCell stays in the right rows for each phase", () => {
    for (let tick = 0; tick < 42; tick++) {
      const [row] = frameCell({ tick })
      expect([3, 4]).toContain(row) // tantrum: waving + jumping rows
    }
    for (let tick = 42; tick < 100; tick++) {
      const [row] = frameCell({ tick })
      expect(row).toBe(6) // simmer: waiting row
    }
    expect(frameCell()).toEqual(frameCell({ tick: 0 }))
    expect(frameCell({ tick: -3 })).toEqual([6, 0]) // (-3 mod 100 = 97) is simmer phase
  })

  test("animation wanders (seeded random walk, not a simple loop)", () => {
    // simmer sequence index walk: adjacent steps only, not a plain cycle
    const cols = Array.from({ length: 19 }, (_, b) => frameCell({ tick: 42 + b * 3 })[1]) // ticks 42..96: simmer only
    expect(new Set(cols).size).toBeGreaterThan(1)
    expect(cols).not.toEqual(Array.from({ length: 19 }, (_, b) => b % 6))
    for (let i = 1; i < cols.length; i++) {
      expect(Math.abs(cols[i]! - cols[i - 1]!)).toBeLessThanOrEqual(1)
    }
  })

  test("atlas cells cover every cell the sequences can show", () => {
    expect(ALL_CELLS.length).toBe(14) // 6 simmer + 8 unique tantrum
    for (let tick = 0; tick < 200; tick++) {
      expect(ALL_CELLS).toContainEqual(frameCell({ tick }))
    }
  })
})

describe("mood lines", () => {
  test("every line is caps, fits the sidebar, and rotates", () => {
    const seen = new Set<string>()
    for (let tick = 0; tick < 4000; tick += 10) seen.add(lineFor(tick))
    expect(seen.size).toBeGreaterThan(10)
    for (const line of seen) {
      expect(line.length).toBeLessThanOrEqual(36)
      expect(line).toBe(line.toUpperCase())
    }
    expect(lineFor(-5)).toBe(lineFor(0))
  })
})
