# -*- coding: utf-8 -*-
"""Готовит фото для блока «О клубе»: 900×1200 WebP (3:4)."""
from pathlib import Path
from PIL import Image

SRC = Path(r"D:\Projects\лазертаг\«О клубе»")
OUT = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img")
OUT.mkdir(parents=True, exist_ok=True)

mapping = {
    "ce15a676-7171-4285-9c5e-511fc6d52b25.jpg": "about-game",
    "Детский пикник под зелёным навесом.png": "about-gazebo",
    "Уютная игровая комната в деревянном домике.png": "about-wagon",
    "Кирпичная печь на чистом деревянном полу.png": "about-stove",
}

for fn, name in mapping.items():
    im = Image.open(SRC / fn).convert("RGB")
    if im.size != (900, 1200):
        im = im.resize((900, 1200), Image.LANCZOS)
    out = OUT / f"{name}.webp"
    im.save(out, "WEBP", quality=80, method=6)
    print(f"{fn} ({im.size[0]}x{im.size[1]}) -> {out.name}: {out.stat().st_size // 1024} KB")
