// App icon: sparrow_normal on a sky-blue rounded square (build/icon.png for Electron, public/icon-*.png for the web,
// Android launcher icons + adaptive layers + splash when the android/ folder exists).
import sharp from 'sharp';
import { mkdirSync, existsSync } from 'fs';
const SP = 'public/assets/sprites/sparrow_normal.png';
const SKY = '#6cc4f0', SKY2 = '#a6e0fb';

async function icon(size, out, { rounded = true, pad = 0.12 } = {}) {
  const r = rounded ? Math.round(size * 0.22) : 0;
  const bg = Buffer.from(`<svg width="${size}" height="${size}"><defs><radialGradient id="g" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="${SKY2}"/><stop offset="1" stop-color="${SKY}"/></radialGradient></defs><rect width="${size}" height="${size}" rx="${r}" fill="url(#g)"/></svg>`);
  const inner = Math.round(size * (1 - pad * 2));
  const bird = await sharp(SP).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(bg).composite([{ input: bird, gravity: 'center' }]).png().toFile(out);
}
mkdirSync('build', { recursive: true });
await icon(1024, 'build/icon.png');
await icon(512, 'public/icon-512.png');
await icon(192, 'public/icon-192.png');
await icon(256, 'download/icon.png');

const RES = 'android/app/src/main/res';
if (existsSync(RES)) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const dir = `${RES}/mipmap-${d}`;
    mkdirSync(dir, { recursive: true });
    const s = Math.round(48 * k);
    await icon(s, `${dir}/ic_launcher.png`, { pad: 0.08 });
    const circle = Buffer.from(`<svg width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}" fill="#fff"/></svg>`);
    const sq = await sharp('build/icon.png').resize(s).toBuffer();
    await sharp(sq).composite([{ input: circle, blend: 'dest-in' }]).png().toFile(`${dir}/ic_launcher_round.png`);
    const f = Math.round(108 * k);
    const bird = await sharp(SP).resize(Math.round(f * 0.6), Math.round(f * 0.6), { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    await sharp({ create: { width: f, height: f, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: bird, gravity: 'center' }]).png().toFile(`${dir}/ic_launcher_foreground.png`);
    for (const o of ['land', 'port']) {
      const w = Math.round((o === 'land' ? 480 : 320) * k), h = Math.round((o === 'land' ? 320 : 480) * k);
      const sd = `${RES}/drawable-${o}-${d}`;
      mkdirSync(sd, { recursive: true });
      const b2 = await sharp(SP).resize({ height: Math.round(Math.min(w, h) * 0.55) }).png().toBuffer();
      await sharp({ create: { width: w, height: h, channels: 3, background: SKY } }).composite([{ input: b2, gravity: 'center' }]).png().toFile(`${sd}/splash.png`);
    }
  }
  const b3 = await sharp(SP).resize({ height: 180 }).png().toBuffer();
  await sharp({ create: { width: 480, height: 320, channels: 3, background: SKY } }).composite([{ input: b3, gravity: 'center' }]).png().toFile(`${RES}/drawable/splash.png`);
  console.log('android icons done');
}
console.log('icons done');
