// The 30 handcrafted levels. Run `npx tsx scripts/levels/design.ts` to write src/data/levels.json.
// Star thresholds are filled in by scripts/level-check.ts --calibrate from the bot's best runs.
import { writeFileSync, readFileSync, existsSync } from 'fs';
import { BlockDef, CatDef, CATS, CatType, EggDef, LevelDef, Material, BirdType, WorldId } from '../../src/sim/defs';

const P = 24; // plank thickness
class B {
  blocks: BlockDef[] = [];
  cats: CatDef[] = [];
  eggs: EggDef[] = [];
  sq(m: Material, x: number, yb: number, s = 48) { this.blocks.push({ m, s: 'square', x, y: yb + s / 2, w: s, h: s }); return yb + s; }
  crate(x: number, yb: number, s = 50) { this.blocks.push({ m: 'wood', s: 'crate', x, y: yb + s / 2, w: s, h: s }); return yb + s; }
  post(m: Material, x: number, yb: number, len = 100) { this.blocks.push({ m, s: 'plank', x, y: yb + len / 2, w: len, h: P, r: 90 }); return yb + len; }
  slab(m: Material, x: number, yb: number, len = 150) { this.blocks.push({ m, s: 'plank', x, y: yb + P / 2, w: len, h: P }); return yb + P; }
  tri(m: Material, x: number, yb: number, w = 96, h = 50) { this.blocks.push({ m, s: 'triangle', x, y: yb + h / 2, w, h }); return yb + h; }
  ball(m: Material, x: number, yb: number, d = 44) { this.blocks.push({ m, s: 'circle', x, y: yb + d / 2, w: d, h: d }); return yb + d; }
  cat(t: CatType, x: number, yb: number) { this.cats.push({ t, x, y: yb + CATS[t].h / 2 + 1 }); }
  egg(x: number, yb: number) { this.eggs.push({ x, y: yb + 14 }); }
  /** two posts and a roof slab; returns the top of the roof */
  frame(m: Material, x: number, yb: number, o: { w?: number; h?: number; roof?: Material; cat?: CatType; egg?: boolean | number } = {}) {
    const w = o.w ?? 150, h = o.h ?? 100;
    const off = w / 2 - P / 2 - 2;
    this.post(m, x - off, yb, h);
    this.post(m, x + off, yb, h);
    if (o.cat) this.cat(o.cat, o.egg ? x - 16 : x, yb);
    if (o.egg) this.egg(o.cat ? x + (typeof o.egg === 'number' ? o.egg : 30) : x, yb);
    return this.slab(o.roof ?? m, x, yb + h, w);
  }
  /** stacked frames; floors listed bottom-up */
  tower(x: number, yb: number, floors: { m: Material; cat?: CatType; egg?: boolean; h?: number; w?: number; roof?: Material }[]) {
    let y = yb;
    for (const f of floors) y = this.frame(f.m, x, y, f);
    return y;
  }
  /** a solid column of squares */
  column(m: Material, x: number, yb: number, n: number, s = 48) { let y = yb; for (let i = 0; i < n; i++) y = this.sq(m, x, y, s); return y; }
  roof(m: Material, x: number, yb: number) { return this.tri(m, x, yb); }
}

interface Spec { birds: BirdType[]; width?: number; hint?: string; build: (b: B) => void }

