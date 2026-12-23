# -*- coding: utf-8 -*-
"""Готовит зимнее фото для слайдера героя: кадр 4:3 (842×632), WebP q82, в assets/img и draft/assets/img."""
from pathlib import Path
from PIL import Image

SRC = Path(r"C:\Users\admin\Downloads\зимние фото\Зимняя засада у снежных шин.png")
ROOT = Path(r"D:\Projects\лазертаг\adrenalin-site")
TARGETS = [ROOT / "assets" / "img" / "hero-winter.webp", ROOT / "draft" / "assets" / "img" / "hero-winter.webp"]

im = Image.open(SRC).convert("RGB")
w, h = im.size
crop_h = round(w * 3 / 4)  # 4:3 — как окно слайдера
start = round((h - crop_h) * 0.48)  # фокус по вертикали 48%: шапка и обувь игрока в кадре
crop = im.crop((0, start, w, start + crop_h))

for out in TARGETS:
    crop.save(out, "WEBP", quality=82, method=6)
    print(f"{out.relative_to(ROOT)}: {out.stat().st_size // 1024} KB, {crop.size[0]}x{crop.size[1]}")
