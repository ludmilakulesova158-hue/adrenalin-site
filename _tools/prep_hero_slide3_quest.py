# -*- coding: utf-8 -*-
"""Замена 3-го слайда главного экрана (25.12.2026): «Командный квест».

Источник: C:\\Users\\admin\\Downloads\\1c838263-89a2-4900-a6f5-838f5ba46bb0.jpg (1087×1446).
Результат: hero-3-quest.webp 1050×1400 (3:4), WebP q80, в assets/img и draft/assets/img.
В слайдере (рамка 4:3) кадр кадрируется object-fit: cover с --focus: 50% 64%.
"""
import os
import sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
SRC = sys.argv[1] if len(sys.argv) > 1 else r"C:\Users\admin\Downloads\1c838263-89a2-4900-a6f5-838f5ba46bb0.jpg"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTS = [os.path.join(ROOT, "assets", "img"), os.path.join(ROOT, "draft", "assets", "img")]

im = Image.open(SRC).convert("RGB").resize((1050, 1400), Image.LANCZOS)
for d in OUTS:
    p = os.path.join(d, "hero-3-quest.webp")
    im.save(p, "WEBP", quality=80, method=6)
    print("saved", p, os.path.getsize(p) // 1024, "KB")