const W1: Spec[] = [
  { // 1 — first shot
    birds: ['sparrow', 'sparrow', 'sparrow'], hint: 'משכו את הציפור אחורה ושחררו',
    build: (b) => { const t = b.frame('wood', 1250, 0, { cat: 'small' }); b.egg(1250, t); b.sq('wood', 1420, 0); },
  },
  { // 2
    birds: ['sparrow', 'sparrow', 'sparrow'],
    build: (b) => { b.frame('wood', 1180, 0, { cat: 'small', egg: true }); const t = b.frame('wood', 1420, 0, { cat: 'small' }); b.roof('wood', 1420, t); },
  },
  { // 3
    birds: ['sparrow', 'sparrow', 'sparrow'],
    build: (b) => { const t = b.tower(1350, 0, [{ m: 'wood', cat: 'small', egg: true }, { m: 'wood', cat: 'medium' }]); b.roof('wood', 1350, t); b.crate(1180, 0); b.crate(1180, 50); },
  },
  { // 4 — chicks
    birds: ['chicks', 'chicks', 'sparrow'], hint: 'אפרוחים: הקישו באוויר כדי לפצל לשלושה',
    build: (b) => { for (const x of [1150, 1330, 1510]) b.frame('wood', x, 0, { cat: 'small' }); b.egg(1240, 0); b.egg(1420, 0); },
  },
  { // 5 — pyramid
    birds: ['chicks', 'sparrow', 'chicks'],
    build: (b) => {
      const t = b.frame('wood', 1260, 0, { cat: 'small', egg: true });
      b.frame('wood', 1412, 0, { cat: 'small' });
      const t2 = b.frame('wood', 1336, t, { w: 150, cat: 'medium' });
      b.roof('wood', 1336, t2);
    },
  },
  { // 6 — bridge
    birds: ['sparrow', 'chicks', 'sparrow'],
    build: (b) => {
      const a = b.tower(1180, 0, [{ m: 'wood', cat: 'small' }, { m: 'wood' }]);
      b.tower(1480, 0, [{ m: 'wood', cat: 'small', egg: true }, { m: 'wood' }]);
      const top = b.slab('wood', 1330, a, 340);
      b.cat('helmet', 1330, top);
    },
  },
  { // 7 — hummingbird
    birds: ['hummingbird', 'hummingbird', 'sparrow'], width: 2300, hint: 'יונק דבש: הקישו באוויר להאצה',
    build: (b) => {
      b.column('wood', 1120, 0, 5); b.column('wood', 1168, 0, 5);
      b.frame('wood', 1700, 0, { cat: 'medium', egg: true });
      const t = b.frame('wood', 1880, 0, { cat: 'small' }); b.roof('wood', 1880, t);
    },
  },
  { // 8
    birds: ['hummingbird', 'chicks', 'sparrow', 'sparrow'],
    build: (b) => {
      b.crate(1120, 0); b.crate(1170, 0); b.crate(1145, 50);
      const t = b.tower(1350, 0, [{ m: 'wood', cat: 'medium', egg: true }, { m: 'wood', cat: 'small' }]);
      b.roof('wood', 1350, t);
      b.frame('wood', 1560, 0, { cat: 'small', h: 70 });
      b.ball('wood', 1560, 94);
    },
  },
  { // 9 — fort
    birds: ['chicks', 'hummingbird', 'sparrow', 'hummingbird'],
    build: (b) => {
      b.tower(1200, 0, [{ m: 'wood', cat: 'small' }, { m: 'wood', cat: 'small' }]);
      const m = b.tower(1400, 0, [{ m: 'wood', cat: 'helmet', egg: true, w: 170 }, { m: 'wood', cat: 'medium' }]);
      b.roof('wood', 1400, m);
      b.tower(1600, 0, [{ m: 'wood', cat: 'small' }, { m: 'wood' }]);
      b.cat('large', 1760, 0);
    },
  },
  { // 10 — boss
    birds: ['sparrow', 'chicks', 'hummingbird', 'sparrow', 'chicks'], hint: 'הבוס! פגעו בו כמה פעמים',
    build: (b) => {
      b.tower(1180, 0, [{ m: 'wood', cat: 'small' }, { m: 'wood', cat: 'small' }]);
      const t = b.frame('wood', 1420, 0, { w: 210, h: 130, cat: 'boss' });
      b.egg(1340, t); b.egg(1500, t);
      b.roof('wood', 1420, t);
      b.tower(1660, 0, [{ m: 'wood', cat: 'medium', egg: true }, { m: 'wood', cat: 'small' }]);
    },
  },
];

