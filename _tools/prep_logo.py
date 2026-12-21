r"""Новый логотип «Адреналин» (вариант B2, генерация gpt-image-2) -> PNG 512/256/128 с прозрачностью.

Исходник: D:/Projects/лазертаг/_logo_work/logo-b2-arc-inside.png (1254×1254, кремовый фон).
Скрипт находит внешнюю границу жёлтого обода, режет эмблему по эллипсу
с антиалиасингом и сохраняет PNG в draft/assets/brand и assets/brand.
"""
import numpy as np
import cv2
from PIL import Image

SRC = r"D:\Projects\лазертаг\_logo_work\logo-b2-arc-inside.png"
OUTS = [r"..\draft\assets\brand", r"..\assets\brand"]
NAME = "logo-emblem"

im = Image.open(SRC).convert("RGB")
arr = np.asarray(im).astype(np.int16)
bg = np.median(np.concatenate([arr[:8, :8].reshape(-1, 3), arr[:8, -8:].reshape(-1, 3),
                               arr[-8:, :8].reshape(-1, 3), arr[-8:, -8:].reshape(-1, 3)]), axis=0)
diff = np.abs(arr - bg).sum(axis=2)
mask = diff > 60
ys, xs = np.where(mask)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
rx, ry = (x1 - x0 + 1) / 2.0, (y1 - y0 + 1) / 2.0
print("bg", bg, "bbox", (x0, y0, x1, y1), "center", (cx, cy), "rx", rx, "ry", ry)

half = max(rx, ry)
pad = 12.0
side = int(round(2 * (half + pad)))
left = int(round(cx - side / 2))
top = int(round(cy - side / 2))
crop = im.crop((left, top, left + side, top + side)).convert("RGBA")

# Центр эллипса в координатах кропа
ecx = cx - left
ecy = cy - top
ss = 4
W = side * ss
yy, xx = np.mgrid[0:W, 0:W].astype(np.float32)
nx = (xx + 0.5) / ss - ecx
ny = (yy + 0.5) / ss - ecy
d = np.sqrt((nx / rx) ** 2 + (ny / ry) ** 2)
sd = (1.0 - d) * min(rx, ry)
alpha = np.clip(sd / 1.2, 0, 1)
alpha_small = cv2.resize(alpha, (side, side), interpolation=cv2.INTER_AREA)
la = np.array(crop)
la[:, :, 3] = (alpha_small * 255 + 0.5).astype(np.uint8)
crop = Image.fromarray(la, "RGBA")


def resize_rgba(src, size):
    a = np.asarray(src).astype(np.float32) / 255.0
    alpha = a[:, :, 3:4]
    rgb = a[:, :, :3] * alpha
    pm = Image.fromarray((np.concatenate([rgb, alpha], axis=2) * 255 + 0.5).astype(np.uint8), "RGBA")
    pm = pm.resize((size, size), Image.LANCZOS)
    out = np.asarray(pm).astype(np.float32) / 255.0
    a2 = np.clip(out[:, :, 3:4], 1e-5, 1.0)
    rgb2 = np.clip(out[:, :, :3] / a2, 0, 1)
    res = (np.concatenate([rgb2, out[:, :, 3:4]], axis=2) * 255 + 0.5).astype(np.uint8)
    res[res[:, :, 3] < 8, 3] = 0
    return Image.fromarray(res, "RGBA")


for size in (512, 256, 128):
    out = resize_rgba(crop, size)
    for d_ in OUTS:
        out.save(f"{d_}\\{NAME}-{size}.png", optimize=True)
    print(f"{NAME}-{size}.png saved")
