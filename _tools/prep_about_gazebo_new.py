# -*- coding: utf-8 -*-
"""Замена фото «Летняя беседка» (about-rest-gazebo.webp) по просьбе Юлии 29.12.2026.

Исходник: D:\\Downloads\\90a96d38-22d4-49df-9d16-0e387e1d7b95.jpg (1089×1445).
Результат: 600×800 WebP quality=76, method=6 — как остальные фото «О клуба»,
в assets/img и draft/assets/img. Оригинал не изменяется.
"""
import os
import sys
from PIL import Image, ImageOps

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = r"D:\Downloads\90a96d38-22d4-49df-9d16-0e387e1d7b95.jpg"
OUTS = [os.path.join(ROOT, "assets", "img"), os.path.join(ROOT, "draft", "assets", "img")]
NAME = "about-rest-gazebo.webp"

with Image.open(SRC) as im:
    im = ImageOps.exif_transpose(im).convert("RGB")
    fitted = ImageOps.fit(im, (600, 800), method=Image.LANCZOS, centering=(0.5, 0.5))
    for d in OUTS:
        p = os.path.join(d, NAME)
        fitted.save(p, "WEBP", quality=76, method=6)
        print(p, fitted.size, os.path.getsize(p) // 1024, "KB")