const W2: Spec[] = [
  { // 11 — owl + stone
    birds: ['owl', 'owl', 'sparrow'], hint: 'ינשוף: הקישו באוויר לפיצוץ',
    build: (b) => {
      b.frame('stone', 1300, 0, { cat: 'small', roof: 'wood' });
      b.frame('stone', 1452, 0, { cat: 'small', egg: true, roof: 'wood' });
      b.cat('medium', 1376, 124);
    },
  },
  { // 12
    birds: ['sparrow', 'owl', 'chicks', 'sparrow'],
    build: (b) => {
      b.sq('stone', 1150, 0); b.sq('stone', 1150, 48);
      const t = b.tower(1380, 0, [{ m: 'stone', cat: 'medium', roof: 'wood', egg: true }, { m: 'wood', cat: 'small' }]);
      b.roof('stone', 1380, t);
      b.frame('wood', 1580, 0, { cat: 'small' });
    },
  },
  { // 13
    birds: ['owl', 'hummingbird', 'chicks', 'sparrow'],
    build: (b) => {
      b.column('stone', 1160, 0, 3);
      const a = b.tower(1360, 0, [{ m: 'wood', cat: 'small' }, { m: 'stone', cat: 'helmet', roof: 'stone' }]);
      b.roof('wood', 1360, a);
      b.tower(1560, 0, [{ m: 'stone', cat: 'small', egg: true, roof: 'wood' }, { m: 'wood', cat: 'small' }]);
    },
  },
  { // 14 — stone pyramid
    birds: ['owl', 'sparrow', 'owl', 'chicks'],
    build: (b) => {
      const t = b.frame('stone', 1300, 0, { cat: 'medium', roof: 'stone' });
      b.frame('stone', 1452, 0, { cat: 'small', egg: true, roof: 'stone' });
      const t2 = b.frame('wood', 1376, t, { cat: 'helmet' });
      b.roof('stone', 1376, t2);
      b.cat('small', 1620, 0);
    },
  },
  { // 15
    birds: ['hummingbird', 'owl', 'chicks', 'owl'], width: 2300,
    build: (b) => {
      b.column('stone', 1150, 0, 4);
      b.tower(1500, 0, [{ m: 'stone', cat: 'medium', egg: true, roof: 'wood' }, { m: 'wood', cat: 'small' }, { m: 'wood' }]);
      const t = b.frame('stone', 1720, 0, { cat: 'helmet', roof: 'stone' }); b.roof('wood', 1720, t);
    },
  },
  { // 16 — bridge of stone
    birds: ['owl', 'chicks', 'sparrow', 'hummingbird'],
    build: (b) => {
      const a = b.tower(1220, 0, [{ m: 'stone', cat: 'small', roof: 'stone' }, { m: 'wood' }]);
      b.tower(1540, 0, [{ m: 'stone', cat: 'small', egg: true, roof: 'stone' }, { m: 'wood' }]);
      const top = b.slab('wood', 1380, a, 360);
      b.cat('large', 1380, top);
      b.egg(1380, 0); b.cat('medium', 1380, 0);
    },
  },
  { // 17
    birds: ['chicks', 'owl', 'hummingbird', 'owl'],
    build: (b) => {
      for (const [i, x] of [1180, 1330, 1480, 1630].entries()) {
        const t = b.frame(i % 2 ? 'wood' : 'stone', x, 0, { cat: i % 2 ? 'small' : 'medium', roof: 'stone', egg: i === 2 });
        if (i % 2 === 0) b.roof('wood', x, t);
      }
    },
  },
  { // 18
    birds: ['owl', 'owl', 'sparrow', 'hummingbird'],
    build: (b) => {
      const t = b.tower(1350, 0, [{ m: 'stone', cat: 'helmet', roof: 'stone', w: 170 }, { m: 'stone', cat: 'medium', roof: 'wood' }, { m: 'wood', cat: 'small', egg: true }]);
      b.roof('stone', 1350, t);
      b.column('stone', 1560, 0, 2); b.cat('small', 1560, 96);
    },
  },
  { // 19 — fortress
    birds: ['owl', 'chicks', 'owl', 'hummingbird', 'sparrow'],
    build: (b) => {
      b.column('stone', 1100, 0, 3); b.column('stone', 1148, 0, 2);
      b.tower(1320, 0, [{ m: 'stone', cat: 'medium', roof: 'stone' }, { m: 'wood', cat: 'small' }]);
      const m = b.tower(1520, 0, [{ m: 'stone', cat: 'large', w: 180, h: 110, roof: 'stone', egg: true }, { m: 'stone', cat: 'helmet', roof: 'wood' }]);
      b.roof('stone', 1520, m);
      b.tower(1720, 0, [{ m: 'wood', cat: 'small', egg: true }, { m: 'stone', roof: 'stone' }]);
    },
  },
  { // 20 — boss
    birds: ['owl', 'chicks', 'owl', 'hummingbird', 'sparrow'], hint: 'הבוס של המדבר!',
    build: (b) => {
      b.tower(1180, 0, [{ m: 'stone', cat: 'medium', roof: 'stone' }, { m: 'wood', cat: 'small' }]);
      const t = b.frame('stone', 1440, 0, { w: 220, h: 135, cat: 'boss', roof: 'stone' });
      b.egg(1370, t); b.egg(1510, t);
      b.roof('stone', 1440, t);
      b.tower(1700, 0, [{ m: 'stone', cat: 'helmet', egg: true, roof: 'stone' }, { m: 'wood', cat: 'small' }]);
    },
  },
];

