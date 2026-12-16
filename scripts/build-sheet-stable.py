#!/usr/bin/env python3
"""Repair one-frame dropouts in the face region of each pose set.

The spritesheet is AI-generated, so thin features (the glasses frames)
sometimes drop out for a single pose and come back. A temporal median
fixes that but BLENDS genuinely different poses (a tilting head becomes a
cursed average), so this script only touches a pixel when:

  - the previous and next poses AGREE on it (they are the same feature), and
  - the current pose deviates strongly from both.

Such a pixel is a one-frame dropout and is replaced by the neighbours'
average. Everything else is left exactly as drawn. Frames are aligned to
a common origin first so breathing doesn't register as deviation.

Writes assets/dario-spritesheet-stable.webp (same 8x9 atlas layout).

Usage: python3 scripts/build-sheet-stable.py [in.webp] [out.webp]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CELL_W, CELL_H = 192, 208
CROP = (18, 5, 18 + 155, 5 + 198)
FACE_Y = (0.30, 0.62)
FACE_X = (0.12, 0.88)
# The glasses band gets a much tighter threshold: its thin frame lines are
# exactly what flickers, and the simmer poses barely move inside this box.
GLASSES_Y = (0.33, 0.53)
GLASSES_X = (0.16, 0.84)

# row -> (mode, pose count, ...). The simmer only breathes, so a temporal
# median is safe and much more effective there. The tantrum rows tilt the
# head between poses; a median blends those angles into something cursed,
# so they only get one-frame-dropout repair.
SETS = {
    6: ("median", 6, 26),
}


def alpha_origin(im: Image.Image) -> tuple[int, int]:
    a = np.asarray(im)[:, :, 3]
    ys, xs = np.nonzero(a >= 96)
    if len(xs) == 0:
        return (0, 0)
    return (int(xs.min()), int(ys.min()))


def shift(im: Image.Image, dx: int, dy: int) -> Image.Image:
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (dx, dy))
    return out


def process_row(sheet: Image.Image, row: int, spec) -> int:
    mode = spec[0]
    if mode == "median":
        return median_row(sheet, row, spec[1], spec[2])
    return repair_row(sheet, row, spec[1], spec[2], spec[3])


def _aligned(sheet: Image.Image, row: int, count: int):
    cells = []
    for c in range(count):
        cell = sheet.crop((c * CELL_W, row * CELL_H, (c + 1) * CELL_W, (row + 1) * CELL_H))
        cells.append(cell.crop(CROP))
    origins = [alpha_origin(c) for c in cells]
    rx = int(np.median([o[0] for o in origins]))
    ry = int(np.median([o[1] for o in origins]))
    aligned = [np.asarray(shift(c, rx - ox, ry - oy)).astype(np.int16) for c, (ox, oy) in zip(cells, origins)]
    return cells, origins, (rx, ry), aligned


def _write_back(sheet: Image.Image, row: int, cells, origins, ref, processed) -> None:
    for i, arr in enumerate(processed):
        back = shift(Image.fromarray(arr.astype(np.uint8)), -(ref[0] - origins[i][0]), -(ref[1] - origins[i][1]))
        # Composite over the ORIGINAL cell using the processed alpha as
        # mask: keeps the original RGB under fully transparent pixels
        # (upscaling bleeds that colour into edges).
        final = cells[i].copy()
        final.paste(back, (0, 0), back)
        base = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
        base.paste(final, CROP[:2])
        sheet.paste(base, (i * CELL_W, row * CELL_H))


def median_row(sheet: Image.Image, row: int, count: int, threshold: int) -> int:
    cells, origins, ref, aligned = _aligned(sheet, row, count)
    stack = np.stack(aligned)
    med = np.median(stack, axis=0)
    h, w = med.shape[:2]
    y0, y1 = int(h * FACE_Y[0]), int(h * FACE_Y[1])
    x0, x1 = int(w * FACE_X[0]), int(w * FACE_X[1])
    gy0, gy1 = int(h * GLASSES_Y[0]), int(h * GLASSES_Y[1])
    gx0, gx1 = int(w * GLASSES_X[0]), int(w * GLASSES_X[1])
    fixed = 0
    out = []
    for a in aligned:
        cur = a.copy()
        reg = cur[y0:y1, x0:x1, :3]
        m = med[y0:y1, x0:x1, :3]
        th = np.full(reg.shape[:2], threshold)
        th[gy0 - y0 : gy1 - y0, gx0 - x0 : gx1 - x0] = min(threshold, 10)
        replace = np.abs(reg - m).max(axis=2) > th
        fixed += int(replace.sum())
        reg[replace] = m[replace]
        cur[y0:y1, x0:x1, :3] = np.clip(reg, 0, 255)
        out.append(cur)
    _write_back(sheet, row, cells, origins, ref, out)
    return fixed


def repair_row(sheet: Image.Image, row: int, count: int, threshold: int, agree_tol: int) -> int:
    cells, origins, ref, aligned = _aligned(sheet, row, count)
    h, w = aligned[0].shape[:2]
    y0, y1 = int(h * FACE_Y[0]), int(h * FACE_Y[1])
    x0, x1 = int(w * FACE_X[0]), int(w * FACE_X[1])

    fixed = 0
    n = len(aligned)
    out = []
    for i in range(n):
        cur = aligned[i].copy()
        prev = aligned[(i - 1) % n]
        nxt = aligned[(i + 1) % n]
        cp = cur[y0:y1, x0:x1, :3]
        pp = prev[y0:y1, x0:x1, :3]
        nn = nxt[y0:y1, x0:x1, :3]
        neighbours_agree = np.abs(pp - nn).max(axis=2) <= agree_tol
        deviates = (np.abs(cp - pp).max(axis=2) > threshold) & (np.abs(cp - nn).max(axis=2) > threshold)
        repair = neighbours_agree & deviates
        fixed += int(repair.sum())
        patch = cp.copy()
        patch[repair] = ((pp[repair].astype(int) + nn[repair].astype(int)) // 2).astype(np.int16)
        cur[y0:y1, x0:x1, :3] = np.clip(patch, 0, 255)
        out.append(cur)
    _write_back(sheet, row, cells, origins, ref, out)
    return fixed


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/dario-spritesheet.webp")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "assets/dario-spritesheet-stable.webp")
    if not src.exists():
        sys.exit(
            f"missing {src}: download the original spritesheet from "
            "https://codex-pets.net/#/pets/dario (the Dario pet by "
            "user-6bb09cf5) and pass its path, e.g.:\n"
            "  python3 scripts/build-sheet-stable.py /path/to/spritesheet.webp"
        )
    sheet = Image.open(src).convert("RGBA").copy()
    total = 0
    for row, spec in SETS.items():
        total += process_row(sheet, row, spec)
    sheet.save(out, lossless=True)
    print(f"wrote {out} ({total} dropout pixels repaired)")


if __name__ == "__main__":
    main()
