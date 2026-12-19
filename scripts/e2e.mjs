// Real-input checks in Chrome: drag + release launches, tap splits the chicks, Esc pauses, R restarts,
// map unlock after a win, mute saved. NODE_PATH=~/work/70/node_modules DISPLAY=:0 node scripts/e2e.mjs <url>
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${process.env.NODE_PATH}/playwright`); }
const base = (process.argv[2] || 'http://127.0.0.1:4361/').replace(/\/?$/, '/');
const headless = !!process.env.CI;
const browser = await pw.chromium.launch({ headless, executablePath: headless ? undefined : '/usr/bin/google-chrome', args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const page = await (await browser.newContext({ viewport: { width: 1344, height: 756 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
let fails = 0;
const ok = (c, msg) => { console.log(`${c ? 'PASS' : 'FAIL'} ${msg}`); if (!c) fails++; };
const wait = (ms) => page.waitForTimeout(ms);
const G = (fn, arg) => page.evaluate(fn, arg);
async function until(fn, ms = 10000, arg) { const t = Date.now(); while (Date.now() - t < ms) { if (await G(fn, arg)) return true; await wait(80); } return false; }
async function toPage(wx, wy) {
  const r = await G(([x, y]) => { const s = window.game.scene.getScene('Game'); const c = s.cameras.main; return { x: (x - c.worldView.x) * c.zoom, y: (y - c.worldView.y) * c.zoom }; }, [wx, wy]);
  const b = await page.locator('#game canvas').first().boundingBox();
  return { x: b.x + (r.x * b.width) / 1344, y: b.y + (r.y * b.height) / 756 };
}

await page.goto(base + '?noupdate&nocards&level=4');
ok(await until(() => window.game?.scene.isActive('Game') && !window.game.scene.getScene('Game').intro, 8000), 'level 4 loads, intro ends');
const pouch = await G(() => window.game.scene.getScene('Game').sim.pouch);
const a = await toPage(pouch.x, pouch.y), b = await toPage(pouch.x - 95, pouch.y + 40);
await page.mouse.move(a.x, a.y); await page.mouse.down();
await page.mouse.move(b.x, b.y, { steps: 10 });
ok(await G(() => window.game.scene.getScene('Game').dragging), 'dragging the bird');
ok(await G(() => window.game.scene.getScene('Game').dots.commandBuffer.length > 20), 'dotted trajectory drawn');
await page.mouse.up();
ok(await until(() => window.game.scene.getScene('Game').sim.state === 'flying', 2000), 'release launches');
await wait(350);
await page.mouse.click(b.x + 400, b.y - 300);
ok(await until(() => window.game.scene.getScene('Game').sim.active.length === 3, 1500), 'tap splits chicks into 3');
await page.keyboard.press('Escape');
ok(await until(() => window.game.scene.isPaused('Game'), 1500), 'Esc pauses');
const resumeAt = await page.locator('#game canvas').first().boundingBox();
await page.mouse.click(resumeAt.x + (672 * resumeAt.width) / 1344, resumeAt.y + (300 * resumeAt.height) / 756);
ok(await until(() => !window.game.scene.isPaused('Game'), 1500), 'play button resumes');
await page.keyboard.press('r');
ok(await until(() => { const s = window.game.scene.getScene('Game'); return s.sim && s.sim.birdIndex === 0 && s.sim.steps < 30; }, 4000), 'R restarts the level');

// win with the stored solution, check unlock + stars saved
await page.goto(base + '?noupdate&nocards&level=1&bot&speed=4');
ok(await until(() => window.game.scene.getScene('Game')?.over, 30000), 'bot wins level 1');
await wait(500);
const sv = await G(() => JSON.parse(localStorage.getItem('mivtza-beitza-save-v1')));
ok(sv.unlocked >= 2 && sv.stars[1] >= 1, `progress saved (unlocked ${sv.unlocked}, stars ${sv.stars[1]})`);
await page.goto(base + '?noupdate&scene=map');
ok(await until(() => window.game?.scene.isActive('Map'), 5000), 'map opens');
await page.goto(base + '?noupdate');
await until(() => window.game?.scene.isActive('Title'), 5000);
await wait(400);
const bb = await page.locator('#game canvas').first().boundingBox();
await page.mouse.click(bb.x + (180 * bb.width) / 1344, bb.y + (72 * bb.height) / 756);
await wait(300);
ok((await G(() => JSON.parse(localStorage.getItem('mivtza-beitza-save-v1')).muted)) === true, 'mute toggle saved');
ok(errors.length === 0, `no page errors ${errors.slice(0, 3).join(' | ')}`);
await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
