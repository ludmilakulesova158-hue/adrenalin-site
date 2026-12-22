# -*- coding: utf-8 -*-
"""Готовит фото для блока «Квесты»: кроп под плитки коллажа + WebP (в draft/assets/img)."""
from pathlib import Path
from PIL import Image

SRC = Path(r"C:\Users\admin\Downloads\Квесты")
OUT = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img")
OUT.mkdir(parents=True, exist_ok=True)

# (исходник, имя без расширения, кроп в исходных пикселях, итоговый размер)
# Пропорции плиток: A — высокая 0.42; B — широкая 1.65; C/D/E/F — портретные ~0.79.
entries = [
    # A: высокая плитка слева (2 ряда) — цветные камешки на дощечках
    ("gpt-image-2.6-flare (medium)_a_Улучши_качество_этог (1).png", "quest-gems", (28, 0, 813, 1869), (660, 1572)),
    # B: широкое горизонтальное фото — кубики и миска
    ("gpt-image-2.6-flare (medium)_a_Улучши_качество_этог (2).png", "quest-quadro", (0, 100, 1448, 978), (1200, 727)),
    # C: деревянные ключи на чёрном поле
    ("seedream-5.0-lite_b_Улучши_качество_этог.webp", "quest-matrix", (0, 58, 1728, 2245), (760, 962)),
    # D: оранжевые шнуры и жёлтый диск-лабиринт
    ("gpt-image-2.6-flare (medium)_a_Улучши_качество_этог (3).png", "quest-labyrinth", (0, 30, 1086, 1404), (720, 911)),
    # E: деревянная карта-пазл с островом
    ("gpt-image-2.6-flare (medium)_a_Улучши_качество_этог (4).png", "quest-map", (0, 300, 842, 1366), (720, 911)),
    # F: общий план — ребята за столом в голубом шатре
    ("gpt-image-2.6-flare (medium)_a_Улучши_качество_этог.png", "quest-break", (0, 30, 1086, 1404), (720, 911)),
]

for src_name, name, crop, size in entries:
    src = SRC / src_name
    im = Image.open(src).convert("RGB")
    if crop:
        im = im.crop(crop)
    im = im.resize(size, Image.LANCZOS)
    out = OUT / f"{name}.webp"
    im.save(out, "WEBP", quality=80, method=6)
    print(f"{src_name} -> {out.name}: {im.width}x{im.height}, {out.stat().st_size // 1024} KB")
