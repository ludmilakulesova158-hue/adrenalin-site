// Generates 3 light logo concepts for «Лазертаг • Адреналин • Активный отдых»
// (SVG with outlined text + transparent PNG exports)
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';
import sharp from 'sharp';

const TOOLS = path.resolve('.');
const OUT_DRAFT = path.resolve('../draft/assets/brand');
const OUT_CLEAN = path.resolve('../assets/brand');
fs.mkdirSync(OUT_DRAFT, { recursive: true });
fs.mkdirSync(OUT_CLEAN, { recursive: true });

function parseFont(file) {
  const b = fs.readFileSync(path.join(TOOLS, file));
  const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  return opentype.parse(ab);
}
const fonts = {
  600: parseFont('Rubik-600.ttf'),
  700: parseFont('Rubik-700.ttf'),
  800: parseFont('Rubik-800.ttf'),
  900: parseFont('Rubik-900.ttf'),
};

function textPath(font, text, { x = 0, y = 0, size = 48, tracking = 0 }) {
  let cx = x;
  let d = '';
  let prev = null;
  const scale = size / font.unitsPerEm;
  for (const ch of text) {
    if (ch === ' ') {
      cx += (font.charToGlyph(' ').advanceWidth * scale) + tracking * size;
      prev = null;
      continue;
    }
    const glyph = font.charToGlyph(ch);
    if (prev) {
      try { cx += font.getKerningValue(prev, glyph) * scale; } catch {}
    }
    d += glyph.getPath(cx, y, size).toPathData(2);
    cx += glyph.advanceWidth * scale + tracking * size;
    prev = glyph;
  }
  return { d, width: cx - x - tracking * size };
}

// Text along a circular arc (top or bottom of a round badge)
function arcText(font, text, { cx, cy, radius, size, tracking = 0, position = 'top', color }) {
  const scale = size / font.unitsPerEm;
  const chars = [...text];
  const items = [];
  let total = 0;
  for (const ch of chars) {
    const glyph = ch === ' ' ? null : font.charToGlyph(ch);
    const base = ch === ' ' ? font.charToGlyph(' ') : glyph;
    if (glyph && items.length) {
      const prev = items[items.length - 1].glyph;
      if (prev) {
        try { total += font.getKerningValue(prev, glyph) * scale; } catch {}
      }
    }
    const adv = base.advanceWidth * scale;
    const advT = adv + tracking * size;
    items.push({ ch, glyph, adv, advT });
    total += advT;
  }
  total -= tracking * size;

  const totalAngle = total / radius;
  const dir = position === 'top' ? 1 : -1;
  const centerAngle = position === 'top' ? -Math.PI / 2 : Math.PI / 2;
  const startAngle = centerAngle - dir * (totalAngle / 2);
  let cur = 0;
  let out = '';
  for (const it of items) {
    const mid = startAngle + dir * ((cur + it.adv / 2) / radius);
    cur += it.advT;
    if (!it.glyph) continue;
    const px = cx + Math.cos(mid) * radius;
    const py = cy + Math.sin(mid) * radius;
    const rot = position === 'top' ? (mid * 180) / Math.PI + 90 : (mid * 180) / Math.PI - 90;
    const d = it.glyph.getPath(-it.adv / 2, 0, size).toPathData(2);
    out += `<path transform="translate(${px.toFixed(2)} ${py.toFixed(2)}) rotate(${rot.toFixed(2)})" d="${d}" fill="${color}"/>`;
  }
  return out;
}

const P = {
  navy: '#003153',
  ink: '#1F1F1F',
  paper: '#FFF8E9',
  sand: '#FBF5E8',
  green: '#3F7A46',
  greenDeep: '#2F6338',
  greenLight: '#7DB56B',
  sun: '#F4C542',
  sunDeep: '#E3AC25',
  sky: '#8FCBEA',
  skyDeep: '#5FAED6',
  wood: '#94693F',
};

