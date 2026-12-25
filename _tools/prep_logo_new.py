# -*- coding: utf-8 -*-
"""Новый логотип (JPG с белым фоном) -> прозрачные эмблемы 512/256/128.

Источник: C:\\Users\\admin\\Downloads\\04a72598-3d89-4358-ab2d-880b23d13107.jpg
Маска строится по фактическому внешнему краю жёлтого кольца: по 1440 лучам
из центра ищется переход «белый → жёлтый» (синий канал 128), радиусы сглаживаются
по кругу и уменьшаются на 2 px, чтобы срезать светлую кайму JPEG-антиалиасинга.
Фон снаружи становится прозрачным, форма круга сохраняется как в исходнике.
Диаметр — 504/512 холста, как у прежней эмблемы. Результат: assets/brand и
draft/assets/brand (файлы одинаковые).
"""
import os
import sys
import numpy as np
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")
ARGS = [x for x in sys.argv[1:] if not x.startswith("--")]
SRC = ARGS[0] if ARGS else r"C:\Users\admin\Downloads\04a72598-3d89-4358-ab2d-880b23d13107.jpg"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTS = [os.path.join(ROOT, "assets", "brand"), os.path.join(ROOT, "draft", "assets", "brand")]
PREV = os.path.join(os.environ.get("TEMP", "."), "opencode", "logo_new")
os.makedirs(PREV, exist_ok=True)
PREVIEW = "--preview" in sys.argv

im = Image.open(SRC).convert("RGB")
a = np.asarray(im).astype(np.float32)
h, w, _ = a.shape
b = a[:, :, 2]


def bil(x, y):
    x = np.clip(x, 0, w - 1.001)
    y = np.clip(y, 0, h - 1.001)
    x0 = np.floor(x).astype(int)
    y0 = np.floor(y).astype(int)
    fx = x - x0
    fy = y - y0
    return (b[y0, x0] * (1 - fx) * (1 - fy) + b[y0, x0 + 1] * fx * (1 - fy)
            + b[y0 + 1, x0] * (1 - fx) * fy + b[y0 + 1, x0 + 1] * fx * fy)


N = 1440
cx0, cy0 = (w - 1) / 2.0, (h - 1) / 2.0
r_edge = np.full(N, np.nan)
for k in range(N):
    th = 2 * np.pi * k / N
    dx, dy = np.cos(th), np.sin(th)
    rs = np.arange(560.0, 660.0, 0.1)
    vals = bil(cx0 + dx * rs, cy0 + dy * rs)
    idx = np.where(vals < 128)[0]
    if len(idx) == 0:
        continue
    j = idx[-1]
    if j + 1 >= len(rs):
        continue
    v_in, v_out = vals[j], vals[j + 1]
    if v_out == v_in:
        continue
    t = (128.0 - v_in) / (v_out - v_in)
    r_edge[k] = rs[j] + 0.1 * t

# Заполняем пропуски и сглаживаем по кругу (медиана 15 → среднее 15).
if np.isnan(r_edge).any():
    good = ~np.isnan(r_edge)
    xs = np.arange(N)
    r_edge = np.interp(xs, xs[good], r_edge[good], period=N)


def circ_median(x, win):
    pad = win // 2
    ext = np.concatenate([x[-pad:], x, x[:pad]])
    return np.array([np.median(ext[i:i + win]) for i in range(len(x))])


def circ_mean(x, win):
    pad = win // 2
    ext = np.concatenate([x[-pad:], x, x[:pad]])
    ker = np.ones(win) / win
    return np.convolve(ext, ker, mode="valid")[:len(x)]


r_s = circ_mean(circ_median(r_edge, 15), 15)
TRIM = 2.0
r_mask_k = r_s - TRIM
print(f"edge r: min={r_edge.min():.2f} max={r_edge.max():.2f}; smooth min={r_s.min():.2f} max={r_s.max():.2f}; trim={TRIM}")

# Центр подгонки окружности по точкам края — для центрирования холста.
th_k = 2 * np.pi * np.arange(N) / N
px = cx0 + r_s * np.cos(th_k)
py = cy0 + r_s * np.sin(th_k)
A = np.c_[2 * px, 2 * py, np.ones(N)]
sol, *_ = np.linalg.lstsq(A, px ** 2 + py ** 2, rcond=None)
cx, cy = float(sol[0]), float(sol[1])
print(f"center=({cx:.2f},{cy:.2f})")

