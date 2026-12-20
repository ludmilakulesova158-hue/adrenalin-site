import fs from 'node:fs';
import sharp from 'sharp';

const files = ['concept-1-sun-reticle', 'concept-2-meadow', 'concept-3-sticker'];
const W = 1160, rowH = 235, H = rowH * 3 + 40;
const bg = { r: 0xFB, g: 0xF4, b: 0xE4, alpha: 1 };
const comps = [];
for (let i = 0; i < files.length; i++) {
  const buf = fs.readFileSync(`../draft/assets/brand/${files[i]}.png`);
  const meta = await sharp(buf).metadata();
  const targetW = 760;
  const th = Math.round(meta.height * targetW / meta.width);
  const resized = await sharp(buf).resize({ width: targetW }).png().toBuffer();
  comps.push({ input: resized, left: 340, top: 20 + i * rowH + Math.round((rowH - th) / 2) });
  const icon = fs.readFileSync(`../draft/assets/brand/${files[i]}-icon.png`);
  const ires = await sharp(icon).resize({ width: 150 }).png().toBuffer();
  comps.push({ input: ires, left: 130, top: 20 + i * rowH + 42 });
}
await sharp({ create: { width: W, height: H, channels: 4, background: bg } }).composite(comps).png().toFile('logo-preview.png');
console.log('done');