const W3: Spec[] = [
  { // 21 — goose, ice
    birds: ['goose', 'goose', 'sparrow'], hint: 'אווז: כבד מאוד, נזק כפול לאבן',
    build: (b) => {
      b.frame('ice', 1250, 0, { cat: 'medium', egg: true });
      const t = b.frame('stone', 1450, 0, { cat: 'helmet', roof: 'stone' });
      b.roof('ice', 1450, t);
    },
  },
  { // 22 — glass
    birds: ['chicks', 'goose', 'sparrow', 'chicks'],
    build: (b) => {
      const t = b.tower(1300, 0, [{ m: 'glass', cat: 'small', egg: true }, { m: 'glass', cat: 'small' }]);
      b.roof('ice', 1300, t);
      b.tower(1520, 0, [{ m: 'ice', cat: 'medium' }, { m: 'glass' }]);
    },
  },
  { // 23
    birds: ['goose', 'owl', 'chicks', 'hummingbird'],
    build: (b) => {
      b.column('stone', 1150, 0, 3);
      b.tower(1360, 0, [{ m: 'stone', cat: 'helmet', roof: 'stone' }, { m: 'ice', cat: 'small', egg: true }]);
      const t = b.tower(1570, 0, [{ m: 'ice', cat: 'medium' }, { m: 'glass', cat: 'small' }]);
      b.roof('glass', 1570, t);
    },
  },
  { // 24 — ice pyramid
    birds: ['owl', 'goose', 'chicks', 'sparrow'],
    build: (b) => {
      const t = b.frame('ice', 1300, 0, { cat: 'small', egg: true });
      b.frame('ice', 1452, 0, { cat: 'medium' });
      const t2 = b.frame('glass', 1376, t, { cat: 'helmet', roof: 'ice' });
      b.roof('ice', 1376, t2);
      b.ball('ice', 1250, 0); b.ball('ice', 1500, t);
    },
  },
  { // 25
    birds: ['hummingbird', 'goose', 'owl', 'chicks'], width: 2300,
    build: (b) => {
      b.column('ice', 1150, 0, 5);
      b.tower(1560, 0, [{ m: 'stone', cat: 'large', w: 180, roof: 'stone', egg: true }, { m: 'glass', cat: 'small' }]);
      const t = b.frame('ice', 1780, 0, { cat: 'helmet' }); b.roof('glass', 1780, t);
    },
  },
  { // 26
    birds: ['goose', 'chicks', 'owl', 'goose'],
    build: (b) => {
      const a = b.tower(1220, 0, [{ m: 'stone', cat: 'medium', roof: 'stone' }, { m: 'ice' }]);
      b.tower(1540, 0, [{ m: 'stone', cat: 'medium', egg: true, roof: 'stone' }, { m: 'ice' }]);
      const top = b.slab('ice', 1380, a, 360);
      b.cat('helmet', 1340, top); b.cat('small', 1430, top);
      b.cat('small', 1380, 0);
    },
  },
  { // 27
    birds: ['owl', 'goose', 'hummingbird', 'chicks', 'owl'],
    build: (b) => {
      for (const [i, x] of [1180, 1330, 1480, 1630].entries()) {
        const m: Material = (['glass', 'stone', 'ice', 'stone'] as Material[])[i];
        const t = b.frame(m, x, 0, { cat: i % 2 ? 'helmet' : 'small', roof: i % 2 ? 'stone' : 'ice', egg: i === 1 });
        b.frame('glass', x, t, { h: 70, cat: i === 2 ? 'small' : undefined });
      }
    },
  },
  { // 28
    birds: ['goose', 'owl', 'chicks', 'goose'],
    build: (b) => {
      const t = b.tower(1380, 0, [{ m: 'stone', cat: 'large', w: 180, h: 110, roof: 'stone' }, { m: 'ice', cat: 'helmet', roof: 'stone' }, { m: 'glass', cat: 'small', egg: true }]);
      b.roof('ice', 1380, t);
      b.column('ice', 1590, 0, 3); b.cat('small', 1590, 144);
    },
  },
  { // 29 — ice fortress
    birds: ['owl', 'goose', 'chicks', 'hummingbird', 'goose'],
    build: (b) => {
      b.column('ice', 1100, 0, 3); b.column('stone', 1148, 0, 2);
      b.tower(1320, 0, [{ m: 'stone', cat: 'medium', roof: 'stone' }, { m: 'ice', cat: 'small' }]);
      const m = b.tower(1530, 0, [{ m: 'stone', cat: 'large', w: 180, h: 110, roof: 'stone', egg: true }, { m: 'ice', cat: 'helmet', roof: 'glass' }]);
      b.roof('ice', 1530, m);
      b.tower(1740, 0, [{ m: 'glass', cat: 'small', egg: true }, { m: 'stone', cat: 'small', roof: 'stone' }]);
    },
  },
  { // 30 — final boss
    birds: ['goose', 'owl', 'chicks', 'goose', 'hummingbird', 'owl'], hint: 'הבוס הגדול!',
    build: (b) => {
      b.tower(1180, 0, [{ m: 'stone', cat: 'helmet', roof: 'stone' }, { m: 'ice', cat: 'small' }]);
      const t = b.frame('stone', 1450, 0, { w: 230, h: 140, cat: 'boss', roof: 'stone' });
      b.egg(1370, t); b.egg(1530, t);
      const t2 = b.frame('ice', 1450, t, { w: 150, h: 80, cat: 'medium' });
      b.roof('glass', 1450, t2);
      b.tower(1720, 0, [{ m: 'stone', cat: 'large', w: 170, roof: 'stone', egg: true }, { m: 'glass', cat: 'small' }]);
    },
  },
];

