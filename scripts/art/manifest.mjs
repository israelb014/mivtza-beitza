// Lists the art in public/assets so the game can load it by name (src/data/manifest.json).
import { readdirSync, writeFileSync } from 'fs';
const list = (d) => readdirSync(`public/assets/${d}`).filter((f) => /\.(png|jpg)$/.test(f)).sort();
const m = { sprites: list('sprites'), ui: list('ui'), bg: list('bg') };
writeFileSync('src/data/manifest.json', JSON.stringify(m, null, 1));
console.log('manifest:', m.sprites.length + m.ui.length + m.bg.length, 'images');
