# -*- coding: utf-8 -*-
"""Фото для части «Зона отдыха» блока «О клубе» (25.12.2026).

Источник: C:\\Users\\admin\\Downloads\\зоны отдыха (5 вертикальных фото 3:4 ~1087×1447):
  летняя беседка.jpg, мангал.jpg, теплый вагончик.jpg,
  можно погреться у печи.webp, парковка.webp
Результат: WebP q80 900×1200 в assets/img и draft/assets/img под новыми именами
about-rest-*.webp (старые about-gazebo/wagon/stove остаются в архиве).
В карточке галереи фото кадрируется в квадрат 1:1 по центру (CSS object-fit: cover); при
необходимости сдвиг задаётся через object-position у конкретной карточки.
"""
import os
import sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
SRC = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\admin\Downloads\зоны отдыха"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTS = [os.path.join(ROOT, "assets", "img"), os.path.join(ROOT, "draft", "assets", "img")]

ENTRIES = [
    ("летняя беседка.jpg", "about-rest-gazebo.webp"),
    ("мангал.jpg", "about-rest-mangal.webp"),
    ("теплый вагончик.jpg", "about-rest-wagon.webp"),
    ("можно погреться у печи.webp", "about-rest-stove.webp"),
    ("парковка.webp", "about-rest-parking.webp"),
]

for fn, out in ENTRIES:
    im = Image.open(os.path.join(SRC, fn)).convert("RGB")
    im = im.resize((900, 1200), Image.LANCZOS)
    for d in OUTS:
        p = os.path.join(d, out)
        im.save(p, "WEBP", quality=80, method=6)
    p0 = os.path.join(OUTS[0], out)
    print(fn, "->", out, im.size, os.path.getsize(p0) // 1024, "KB")
