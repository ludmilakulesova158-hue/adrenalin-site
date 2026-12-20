import fs from 'node:fs';
import sharp from 'sharp';

const files = ['concept-1-sun-reticle', 'concept-2-round-badge', 'concept-3-meadow'];
const W = 1160, rowH = 250, H = rowH * 3 + 30;
const bg = { r: 0xFB, g: 0xF4, b: 0xE4, alpha: 1 };
const comps = [];
for (let i = 0; i < files.length; i++) {
  const buf = fs.readFileSync(`../draft/assets/brand/${files[i]}.png`);
  const meta = await sharp(buf).metadata();
  const maxW = 700, maxH = 190;
  const scale = Math.min(maxW / meta.width, maxH / meta.height);
  const tw = Math.round(meta.width * scale), th = Math.round(meta.height * scale);
  const resized = await sharp(buf).resize({ width: tw }).png().toBuffer();
  const rowTop = 15 + i * rowH;
  comps.push({ input: resized, left: 400, top: rowTop + Math.round((rowH - th) / 2) });
  const icon = fs.readFileSync(`../draft/assets/brand/${files[i]}-icon.png`);
  const ires = await sharp(icon).resize({ width: 130 }).png().toBuffer();
  comps.push({ input: ires, left: 170, top: rowTop + Math.round((rowH - 130) / 2) });
}
await sharp({ create: { width: W, height: H, channels: 4, background: bg } }).composite(comps).png().toFile('logo-preview.png');
console.log('done');
