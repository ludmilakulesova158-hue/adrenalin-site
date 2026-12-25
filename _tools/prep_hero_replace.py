# -*- coding: utf-8 -*-
"""Фото для слайдера главного экрана (замена 25.12.2026).

Источник: C:\\Users\\admin\\Downloads\\замена\\1.jpg … 6.jpg — порядок по номерам.
1–2 (4:3) сохраняются 1280×960; 3–5 (3:4) — 1050×1400; 6 (зимнее) — 841×1870 без кропа
(в слайдере 4:3 кадрируется object-fit: cover + --focus). Результат — WebP q80
в assets/img и draft/assets/img.
"""
import os
import sys
from PIL import Image, ImageOps

SRC = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\admin\Downloads\замена"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTS = [os.path.join(ROOT, "assets", "img"), os.path.join(ROOT, "draft", "assets", "img")]

ENTRIES = [
    ("1.jpg", "hero-1-tower.webp", (1280, 960)),
    ("2.jpg", "hero-2-battle.webp", (1280, 960)),
    ("3.jpg", "hero-3-trench.webp", (1050, 1400)),
    ("4.jpg", "hero-4-shield.webp", (1050, 1400)),
    ("5.jpg", "hero-5-team.webp", (1050, 1400)),
    ("6.jpg", "hero-6-winter.webp", None),
]

for fn, out, target in ENTRIES:
    im = Image.open(os.path.join(SRC, fn)).convert("RGB")
    if target:
        im = ImageOps.fit(im, target, method=Image.LANCZOS, centering=(0.5, 0.5))
    for d in OUTS:
        p = os.path.join(d, out)
        im.save(p, "WEBP", quality=80, method=6)
    print(fn, "->", out, im.size, os.path.getsize(os.path.join(OUTS[0], out)) // 1024, "KB")
