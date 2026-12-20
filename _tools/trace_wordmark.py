"""Трассировка слова «Адреналин» из логотипа ВК (1080px) в вектор."""
import io
import re
import numpy as np
import cv2
import vtracer
from PIL import Image

SRC = r"C:\Users\admin\AppData\Local\Temp\opencode\adrenalin\hl2.jpg"
TMP = r"C:\Users\admin\AppData\Local\Temp\opencode\adrenalin"
TOOLS = r"."

im = Image.open(SRC).convert("RGB")
L, T, R, B = 15, 330, 1070, 800
crop = im.crop((L, T, R, B))
W, H = crop.size
arr = np.array(crop)
hsv = cv2.cvtColor(arr, cv2.COLOR_RGB2HSV)
hh, ss, vv = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
base = ((vv > 125) & (ss < 80)).astype(np.uint8) * 255
kk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
m = cv2.morphologyEx(base, cv2.MORPH_CLOSE, kk)
m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))

n, lab, stats, cent = cv2.connectedComponentsWithStats(m, connectivity=8)
clean = np.zeros_like(m)
for i in range(1, n):
    x, y, w, h, area = stats[i]
    if area < 5000:
        continue
    clean[lab == i] = 255
    print("keep comp", i, (int(x), int(y), int(w), int(h), int(area)))

# bounding box of the kept word
ys, xs = np.where(clean > 0)
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
pad = 6
x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
x1, y1 = min(W, x1 + pad), min(H, y1 + pad)
word = clean[y0:y1, x0:x1]
VW, VH = x1 - x0, y1 - y0
Image.fromarray(word).save(f"{TMP}\\word_final_mask.png")
Image.fromarray(255 - word).save(f"{TMP}\\word_final_inv.png")
print("word bbox viewBox:", VW, VH, "offset in crop:", x0, y0)

cfg = vtracer.Config()
cfg.mode = "spline"
cfg.filter_speckle = 12
cfg.corner_threshold = 60
cfg.length_threshold = 6.0
cfg.max_iterations = 10
cfg.splice_threshold = 45
cfg.path_precision = 2
vtracer.convert_file(f"{TMP}\\word_final_inv.png", f"{TMP}\\word_final_raw.svg", cfg)

raw = io.open(f"{TMP}\\word_final_raw.svg", encoding="utf-8").read()
all_paths = re.findall(r'<path d="([^"]+)" fill="(#[0-9A-Fa-f]{3,6})"', raw)
dark = [d for d, fill in all_paths if fill.upper() != "#FFFFFF"]
print("paths:", len(all_paths), "dark:", len(dark), "d len:", sum(len(d) for d in dark))
combined = " ".join(dark)
test_svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VW} {VH}" width="{VW}" height="{VH}">'
    f'<rect width="100%" height="100%" fill="#FBF5E8"/>'
    f'<path d="{combined}" fill="#003153"/></svg>'
)
io.open(f"{TOOLS}\\word_test.svg", "w", encoding="utf-8").write(test_svg)
import json
io.open(f"{TOOLS}\\word_path.json", "w", encoding="utf-8").write(json.dumps({"w": int(VW), "h": int(VH), "d": combined}))
print("wrote word_test.svg viewBox", VW, VH)
