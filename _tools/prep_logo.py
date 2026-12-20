"""Готовит логотип 7.png (из Логотипы) для сайта: круглая маска + PNG 512/256/128 с корректным альфа-краем.
Если у исходника нет прозрачности (белый фон), эмблема вырезается по кругу."""
import os
import numpy as np
import cv2
from PIL import Image

SRC = r"D:\Projects\лазертаг\Логотипы\7.png"
OUTS = [r"..\draft\assets\brand", r"..\assets\brand"]
NAME = "logo-emblem"

im = Image.open(SRC).convert("RGBA")
arr = np.array(im)
a0 = arr[:, :, 3]
transparent_bg = a0[0, 0] < 200 and a0[-1, -1] < 200 and a0[0, -1] < 200

if transparent_bg:
    ys, xs = np.where(a0 > 64)
    cx = (xs.min() + xs.max()) / 2
    cy = (ys.min() + ys.max()) / 2
    half = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 + 8
    x0, x1 = max(0, int(round(cx - half))), min(im.width, int(round(cx + half)))
    y0, y1 = max(0, int(round(cy - half))), min(im.height, int(round(cy + half)))
    crop = im.crop((x0, y0, x1, y1))
    print("transparent source; crop", (x0, y0, x1, y1), "->", crop.size)
else:
    # белый непрозрачный фон: вырезаем круг по контуру эмблемы
    rgb = arr[:, :, :3].astype(int)
    nw = (rgb.min(axis=2) < 242).astype(np.uint8) * 255
    cnts, _ = cv2.findContours(nw, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cnts, key=cv2.contourArea)[:, 0, :]
    (cx, cy), r_enc = cv2.minEnclosingCircle(c.astype(np.float32))
    d = np.sqrt((c[:, 0] - cx) ** 2 + (c[:, 1] - cy) ** 2)
    R = float(np.median(d))
    print("opaque source; center", round(cx, 1), round(cy, 1), "R", round(R, 1), "r_enc", round(r_enc, 1))

    pad = 6
    x0, y0 = int(round(cx - R - pad)), int(round(cy - R - pad))
    side = int(round(2 * (R + pad)))
    base = Image.new("RGB", (im.width, im.height), (255, 255, 255))
    base.paste(im.convert("RGB"), (0, 0))
    crop_rgb = base.crop((x0, y0, x0 + side, y0 + side)).convert("RGBA")

    # круглая маска с суперсэмплингом 4x и мягким краем ~1px
    ss = 4
    W = side * ss
    yy, xx = np.mgrid[0:W, 0:W].astype(np.float32)
    dist = np.sqrt((xx - (cx - x0) * ss) ** 2 + (yy - (cy - y0) * ss) ** 2)
    alpha = np.clip((R * ss - dist) / (1.2 * ss), 0, 1)
    alpha_small = cv2.resize(alpha, (side, side), interpolation=cv2.INTER_AREA)
    ca = np.array(crop_rgb)
    ca[:, :, 3] = (alpha_small * 255 + 0.5).astype(np.uint8)
    crop = Image.fromarray(ca, "RGBA")


def resize_rgba(src, size):
    arr = np.asarray(src).astype(np.float32) / 255.0
    alpha = arr[:, :, 3:4]
    rgb = arr[:, :, :3] * alpha  # premultiply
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
    for d in OUTS:
        out.save(f"{d}\\{NAME}-{size}.png", optimize=True)
    print(f"{NAME}-{size}.png saved")
