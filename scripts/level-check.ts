// Headless level check: a bot searches launches (angle, power, ability timing) on the real game rules (src/sim)
// and proves every level can be won. Winning shot lists are saved to src/data/solutions.json; tests/levels.test.ts
// replays them on every build.
//   npx tsx scripts/level-check.ts            all levels, in parallel
//   npx tsx scripts/level-check.ts 7 8        some levels
//   npx tsx scripts/level-check.ts --calibrate   also write star thresholds into levels.json
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { cpus } from 'os';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { LevelDef, MAX_PULL } from '../src/sim/defs';
import { Shot, playShots } from '../src/sim/replay';

const levels: LevelDef[] = JSON.parse(readFileSync('src/data/levels.json', 'utf8'));
const SOL = 'src/data/solutions.json';

function shotFor(angleDeg: number, power: number, tap: number | null): Shot {
  const a = (angleDeg * Math.PI) / 180;
  return { dx: Math.round(-Math.cos(a) * MAX_PULL * power * 100) / 100, dy: Math.round(Math.sin(a) * MAX_PULL * power * 100) / 100, tap };
}

function value(r: ReturnType<typeof playShots>) {
  if (r.sim.state === 'won') return 1e9 + r.sim.score;
  let catDmg = 0;
  for (const e of r.sim.ents.values()) if (e.kind === 'cat') catDmg += e.alive ? (e.maxHp - Math.max(0, e.hp)) / e.maxHp : 1;
  return catDmg * 1e5 + r.sim.score;
}

type Res = ReturnType<typeof playShots>;
function candidates(level: LevelDef, prefix: Shot[], keep: number) {
  const bird = level.birds[prefix.length];
  const taps: (number | null)[] = bird === 'chicks' ? [null, 30, 50, 70] : bird === 'hummingbird' ? [null, 25, 45, 65] : bird === 'owl' ? [-1, 50] : [null];
  const found: { v: number; shot: Shot; res: Res }[] = [];
  const tryShot = (sh: Shot) => {
    const r = playShots(level, [...prefix, sh]);
    found.push({ v: value(r), shot: sh, res: r });
  };
  for (let ang = -6; ang <= 72; ang += 3) for (const p of [1, 0.86, 0.72]) for (const tap of taps) tryShot(shotFor(ang, p, tap));
  found.sort((x, y) => y.v - x.v);
  // refine around the few best
  for (const b0 of found.slice(0, keep).map((f) => f.shot)) {
    const ang0 = (Math.atan2(b0.dy, -b0.dx) * 180) / Math.PI, p0 = Math.hypot(b0.dx, b0.dy) / MAX_PULL;
    for (let da = -1.5; da <= 1.5; da += 0.5) for (const dp of [-0.05, -0.025, 0, 0.025, 0.05]) {
      if (p0 + dp > 1 || (da === 0 && dp === 0)) continue;
      tryShot(shotFor(ang0 + da, p0 + dp, b0.tap));
    }
  }
  found.sort((x, y) => y.v - x.v);
  // keep distinct angles so the beam does not collapse onto one shot
  const out: typeof found = [];
  for (const f of found) {
    if (out.length >= keep) break;
    if (out.every((o) => Math.abs(Math.atan2(o.shot.dy, -o.shot.dx) - Math.atan2(f.shot.dy, -f.shot.dx)) > 0.05)) out.push(f);
  }
  return out;
}

function solve(level: LevelDef) {
  const t0 = Date.now();
  let best: { shots: Shot[]; res: Res; v: number } | null = null;
  for (const width of [1, 3]) {
    let beam: { shots: Shot[]; res: Res | null; v: number }[] = [{ shots: [], res: null, v: 0 }];
    for (let i = 0; i < level.birds.length; i++) {
      const next: typeof beam = [];
      for (const node of beam) {
        if (node.res?.sim.state === 'won') { next.push(node); continue; }
        for (const c of candidates(level, node.shots, width)) next.push({ shots: [...node.shots, c.shot], res: c.res, v: c.v });
      }
      next.sort((x, y) => y.v - x.v);
      beam = next.slice(0, width);
      const top = beam[0];
      if (top.res && (!best || top.v > best.v)) best = { shots: top.shots, res: top.res, v: top.v };
      if (top.res?.sim.state === 'won') break;
    }
    if (best?.res.sim.state === 'won') break;
  }
  const r = best!.res.sim;
  return { id: level.id, won: r.state === 'won', score: r.score, eggs: r.eggs, shots: best!.shots, ms: Date.now() - t0 };
}

const args = process.argv.slice(2);
if (args[0] === '--one') {
  const lv = levels.find((l) => l.id === Number(args[1]))!;
  process.stdout.write(JSON.stringify(solve(lv)));
} else {
  const calibrate = args.includes('--calibrate');
  const ids = args.filter((a) => /^\d+$/.test(a)).map(Number);
  const todo = ids.length ? ids : levels.map((l) => l.id);
  const self = fileURLToPath(import.meta.url);
  const results: Record<number, ReturnType<typeof solve>> = existsSync(SOL) ? JSON.parse(readFileSync(SOL, 'utf8')) : {};
  const queue = [...todo];
  const runOne = (id: number) => new Promise<void>((res) => {
    const p = spawn(process.execPath, ['--import', 'tsx', self, '--one', String(id)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('close', () => {
      try {
        const r = JSON.parse(out);
        results[id] = r;
        console.log(`level ${id}: ${r.won ? 'WON ' : 'LOST'} score ${r.score} eggs ${r.eggs} shots ${r.shots.length} (${(r.ms / 1000).toFixed(1)}s)`);
      } catch { console.log(`level ${id}: crashed`); }
      res();
    });
  });
  const workers = Array.from({ length: Math.min(cpus().length, queue.length) }, async () => { while (queue.length) await runOne(queue.shift()!); });
  await Promise.all(workers);
  writeFileSync(SOL, JSON.stringify(results, null, 1));
  const lost = todo.filter((id) => !results[id]?.won);
  if (calibrate) {
    for (const l of levels) {
      const r = results[l.id];
      if (!r?.won) continue;
      const s3 = Math.floor((r.score * 0.97) / 1000) * 1000;
      l.stars = [1, Math.floor((s3 * 0.72) / 1000) * 1000, s3];
    }
    writeFileSync('src/data/levels.json', JSON.stringify(levels, null, 1));
    console.log('star thresholds written');
  }
  console.log(lost.length ? `NOT WINNABLE: ${lost.join(', ')}` : `all ${todo.length} levels winnable`);
  process.exit(lost.length ? 1 : 0);
}
