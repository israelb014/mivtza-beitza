// Screenshot tour at 1344x756 with console-error capture.
//   NODE_PATH=~/work/70/node_modules node scripts/shots.mjs <baseUrl> <outDir> [names...]
// Headed Chrome on DISPLAY=:0 by default (real GPU timing); CI=1 runs headless.
import { createRequire } from 'module';
import { mkdirSync, writeFileSync } from 'fs';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${process.env.NODE_PATH}/playwright`); }

const base = (process.argv[2] || 'http://127.0.0.1:4361/').replace(/\/?$/, '/');
const out = process.argv[3] || 'shots';
const only = process.argv.slice(4);
mkdirSync(out, { recursive: true });
const headless = !!process.env.CI;
const browser = await pw.chromium.launch({
  headless,
  executablePath: process.env.CHROME || (headless ? undefined : '/usr/bin/google-chrome'),
  args: ['--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=no-user-gesture-required', ...(headless ? ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] : [])],
});
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1344, height: 756 }, deviceScaleFactor: Number(process.env.DSF || 1) });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
const wait = (ms) => page.waitForTimeout(ms);
const scene = (k) => page.evaluate((k) => window.game?.scene.isActive(k), k);
async function waitScene(k, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (await scene(k)) return; await wait(100); } throw new Error('scene ' + k + ' not active'); }
async function snap(name) { await page.screenshot({ path: `${out}/${name}.png` }); console.log('shot', name); }
const want = (n) => !only.length || only.includes(n);
const go = async (q) => { await page.goto(base + q + (process.env.NOCARDS ? '&nocards' : ''), { waitUntil: 'load' }); };

// the game canvas is scaled to fit; convert game coords -> page coords
async function tap(x, y) {
  const box = await page.locator('#game canvas').first().boundingBox();
  await page.mouse.click(box.x + (x * box.width) / 1344, box.y + (y * box.height) / 756);
}

if (want('01_title')) { await go('?noupdate'); await waitScene('Title'); await wait(1200); await snap('01_title'); }
if (want('02_map')) { await go('?noupdate&unlock=14&scene=map'); await waitScene('Map'); await page.evaluate(() => { const s = window.game.scene.getScene('Map'); s.cameras.main.scrollX = 0; }); await wait(900); await snap('02_map'); }
for (const [n, lv] of [['03_game_meadow', 3], ['04_game_desert', 13], ['05_game_snow', 23]]) {
  if (!want(n)) continue;
  await go(`?noupdate&level=${lv}`); await waitScene('Game'); await wait(2300);
  await snap(n);
}
if (want('03b_aim')) {
  await go('?noupdate&level=3'); await waitScene('Game'); await wait(2300);
  const g = await page.evaluate(() => { const s = window.game.scene.getScene('Game'); const c = s.cameras.main; const p = s.sim.pouch; const q = c.worldView; return { x: (p.x - q.x) * c.zoom, y: (p.y - q.y) * c.zoom }; });
  const box = await page.locator('#game canvas').first().boundingBox();
  const sx = box.width / 1344;
  await page.mouse.move(box.x + g.x * sx, box.y + g.y * sx);
  await page.mouse.down();
  await page.mouse.move(box.x + (g.x - 60) * sx, box.y + (g.y + 40) * sx, { steps: 8 });
  await page.mouse.move(box.x + (g.x - 85) * sx, box.y + (g.y + 45) * sx, { steps: 8 });
  await wait(300);
  await snap('03b_aim');
  await page.mouse.up();
}
if (want('09_action')) {
  // mid-level moment with flying particles: bot plays the stored winning shots
  await go('?noupdate&level=23&bot'); await waitScene('Game');
  const t = Date.now();
  let got = false;
  while (Date.now() - t < 20000) {
    const n = await page.evaluate(() => window.game.scene.getScene('Game').children.list.filter((o) => o.texture && /^fx_/.test(o.texture.key)).length);
    if (n >= 6) { await wait(120); await snap('09_action'); got = true; break; }
    await wait(40);
  }
  if (!got) await snap('09_action');
}
if (want('06_complete')) {
  await go('?noupdate&level=1&bot&speed=3'); await waitScene('Game');
  const t = Date.now();
  while (Date.now() - t < 30000 && !(await page.evaluate(() => window.game.scene.getScene('Game').over))) await wait(200);
  await wait(3200); await snap('06_complete');
}
if (want('07_failed')) {
  await go('?noupdate&level=2'); await waitScene('Game'); await wait(1700);
  await page.evaluate(() => { const s = window.game.scene.getScene('Game'); s.sim.birdIndex = s.level.birds.length; s.sim.state = 'settling'; s.sim.quietSteps = 99; });
  await wait(2500); await snap('07_failed');
}
if (want('08_pause')) {
  await go('?noupdate&level=4'); await waitScene('Game'); await wait(2200);
  await tap(60, 60); await wait(700); await snap('08_pause');
}
if (want('10_settings')) { await go('?noupdate'); await waitScene('Title'); await wait(500); await tap(71, 72); await wait(700); await snap('10_settings'); }
writeFileSync(`${out}/console.txt`, errors.join('\n'));
console.log(errors.length ? `console problems: ${errors.length}\n` + errors.slice(0, 20).join('\n') : 'no console errors');
await browser.close();
