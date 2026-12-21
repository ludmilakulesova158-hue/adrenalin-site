"""Готовит логотип «Лазертаг «Адреналин»_ активный отдых.png» для сайта: прозрачный фон + PNG 512/256/128.
Если у исходника нет прозрачности (белый фон), эмблема вырезается по овалу/кругу (по фактическим границам)."""
import numpy as np
import cv2
from PIL import Image

SRC = r"D:\Projects\лазертаг\Логотипы\Лазертаг «Адреналин»_ активный отдых.png"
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
    rgb = arr[:, :, :3].astype(np.int16)
    mn = rgb.min(axis=2)
    mx = rgb.max(axis=2)
    near_white = ((mn > 235) & ((mx - mn) < 20)).astype(np.uint8)
    ff = near_white.copy()
    h, w = ff.shape
    m2 = np.zeros((h + 2, w + 2), np.uint8)
    for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if ff[seed[1], seed[0]] == 1:
            cv2.floodFill(ff, m2, seed, 2)
    em = (ff != 2)
    # границы эмблемы по строкам/столбцам (отсекаем шум)
    rows = em.sum(axis=1)
    cols = em.sum(axis=0)
    ry_idx = np.where(rows > 4)[0]
    rx_idx = np.where(cols > 4)[0]
    cy = (ry_idx.min() + ry_idx.max()) / 2
    cx = (rx_idx.min() + rx_idx.max()) / 2
    ry = (ry_idx.max() - ry_idx.min() + 1) / 2 - 1.0
    rx = (rx_idx.max() - rx_idx.min() + 1) / 2 - 1.0
    print("opaque source; center", round(cx, 1), round(cy, 1), "rx", round(rx, 1), "ry", round(ry, 1))

    half = max(rx, ry)
    pad = 6
    side = int(round(2 * (half + pad)))
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    # центр эмблемы исходника -> центр холста
    ox = int(round(side / 2 - cx))
    oy = int(round(side / 2 - cy))
    src_rgba = im.convert("RGBA")
    layer = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    layer.paste(src_rgba, (ox, oy))

    # маска-эллипс с суперсэмплингом 4x и мягким краем ~1px
    ss = 4
    W = side * ss
    yy, xx = np.mgrid[0:W, 0:W].astype(np.float32)
    nx = (xx + 0.5) / ss - side / 2
    ny = (yy + 0.5) / ss - side / 2
    d = np.sqrt((nx / rx) ** 2 + (ny / ry) ** 2)
    sd = (1.0 - d) * min(rx, ry)  # приближённое расстояние до края в пикселях
    alpha = np.clip(sd / 1.2, 0, 1)
    alpha_small = cv2.resize(alpha, (side, side), interpolation=cv2.INTER_AREA)
    la = np.array(layer)
    la[:, :, 3] = (alpha_small * 255 + 0.5).astype(np.uint8)
    crop = Image.fromarray(la, "RGBA")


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