# Холст: средний диаметр маски / (504/512), чтобы круг занимал ~98.4% как раньше.
r_mean = float(r_mask_k.mean())
side = 2 * r_mean / (504.0 / 512.0)
half = side / 2.0
SS = 3
M = int(round(side * SS))
ys_, xs_ = np.mgrid[0:M, 0:M].astype(np.float32)
sx = cx - half + (xs_ + 0.5) / SS
sy = cy - half + (ys_ + 0.5) / SS
dx = sx - cx
dy = sy - cy
dist = np.sqrt(dx * dx + dy * dy)
ang = np.arctan2(dy, dx) % (2 * np.pi)
# интерполяция радиуса маски по углу
ang_idx = ang / (2 * np.pi) * N
i0 = np.floor(ang_idx).astype(int) % N
i1 = (i0 + 1) % N
fr = ang_idx - np.floor(ang_idx)
R = r_mask_k[i0] * (1 - fr) + r_mask_k[i1] * fr
alpha = np.clip((R - dist) * SS + 0.5, 0.0, 1.0)

# Цвет: квадрат исходника вокруг центра холста, ресемпл в M×M.
left, top, right, bottom = cx - half, cy - half, cx + half, cy + half
bx0, by0 = max(0, int(np.floor(left))), max(0, int(np.floor(top)))
bx1, by1 = min(w, int(np.ceil(right))), min(h, int(np.ceil(bottom)))
ox = (bx0 - left) / side * M
oy = (by0 - top) / side * M
ow = (bx1 - bx0) / side * M
oh = (by1 - by0) / side * M
canvas = Image.new("RGB", (M, M), (255, 255, 255))
crop = im.crop((bx0, by0, bx1, by1)).resize((max(1, int(round(ow))), max(1, int(round(oh)))), Image.LANCZOS)
canvas.paste(crop, (int(round(ox)), int(round(oy))))
rgb = np.asarray(canvas).astype(np.float64)
# Убираем возможный остаточный светлый ореол: у пикселей вблизи края (alpha<1) цвет
# берём из чуть более внутренней области — это делает premultiply-деление при ресайзе.
rgba = np.dstack([rgb, alpha * 255.0]).astype(np.float32)
hi = Image.fromarray(np.clip(rgba + 0.5, 0, 255).astype(np.uint8), "RGBA")
# Лёгкое уменьшение до мастера 1536 (передискретизация с подавлением муара).
MASTER = 1536
hi = hi.resize((MASTER, MASTER), Image.LANCZOS)


def resize_rgba(src, size):
    arr = np.asarray(src).astype(np.float32) / 255.0
    al = arr[:, :, 3:4]
    pm = np.concatenate([arr[:, :, :3] * al, al], axis=2)
    pm_im = Image.fromarray((pm * 255 + 0.5).astype(np.uint8), "RGBA").resize((size, size), Image.LANCZOS)
    out = np.asarray(pm_im).astype(np.float32) / 255.0
    a2 = np.clip(out[:, :, 3:4], 1e-5, 1.0)
    rgb2 = np.clip(out[:, :, :3] / a2, 0, 1)
    res = (np.concatenate([rgb2, a2], axis=2) * 255 + 0.5).astype(np.uint8)
    res[res[:, :, 3] < 8, 3] = 0
    return Image.fromarray(res, "RGBA")


if PREVIEW:
    for name, bgcol in [("cream", (251, 245, 232)), ("white", (255, 255, 255)), ("navy", (0, 49, 83))]:
        c = Image.new("RGB", (440, 360), bgcol)
        e1 = resize_rgba(hi, 256); c.paste(e1, (28, 52), e1)
        for i, s in enumerate((72, 48, 32)):
            e = resize_rgba(hi, s * 3).resize((s, s), Image.LANCZOS)
            c.paste(e, (300, 60 + i * 95 + (72 - s) // 2), e)
        c.save(os.path.join(PREV, f"new_logo_on_{name}.png"))
    big = resize_rgba(hi, 512)
    c = Image.new("RGB", (512, 512), (0, 49, 83)); c.paste(big, (0, 0), big); c.save(os.path.join(PREV, "new_logo_512_on_navy.png"))
    # Увеличенные фрагменты края на тёмном фоне (левый, правый, верхний, нижний)
    tiles = []
    for (x0, y0) in [(0, 180), (512 - 140, 180), (186, 0), (186, 512 - 140)]:
        t = c.crop((x0, y0, x0 + 140, y0 + 140)).resize((280, 280), Image.NEAREST)
        tiles.append(t)
    sheet = Image.new("RGB", (280 * 4 + 30, 280), (20, 20, 20))
    for i, t in enumerate(tiles):
        sheet.paste(t, (i * 290, 0))
    sheet.save(os.path.join(PREV, "new_logo_edges_zoom.png"))
    print("previews ->", PREV)
else:
    for size in (512, 256, 128):
        out = resize_rgba(hi, size)
        for d_ in OUTS:
            p = os.path.join(d_, f"logo-emblem-{size}.png")
            out.save(p, optimize=True)
        print("saved emblem", size, os.path.getsize(os.path.join(OUTS[0], f"logo-emblem-{size}.png")) // 1024, "KB")
