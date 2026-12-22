# -*- coding: utf-8 -*-
"""Готовит фото для блока «О клубе»: 900×1200 WebP (3:4)."""
from pathlib import Path
from PIL import Image

BASE = Path(r"D:\Projects\лазертаг\«О клубе»")
WINTER = Path(r"C:\Users\admin\Downloads\зимние фото")
GAMES = Path(r"C:\Users\admin\Downloads")
OUT = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img")
OUT.mkdir(parents=True, exist_ok=True)

# (путь к исходнику, имя без расширения, кроп в исходных пикселях или None)
entries = [
    # игра — лето
    (BASE / "ce15a676-7171-4285-9c5e-511fc6d52b25.jpg", "about-game", None),
    (BASE / "aee17c07-0bef-4156-9aee-b82ce524667b.jpg", "about-game-2", None),
    (BASE / "6410baa6-bd72-4451-92b8-08450045df4f.jpg", "about-game-3", None),
    # «За покрышками» — горизонтальный исходник 1280×960; режем вертикальный кадр 3:4 (720×960) по мальчику и покрышкам
    (BASE / "1a6577e7-81a6-4b26-9029-6c4496e6a98b.jpg", "about-game-4", (90, 0, 810, 960)),
    # игра — зима
    (WINTER / "Зимняя засада за деревянным укрытием.png", "about-winter-wood", None),
    (WINTER / "Зимняя засада у снежных шин.png", "about-winter-tires", (0, 330, 842, 1453)),
    # зона отдыха
    (BASE / "Детский пикник под зелёным навесом.png", "about-gazebo", None),
    (BASE / "Уютная игровая комната в деревянном домике.png", "about-wagon", None),
    (BASE / "печь.png", "about-stove", None),
    (BASE / "Настольные игры в уютной деревянной комнате.png", "about-games", None),
    # игра — новые фото от Юлии (22.12.2026), исходники 1440×1920 (3:4)
    (GAMES / "b0cbd98c-2014-4019-8a5d-2f3bf183def6.jpg", "about-tower", None),
    (GAMES / "Детский лазертаг за оградительной лентой.png", "about-trench", None),
]

for src, name, crop in entries:
    im = Image.open(src).convert("RGB")
    if crop:
        im = im.crop(crop)
    ratio = im.width / im.height
    if abs(ratio - 0.75) > 0.01:
        raise SystemExit(f"{src.name}: неожиданная пропорция {im.width}x{im.height} ({ratio:.3f}), нужен кроп 3:4")
    if im.size != (900, 1200):
        im = im.resize((900, 1200), Image.LANCZOS)
    out = OUT / f"{name}.webp"
    im.save(out, "WEBP", quality=80, method=6)
    print(f"{src.name} -> {out.name}: {out.stat().st_size // 1024} KB")
