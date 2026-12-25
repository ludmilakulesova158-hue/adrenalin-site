# -*- coding: utf-8 -*-
"""Фото «Смотровая скамья» в «Зону отдыха» (25.12.2026).

Источник: C:\\Users\\admin\\Downloads\\1c436161-e702-4daf-b758-88f1b06d3926.jpg (1087×1447).
Результат: about-rest-bench.webp 900×1200 (3:4), WebP q80, в assets/img и draft/assets/img.
"""
import os
import sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
SRC = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\admin\Downloads\1c436161-e702-4daf-b758-88f1b06d3926.jpg"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTS = [os.path.join(ROOT, "assets", "img"), os.path.join(ROOT, "draft", "assets", "img")]

im = Image.open(SRC).convert("RGB").resize((900, 1200), Image.LANCZOS)
for d in OUTS:
    p = os.path.join(d, "about-rest-bench.webp")
    im.save(p, "WEBP", quality=80, method=6)
    print("saved", p, os.path.getsize(p) // 1024, "KB")