// ---------- icons (local 0 0 96 96) ----------
function rays({ cx, cy, r1, r2, count, start = -90, sweep = 360, color, width = 4.6, round = true }) {
  let s = '';
  for (let i = 0; i < count; i++) {
    const a = ((start + (sweep * i) / count) * Math.PI) / 180;
    const x1 = (cx + Math.cos(a) * r1).toFixed(2);
    const y1 = (cy + Math.sin(a) * r1).toFixed(2);
    const x2 = (cx + Math.cos(a) * r2).toFixed(2);
    const y2 = (cy + Math.sin(a) * r2).toFixed(2);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-linecap="${round ? 'round' : 'butt'}"/>`;
  }
  return s;
}

// Concept 1 icon: sun + reticle
function iconSunReticle() {
  return `
  <g>
    ${rays({ cx: 48, cy: 47, r1: 34, r2: 45, count: 12, start: -75, color: P.sunDeep, width: 4.6 })}
    <circle cx="48" cy="47" r="30" fill="${P.sun}"/>
    <circle cx="48" cy="47" r="18.2" fill="none" stroke="${P.paper}" stroke-width="3.2"/>
    <g stroke="${P.paper}" stroke-width="3.2" stroke-linecap="round">
      <line x1="48" y1="22.5" x2="48" y2="34.5"/>
      <line x1="48" y1="59.5" x2="48" y2="71.5"/>
      <line x1="23.5" y1="47" x2="35.5" y2="47"/>
      <line x1="60.5" y1="47" x2="72.5" y2="47"/>
    </g>
    <circle cx="48" cy="47" r="4.4" fill="${P.green}"/>
  </g>`;
}

// Concept 3 icon: sun rising over green hills
function iconMeadow() {
  return `
  <g>
    ${rays({ cx: 48, cy: 43, r1: 24, r2: 33, count: 9, start: 196, sweep: 148, color: P.sunDeep, width: 4.6 })}
    <circle cx="48" cy="43" r="18.5" fill="${P.sun}"/>
    <path d="M3 70 C18 52 38 46 55 54 C69 60 82 62 93 66 L93 84 C76 88 56 88 36 85 C22 83 10 78 3 74 Z" fill="${P.greenLight}"/>
    <path d="M1 80 C20 68 40 68 56 74 C70 79 82 78 95 74 L95 88 C78 91 58 91 38 89 C22 87 10 85 1 82 Z" fill="${P.green}"/>
  </g>`;
}

function pill({ x, y, h, text, font, size, tracking, padX, fill, color }) {
  const t = textPath(font, text, { x: 0, y: 0, size, tracking });
  const w = t.width + padX * 2;
  const baseline = y + h / 2 + size * 0.345;
  const tp = textPath(font, text, { x: x + padX, y: baseline, size, tracking });
  return {
    svg: `<rect x="${x}" y="${y}" width="${w.toFixed(2)}" height="${h}" rx="${h / 2}" fill="${fill}"/><path d="${tp.d}" fill="${color}"/>`,
    width: w,
  };
}

// Растровое слово «Адреналин» из логотипа ВК, трассированное в вектор (см. trace_wordmark.py)
const wordData = JSON.parse(fs.readFileSync(path.join(TOOLS, 'word_path.json'), 'utf8'));
const wordD = wordData.d;
const WORD_VB = { w: wordData.w, h: wordData.h };

function wordmark({ x, y, width, fill = P.navy }) {
  const s = width / WORD_VB.w;
  return {
    svg: `<path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(4)})" d="${wordD}" fill="${fill}"/>`,
    height: WORD_VB.h * s,
  };
}

