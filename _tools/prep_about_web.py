# -*- coding: utf-8 -*-
"""Облегчает 12 фото блока «О клубе» для быстрой загрузки.

Берёт текущие 900×1200 (и 1200×900 у about-game-tower) WebP из assets/img,
уменьшает до 600×800 (tower — 800×600), сохраняет WebP quality=76, method=6
в корень сайта и в draft/assets/img. Запуск: python -X utf8 _tools/prep_about_web.py
"""
import os
import sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "assets", "img")
OUT_DIRS = [os.path.join(ROOT, "assets", "img"), os.path.join(ROOT, "draft", "assets", "img")]

FILES = [
    ("about-game-trench.webp", (600, 800)),
    ("about-game-bomb.webp", (600, 800)),
    ("about-game-point.webp", (600, 800)),
    ("about-game-winter.webp", (600, 800)),
    ("about-game-camo.webp", (600, 800)),
    ("about-game-tower.webp", (800, 600)),
    ("about-rest-gazebo.webp", (600, 800)),
    ("about-rest-mangal.webp", (600, 800)),
    ("about-rest-bench.webp", (600, 800)),
    ("about-rest-wagon.webp", (600, 800)),
    ("about-rest-stove.webp", (600, 800)),
    ("about-rest-parking.webp", (600, 800)),
]

total_before = 0
total_after = 0
for name, size in FILES:
    src = os.path.join(SRC_DIR, name)
    before = os.path.getsize(src)
    with Image.open(src) as im:
        rgb = im.convert("RGB")
        if rgb.size != size:
            rgb = rgb.resize(size, Image.LANCZOS)
        for d in OUT_DIRS:
            rgb.save(os.path.join(d, name), "WEBP", quality=76, method=6)
    after = os.path.getsize(src)
    total_before += before
    total_after += after
    print(f"{name:24s} {size[0]}x{size[1]}  {before // 1024:4d} KB -> {after // 1024:3d} KB")
print(f"Итого: {total_before // 1024} KB -> {total_after // 1024} KB")
