// Every level must be winnable: replays the bot's stored winning shots on the real rules (src/sim).
// Regenerate the shots with `npm run test:levels` after changing levels or physics.
import { describe, it, expect } from 'vitest';
import levels from '../src/data/levels.json';
import solutions from '../src/data/solutions.json';
import { LevelDef } from '../src/sim/defs';
import { playShots, Shot } from '../src/sim/replay';

const L = levels as LevelDef[];
const S = solutions as Record<string, { shots: Shot[]; score: number }>;

describe('levels', () => {
  it('has 30 levels, 10 per world, boss in each 10th', () => {
    expect(L).toHaveLength(30);
    for (const [i, w] of ['meadow', 'desert', 'snow'].entries()) {
      const ws = L.filter((l) => l.world === w);
      expect(ws).toHaveLength(10);
      expect(ws[9].cats.some((c) => c.t === 'boss')).toBe(true);
      expect(L[i * 10 + 9].id).toBe(i * 10 + 10);
    }
  });
  it('introduces birds in order', () => {
    const first = (b: string) => L.find((l) => l.birds.includes(b as never))!.id;
    expect(first('sparrow')).toBe(1);
    expect(first('chicks')).toBeLessThan(first('hummingbird'));
    expect(first('hummingbird')).toBeLessThanOrEqual(10);
    expect(first('owl')).toBeGreaterThan(10);
    expect(first('owl')).toBeLessThanOrEqual(20);
    expect(first('goose')).toBeGreaterThan(20);
    const firstMat = (m: string) => L.find((l) => l.blocks.some((b) => b.m === m))!.id;
    expect(firstMat('stone')).toBeGreaterThan(10);
    expect(firstMat('ice')).toBeGreaterThan(20);
    expect(firstMat('glass')).toBeGreaterThan(20);
  });
  for (const lv of L) {
    it(`level ${lv.id} is winnable`, () => {
      const sol = S[String(lv.id)];
      expect(sol, 'no stored solution').toBeTruthy();
      const r = playShots(lv, sol.shots);
      expect(r.sim.state).toBe('won');
      expect(r.sim.stars()).toBeGreaterThanOrEqual(1);
      expect(lv.stars[1]).toBeLessThanOrEqual(lv.stars[2]);
    });
  }
});