// Horizontal lockup: icon + 3 lines: ЛАЗЕРТАГ / Адреналин (шрифт как в логотипе ВК) / АКТИВНЫЙ ОТДЫХ
function buildHorizontal({ icon, bottom = 'text', iconSize = 104 }) {
  const padL = 8;
  const gap = 20;
  const textX = padL + iconSize + gap;
  const wordW = 252;
  const wordX = textX - 3;
  const wordY = bottom === 'pill' ? 38 : 40;
  const wm = wordmark({ x: wordX, y: wordY, width: wordW });
  const H = bottom === 'pill' ? 180 : 172;
  const iconY = Math.round((H - iconSize) / 2);

  const top = textPath(fonts[700], 'ЛАЗЕРТАГ', { x: textX + 1, y: 34, size: 16.5, tracking: 0.2 });

  let bottomSvg = '';
  let bottomW = 0;
  if (bottom === 'pill') {
    const p = pill({ x: textX, y: 143, h: 27, text: 'АКТИВНЫЙ ОТДЫХ', font: fonts[700], size: 12.6, tracking: 0.15, padX: 12, fill: P.green, color: P.paper });
    bottomSvg = p.svg;
    bottomW = p.width;
  } else {
    const b = textPath(fonts[700], 'АКТИВНЫЙ ОТДЫХ', { x: textX + 1, y: 158, size: 14.6, tracking: 0.175 });
    bottomSvg = `<path d="${b.d}" fill="${P.green}"/>`;
    bottomW = b.width;
  }
  const textW = Math.max(top.width, wordW, bottomW);
  const W = Math.ceil(textX + textW + 16);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Логотип: Лазертаг, Адреналин, активный отдых">
  <g transform="translate(${padL}, ${iconY}) scale(${(iconSize / 96).toFixed(4)})">${icon}</g>
  <path d="${top.d}" fill="${P.greenDeep}"/>
  ${wm.svg}
  ${bottomSvg}
</svg>`;
  return { svg, W, H };
}

// Concept 2: round emblem (light version of the VK logo: arc texts + sun-reticle + spiky wordmark)
function buildRoundBadge() {
  const S = 240;
  const cx = 120;
  const cy = 120;
  const topArc = arcText(fonts[700], 'ЛАЗЕРТАГ', { cx, cy, radius: 74, size: 19, tracking: 0.12, position: 'top', color: P.greenDeep });
  const bottomArc = arcText(fonts[700], 'АКТИВНЫЙ ОТДЫХ', { cx, cy, radius: 92.5, size: 14.4, tracking: 0.105, position: 'bottom', color: P.greenDeep });

  const iconSvg = iconSunReticle();
  const iconSize = 38;
  const iconScale = iconSize / 96;
  const iconX = cx - iconSize / 2;
  const iconY = 58;

  const wordW = 154;
  const wm = wordmark({ x: cx - wordW / 2, y: 102, width: wordW });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="Логотип: Лазертаг, Адреналин, активный отдых">
  <circle cx="${cx}" cy="${cy}" r="113" fill="${P.sun}"/>
  <circle cx="${cx}" cy="${cy}" r="102" fill="${P.sand}"/>
  <circle cx="${cx}" cy="${cy}" r="97" fill="none" stroke="${P.green}" stroke-opacity=".22" stroke-width="1.3"/>
  ${topArc}
  <g transform="translate(${iconX.toFixed(2)}, ${iconY}) scale(${iconScale.toFixed(4)})">${iconSvg}</g>
  ${wm.svg}
  <g>
    <circle cx="103" cy="178" r="2.6" fill="${P.sunDeep}"/>
    <circle cx="120" cy="178" r="2.6" fill="${P.green}"/>
    <circle cx="137" cy="178" r="2.6" fill="${P.skyDeep}"/>
  </g>
  ${bottomArc}
</svg>`;
  const iconOnly = svg;
  return { svg, iconSvg: iconOnly, W: S, H: S };
}

const wordSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORD_VB.w} ${WORD_VB.h}" width="${WORD_VB.w}" height="${WORD_VB.h}" role="img" aria-label="Адреналин"><path d="${wordD}" fill="${P.navy}"/></svg>`;

// ---------- build concepts ----------
const horizontal1 = buildHorizontal({ icon: iconSunReticle(), bottom: 'text' });
const round2 = buildRoundBadge();
const horizontal3 = buildHorizontal({ icon: iconMeadow(), bottom: 'pill' });

const concepts = [
  {
    id: 'concept-1-sun-reticle',
    title: 'Вариант 1. «Солнце-прицел»',
    svg: horizontal1.svg,
    iconSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${iconSunReticle()}</svg>`,
  },
  {
    id: 'concept-2-round-badge',
    title: 'Вариант 2. «Круглая эмблема»',
    svg: round2.svg,
    iconSvg: round2.iconSvg,
  },
  {
    id: 'concept-3-meadow',
    title: 'Вариант 3. «Поляна»',
    svg: horizontal3.svg,
    iconSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${iconMeadow()}</svg>`,
  },
];

// remove old files from previous logo set
const stale = ['concept-2-meadow.svg', 'concept-2-meadow-icon.svg', 'concept-3-sticker.svg', 'concept-3-sticker-icon.svg', 'concept-2-meadow.png', 'concept-2-meadow-icon.png', 'concept-3-sticker.png', 'concept-3-sticker-icon.png'];
for (const dir of [OUT_DRAFT, OUT_CLEAN]) {
  for (const f of stale) {
    try { fs.unlinkSync(path.join(dir, f)); } catch {}
  }
}

const manifest = [];
for (const c of concepts) {
  for (const dir of [OUT_DRAFT, OUT_CLEAN]) {
    fs.writeFileSync(path.join(dir, `${c.id}.svg`), c.svg, 'utf8');
    fs.writeFileSync(path.join(dir, `${c.id}-icon.svg`), c.iconSvg, 'utf8');
    fs.writeFileSync(path.join(dir, 'word-adrenalin.svg'), wordSvg, 'utf8');
  }
  const png = await sharp(Buffer.from(c.svg), { density: 288 }).png().toBuffer();
  fs.writeFileSync(path.join(OUT_DRAFT, `${c.id}.png`), png);
  const iconPng = await sharp(Buffer.from(c.iconSvg), { density: 384 }).png().toBuffer();
  fs.writeFileSync(path.join(OUT_DRAFT, `${c.id}-icon.png`), iconPng);
  manifest.push({ id: c.id, title: c.title });
  console.log(c.id, 'ok');
}
fs.writeFileSync(path.join(TOOLS, 'logo-manifest.json'), JSON.stringify(manifest, null, 2));
