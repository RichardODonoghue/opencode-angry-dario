#!/usr/bin/env python3
"""Make the 2x sharpened spritesheet used by the image renderer.

Input defaults to the face-stabilised sheet (build-sheet-stable.py).

The sidebar sprite box is ~30x19 cells (~300x380 physical px in kitty), so
a 155x198 source would be upscaled by the terminal. Extracting from a 2x
sheet (310x396 per cell crop, exactly the placement pixel size) lets the
terminal downscale instead of upscale, and a mild unsharp pass restores
crispness lost to the webp encode.

Usage: python3 scripts/build-sheet-2x.py [in.webp] [out.webp]
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

src = Path(sys.argv[1] if len(sys.argv) > 1 else "assets/dario-spritesheet-stable.webp")
out = Path(sys.argv[2] if len(sys.argv) > 2 else "assets/dario-spritesheet-2x.webp")
im = Image.open(src).convert("RGBA")
big = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
# Gentle unsharp only: the sheet is already stabilised, and stacking a
# median filter on top smoothed the face into mush. Sharpen RGB only;
# keep alpha edges intact.
a = big.split()[3]
sharp = big.convert("RGB").filter(ImageFilter.UnsharpMask(radius=1.0, percent=90, threshold=4)).convert("RGBA")
sharp.putalpha(a)
sharp.save(out, lossless=True)
print(f"wrote {out} {sharp.size}")
