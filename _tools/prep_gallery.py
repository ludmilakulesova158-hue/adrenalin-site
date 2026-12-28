# -*- coding: utf-8 -*-
"""Подготовка фото для блока «Наши фото» (черновик).

Берёт 11 исходных JPG из D:\\Projects\\лазертаг\\галерея, приводит к единым
размерам и сохраняет WebP в draft/assets/img/gallery/.
Оригиналы не изменяются. Запуск: python -X utf8 _tools/prep_gallery.py
"""
import hashlib
import io
import os
import sys
from PIL import Image, ImageOps

sys.stdout.reconfigure(encoding="utf-8")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(os.path.dirname(ROOT), "галерея")
OUT_DIR = os.path.join(ROOT, "draft", "assets", "img", "gallery")

# исходник (GUID-имя из папки «галерея») -> (имя WebP, ширина, высота)
MAP = [
    ("296ab2f1-ae81-4886-9f37-c1be88b585c3.jpg", "gallery-team.webp", 1200, 900),
    ("44b3cd17-73fb-4e65-9165-d9d070d746ce.jpg", "gallery-victory.webp", 900, 1198),
    ("959bfdfb-4eb7-446e-a357-348bfb391040.jpg", "gallery-girls.webp", 900, 1198),
    ("0651fb56-ddad-4381-9392-94496395ef11.jpg", "gallery-spools.webp", 900, 1198),
    ("426af255-b7ca-44fd-b5c8-1cae06777c3d.jpg", "gallery-yellow-fort.webp", 900, 1198),
    ("606a7fed-82e6-4778-ae91-21b061370a8c.jpg", "gallery-blue-fort.webp", 900, 1198),
    ("56165a34-8d79-4a30-922a-21bfa3465921.jpg", "gallery-autumn.webp", 900, 1198),
    ("e2bf29d5-ced9-4de4-b943-c4d2866e789f.jpg", "gallery-blue-team.webp", 900, 1198),
    ("902560b2-59bb-4868-b63a-c0a24d20d8fd.jpg", "gallery-cone.webp", 900, 1198),
    ("9b0b54e9-e736-42f8-84ee-f7c905c96379.jpg", "gallery-grass.webp", 900, 1198),
    ("5684a4da-2f7c-444f-a94e-ba37bfa3283d.jpg", "gallery-shed.webp", 900, 1198),
]


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        h.update(f.read())
    return h.hexdigest()


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    existing = {}
    img_dir = os.path.join(ROOT, "draft", "assets", "img")
    for name in os.listdir(img_dir):
        p = os.path.join(img_dir, name)
        if os.path.isfile(p):
            existing[md5(p)] = name

    total = 0
    for src_name, out_name, w, h in MAP:
        src = os.path.join(SRC_DIR, src_name)
        if not os.path.isfile(src):
            raise SystemExit("Нет исходника: " + src)
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            fitted = ImageOps.fit(im, (w, h), method=Image.LANCZOS, centering=(0.5, 0.5))
            dst = os.path.join(OUT_DIR, out_name)
            fitted.save(dst, "WEBP", quality=75, method=6)
        size = os.path.getsize(dst)
        total += size
        hsh = md5(dst)
        dup = existing.get(hsh)
        print(f"{out_name:26s} {w}x{h}  {size / 1024:6.1f} KB" + (f"  DUP {dup}" if dup else ""))
    print(f"Итого: {len(MAP)} файлов, {total / 1024:.0f} KB -> {OUT_DIR}")


if __name__ == "__main__":
    main()