const worlds: [WorldId, Spec[]][] = [['meadow', W1], ['desert', W2], ['snow', W3]];
const OUT = 'src/data/levels.json';
const SHIFT = -380; // structures were laid out for a wider field; pull them toward the slingshot
const old: LevelDef[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const levels: LevelDef[] = [];
let id = 1;
for (const [world, specs] of worlds) {
  for (const s of specs) {
    const b = new B();
    s.build(b);
    const prev = old.find((l) => l.id === id);
    const r = (v: number) => Math.round(v * 10) / 10;
    const right = Math.max(...b.blocks.map((k) => k.x + SHIFT + (k.r ? (k.h ?? 24) : (k.w ?? 48)) / 2), ...b.cats.map((c) => c.x + SHIFT + CATS[c.t].w / 2));
    levels.push({
      id, world, width: Math.max(1344, Math.round(right + 250)), birds: s.birds,
      stars: prev?.stars ?? [1, 30000, 50000],
      blocks: b.blocks.map((x) => ({ ...x, x: r(x.x + SHIFT), y: r(x.y) })), cats: b.cats.map((c) => ({ ...c, x: c.x + SHIFT })), eggs: b.eggs.map((e) => ({ ...e, x: e.x + SHIFT })),
      ...(s.hint ? { hint: s.hint } : {}),
    });
    id++;
  }
}
writeFileSync(OUT, JSON.stringify(levels, null, 1));
console.log(`wrote ${levels.length} levels`);
