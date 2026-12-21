# -*- coding: utf-8 -*-
"""Готовит фото для блока «О клубе»: 900×1200 WebP (3:4)."""
from pathlib import Path
from PIL import Image

SRC = Path(r"D:\Projects\лазертаг\«О клубе»")
OUT = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img")
OUT.mkdir(parents=True, exist_ok=True)

mapping = {
    # фото-стена 4×2
    "ce15a676-7171-4285-9c5e-511fc6d52b25.jpg": "about-game",       # На площадке
    "Детский пикник под зелёным навесом.png": "about-gazebo",       # Беседка
    "Уютная игровая комната в деревянном домике.png": "about-wagon",# Вагончик с печкой
    "Кирпичная печь на чистом деревянном полу.png": "about-stove",  # Печь
    "Настольные игры в уютной деревянной комнате.png": "about-games", # Настольные игры
    "aee17c07-0bef-4156-9aee-b82ce524667b.jpg": "about-game-2",     # В укрытии
    "6410baa6-bd72-4451-92b8-08450045df4f.jpg": "about-game-3",     # На игре
    "1a6577e7-81a6-4b26-9029-6c4496e6a98b.jpg": "about-game-4",     # За покрышками
}

for fn, name in mapping.items():
    im = Image.open(SRC / fn).convert("RGB")
    if im.size != (900, 1200):
        im = im.resize((900, 1200), Image.LANCZOS)
    out = OUT / f"{name}.webp"
    im.save(out, "WEBP", quality=80, method=6)
    print(f"{fn} -> {out.name}: {out.stat().st_size // 1024} KB")
