"""Готовит обработанные фото площадки для слайдера: 1280×960, WebP."""
from pathlib import Path
from PIL import Image

SRC = Path(r"D:\Projects\лазертаг\фото лето\обработанные фото")
OUT = Path(r"D:\Projects\лазертаг\adrenalin-site\draft\assets\img")
OUT.mkdir(parents=True, exist_ok=True)

# файл клиента -> имя слайда
mapping = {
    "Пейнтбольная битва под открытым небом.png": "hero-shields",   # слайд 1: два игрока за щитами, небо
    "Пейнтбольное поле под облачным небом.png": "hero-field",      # слайд 2: поле с покрышками и щитами
    "Детская игра в пейнтбол на природе.png": "hero-trench",        # слайд 3: игроки на поле с окопом
    "Пейнтбольное поле из жёлтого укрытия.png": "hero-tower",      # слайд 4: вид из-за жёлтого укрытия
}

for fn, name in mapping.items():
    im = Image.open(SRC / fn).convert("RGB")
    if im.size != (1280, 960):
        im = im.resize((1280, 960), Image.LANCZOS)
    out = OUT / f"{name}.webp"
    im.save(out, "WEBP", quality=80, method=6)
    print(f"{fn} -> {out.name}: {out.stat().st_size // 1024} KB")
