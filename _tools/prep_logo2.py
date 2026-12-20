"""Готовит логотип 2.png (из Логотипы) для сайта: квадрат по эмблеме + PNG 512 и 256 с корректным альфа-краем."""
import io
import numpy as np
from PIL import Image

SRC = r"D:\Projects\лазертаг\Логотипы\2.png"
OUTS = [r"..\draft\assets\brand", r"..\assets\brand"]

im = Image.open(SRC).convert("RGBA")
a = np.array(im)[:, :, 3]
ys, xs = np.where(a > 64)
cx = (xs.min() + xs.max()) / 2
cy = (ys.min() + ys.max()) / 2
half = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2 + 8
x0, x1 = int(round(cx - half)), int(round(cx + half))
y0, y1 = int(round(cy - half)), int(round(cy + half))
x0, y0 = max(0, x0), max(0, y0)
x1, y1 = min(im.width, x1), min(im.height, y1)
crop = im.crop((x0, y0, x1, y1))
print("crop", (x0, y0, x1, y1), "->", crop.size)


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
    # убрать едва заметную полупрозрачную «пыль» по краю
    res[res[:, :, 3] < 10, 3] = 0
    return Image.fromarray(res, "RGBA")


for size, name in [(512, "logo-adrenalin-512.png"), (256, "logo-adrenalin-256.png"), (128, "logo-adrenalin-128.png")]:
    out = resize_rgba(crop, size)
    for d in OUTS:
        out.save(f"{d}\\{name}", optimize=True)
    print(name, "saved")
