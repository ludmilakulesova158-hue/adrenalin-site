// Generates 3 light logo concepts (SVG with outlined text + transparent PNG exports)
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

const P = {
  navy: '#003153',
  ink: '#1F1F1F',
  paper: '#FFF8E9',
  green: '#3F7A46',
  greenDeep: '#2F6B3A',
  greenLight: '#7DB56B',
  grass: '#4C8A4F',
  sun: '#F4C542',
  sunDeep: '#F0B93A',
  sky: '#8FCBEA',
  skyDeep: '#5FAED6',
  wood: '#8A5A36',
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

// Concept 1: sun + reticle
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

// Concept 2: sun rising over green hills
function iconMeadow() {
  return `
  <g>
    ${rays({ cx: 48, cy: 43, r1: 24, r2: 33, count: 9, start: 196, sweep: 148, color: P.sunDeep, width: 4.6 })}
    <circle cx="48" cy="43" r="18.5" fill="${P.sun}"/>
    <path d="M3 70 C18 52 38 46 55 54 C69 60 82 62 93 66 L93 84 C76 88 56 88 36 85 C22 83 10 78 3 74 Z" fill="${P.greenLight}"/>
    <path d="M1 80 C20 68 40 68 56 74 C70 79 82 78 95 74 L95 88 C78 91 58 91 38 89 C22 87 10 85 1 82 Z" fill="${P.green}"/>
  </g>`;
}

// Concept 3: round landscape sticker with sun-reticle
function iconSticker() {
  return `
  <defs>
    <clipPath id="badgeClip"><circle cx="48" cy="48" r="43"/></clipPath>
  </defs>
  <g clip-path="url(#badgeClip)">
    <rect x="0" y="0" width="96" height="96" fill="${P.sky}"/>
    ${rays({ cx: 59, cy: 35, r1: 19.5, r2: 26, count: 10, start: -90, color: P.sun, width: 3.4 })}
    <circle cx="59" cy="35" r="14.5" fill="${P.sun}"/>
    <circle cx="59" cy="35" r="7.6" fill="none" stroke="${P.paper}" stroke-width="2.3"/>
    <g stroke="${P.paper}" stroke-width="2.3" stroke-linecap="round">
      <line x1="59" y1="22.4" x2="59" y2="28.2"/>
      <line x1="59" y1="41.8" x2="59" y2="47.6"/>
      <line x1="46.4" y1="35" x2="52.2" y2="35"/>
      <line x1="65.8" y1="35" x2="71.6" y2="35"/>
    </g>
    <circle cx="59" cy="35" r="2" fill="${P.navy}"/>
    <path d="M-4 60 C14 46 34 44 52 54 C66 62 82 60 100 54 L100 100 L-4 100 Z" fill="${P.greenLight}"/>
    <path d="M-2 76 C18 62 38 62 56 70 C72 77 86 74 100 68 L100 100 L-2 100 Z" fill="${P.green}"/>
  </g>
  <circle cx="48" cy="48" r="43" fill="none" stroke="${P.navy}" stroke-width="2.2" opacity=".14"/>
  `;
}

// ---------- lockups ----------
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

function buildLogo({ icon, word, wordFont, wordSize, wordTrack, subText, subMode, subFont, subSize, subTrack, colors, iconSize = 96 }) {
  const padL = 8;
  const gap = 22;
  const textX = padL + iconSize + gap;
  const wordBaseline = 82;
  const wordP = textPath(wordFont, word, { x: textX, y: wordBaseline, size: wordSize, tracking: wordTrack });

  let subSvg = '';
  let subW = 0;
  let totalH = 132;
  if (subMode === 'pill') {
    const pillH = 27;
    const pillY = 96;
    const p = pill({ x: textX, y: pillY, h: pillH, text: subText, font: subFont, size: subSize, tracking: subTrack, padX: 13, fill: colors.pillFill, color: colors.pillText });
    subSvg = p.svg; subW = p.width;
    totalH = 140;
  } else {
    const sp = textPath(subFont, subText, { x: textX + 1.5, y: 110, size: subSize, tracking: subTrack });
    subSvg = `<path d="${sp.d}" fill="${colors.sub}"/>`;
    subW = sp.width;
  }
  const textW = Math.max(wordP.width, subW);
  const W = Math.ceil(textX + textW + 14);
  const H = totalH;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Логотип: ${word} — ${subText}">
  <g transform="translate(${padL}, ${subMode === 'pill' ? 16 : 18})">${icon}</g>
  <path d="${wordP.d}" fill="${colors.word}"/>
  ${subSvg}
</svg>`;
  return { svg, W, H };
}

// ---------- concepts ----------
const concepts = [
  {
    id: 'concept-1-sun-reticle',
    title: 'Вариант 1. «Солнце-прицел»',
    icon: iconSunReticle(),
    word: 'Адреналин', wordFont: fonts[800], wordSize: 57, wordTrack: -0.022,
    subText: 'ЛАЗЕРТАГ-КЛУБ', subMode: 'text', subFont: fonts[600], subSize: 14.5, subTrack: 0.19,
    colors: { word: P.navy, sub: P.green },
    iconSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${iconSunReticle()}</svg>`,
  },
  {
    id: 'concept-2-meadow',
    title: 'Вариант 2. «Поляна»',
    icon: iconMeadow(),
    word: 'Адреналин', wordFont: fonts[800], wordSize: 57, wordTrack: -0.022,
    subText: 'ЛАЗЕРТАГ-КЛУБ', subMode: 'pill', subFont: fonts[700], subSize: 13.2, subTrack: 0.155,
    colors: { word: P.navy, pillFill: P.green, pillText: P.paper },
    iconSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${iconMeadow()}</svg>`,
  },
  {
    id: 'concept-3-sticker',
    title: 'Вариант 3. «Летняя наклейка»',
    icon: iconSticker(),
    word: 'АДРЕНАЛИН', wordFont: fonts[900], wordSize: 52, wordTrack: 0.005,
    subText: 'ЛАЗЕРТАГ-КЛУБ', subMode: 'pill', subFont: fonts[700], subSize: 13.2, subTrack: 0.155,
    colors: { word: P.navy, pillFill: P.sun, pillText: P.navy },
    iconSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${iconSticker()}</svg>`,
  },
];

const manifest = [];
for (const c of concepts) {
  const { svg, W, H } = buildLogo(c);
  for (const dir of [OUT_DRAFT, OUT_CLEAN]) {
    fs.writeFileSync(path.join(dir, `${c.id}.svg`), svg, 'utf8');
    fs.writeFileSync(path.join(dir, `${c.id}-icon.svg`), c.iconSvg, 'utf8');
  }
  const png = await sharp(Buffer.from(svg), { density: 288 }).png().toBuffer();
  fs.writeFileSync(path.join(OUT_DRAFT, `${c.id}.png`), png);
  const iconPng = await sharp(Buffer.from(c.iconSvg), { density: 384 }).png().toBuffer();
  fs.writeFileSync(path.join(OUT_DRAFT, `${c.id}-icon.png`), iconPng);
  manifest.push({ id: c.id, title: c.title, W, H });
  console.log(c.id, W + 'x' + H);
}
fs.writeFileSync(path.join(TOOLS, 'logo-manifest.json'), JSON.stringify(manifest, null, 2));
