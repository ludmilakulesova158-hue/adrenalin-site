# -*- coding: utf-8 -*-
"""Готовит вертикальное фото вагончика для слайдера героя (1086×1448, WebP q80)."""
from pathlib import Path
from PIL import Image

SRC = Path(r"D:\Projects\лазертаг\«О клубе»\Уютная игровая комната в деревянном домике.png")
OUT = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img\hero-wagon.webp")

im = Image.open(SRC).convert("RGB")
print("source", im.size)
im.save(OUT, "WEBP", quality=80, method=6)
print(f"hero-wagon.webp: {OUT.stat().st_size // 1024} KB, {im.size[0]}x{im.size[1]}")
