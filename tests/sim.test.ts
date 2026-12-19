import { describe, it, expect } from 'vitest';
import levels from '../src/data/levels.json';
import { LevelDef, MAX_PULL } from '../src/sim/defs';
import { Sim } from '../src/sim/sim';
import { groundFor } from '../src/sim/replay';
import { newer } from '../src/game/update-compare';

const lv = (levels as LevelDef[])[0];
describe('sim', () => {
  it('structures stand still before the first shot', () => {
    const s = new Sim(lv, groundFor(lv));
    for (let i = 0; i < 300; i++) s.step();
    expect(s.score).toBe(0);
    expect(s.catsLeft).toBe(lv.cats.length);
    expect(s.state).toBe('aim');
  });
  it('clamps the pull and launches with power proportional to the pull', () => {
    const c = Sim.clampPull(-500, 0);
    expect(Math.hypot(c.dx, c.dy)).toBeCloseTo(MAX_PULL);
    const a = Sim.launchVelocity(-50, 0), b = Sim.launchVelocity(-100, 0);
    expect(b.vx / a.vx).toBeCloseTo(2);
  });
  it('a bird that misses disappears and the next one loads; no birds left = lost', () => {
    const s = new Sim(lv, groundFor(lv));
    for (let n = 0; n < lv.birds.length; n++) {
      expect(s.launch(MAX_PULL, -10)).toBe(true); // shoot backwards, off the level
      let guard = 0;
      while (s.state !== 'aim' && s.state !== 'lost' && guard++ < 5000) s.step();
    }
    expect(s.state).toBe('lost');
  });
  it('version compare', () => {
    expect(newer('v1.0.10', '1.0.9')).toBe(true);
    expect(newer('1.0.9', '1.0.9')).toBe(false);
    expect(newer('1.1.0', '1.2.0')).toBe(false);
  });
});
