# -*- coding: utf-8 -*-
"""Готовит фото для блока «Квесты» (набор 25.12.2026 из C:\\Users\\admin\\Downloads\\квесты1):
WebP в assets/img чистовика и черновика. 4 вертикальных 3:4 → 900px по ширине,
2 горизонтальных 4:3 → 1200px по ширине."""
from pathlib import Path
from PIL import Image

SRC = Path(r"C:\Users\admin\Downloads\квесты1")
OUTS = [
    Path(r"D:\Projects\лазертаг\adrenalin-site\assets\img"),
    Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img"),
]

# (исходник, имя без расширения, ширина результата)
# Пропорции сохраняются: портреты → 900×1197..1200, горизонтали → 1200×900 и 1200×918.
entries = [
    ("7ab838ab-abfa-48c0-b42b-150d03358b54.jpg", "quest-quadro", 1200),      # горизонтальное: кубики и миска, зелёная беседка
    ("22b655a0-1ddd-45bf-93db-7abf44e52abd.jpg", "quest-labyrinth", 900),    # вертикальное: жёлтый диск-лабиринт с оранжевыми шнурами
    ("5c63f7ac-c55a-41f4-85cd-0f62193a0296.jpg", "quest-matrix", 900),       # вертикальное: деревянные ключи на тёмном поле
    ("1a200a97-6ae5-43e2-b7f4-19d70cfd2a99.jpg", "quest-break", 900),        # вертикальное: общий план, дети за столом в голубой беседке
    ("54f8bcd5-8a7d-492c-81b1-0d47ba13ca6b.jpg", "quest-map", 900),          # вертикальное: деревянная карта-пазл с островом
    ("865e383f-f527-4bf4-9141-842e31d4dea2.jpg", "quest-gems", 1200),        # горизонтальное: доска с цветными шариками, голубая беседка
]

for out_dir in OUTS:
    out_dir.mkdir(parents=True, exist_ok=True)

for src_name, name, width in entries:
    src = SRC / src_name
    im = Image.open(src).convert("RGB")
    height = round(width * im.height / im.width)
    im = im.resize((width, height), Image.LANCZOS)
    for out_dir in OUTS:
        out = out_dir / f"{name}.webp"
        im.save(out, "WEBP", quality=80, method=6)
    print(f"{src_name} -> {name}.webp: {im.width}x{im.height}, {out.stat().st_size // 1024} KB (x2)")
