// Plays a list of shots on a fresh simulation: used by the bot, the level test and the in-game demo (?bot).
import { LevelDef } from './defs';
import { Sim } from './sim';
import ground from '../data/ground.json';

/** tap: steps after launch to use the ability, -1 = on first hit, null = never */
export interface Shot { dx: number; dy: number; tap: number | null }

export function groundFor(level: LevelDef) {
  return (ground as Record<string, { ground: number; plateau: number; plateauEnd: number }>)[level.world];
}

export function playShots(level: LevelDef, shots: Shot[], maxSteps = 60 * 60 * 3) {
  const sim = new Sim(level, groundFor(level));
  let i = 0;
  let launchedAt = -1;
  let tapDone = true;
  let cur: Shot | null = null;
  while (sim.steps < maxSteps) {
    if (sim.state === 'won' || sim.state === 'lost') break;
    if (sim.state === 'aim') {
      if (i >= shots.length) break;
      cur = shots[i++];
      sim.launch(cur.dx, cur.dy);
      launchedAt = sim.steps;
      tapDone = cur.tap === null;
    }
    sim.step();
    if (!tapDone && cur) {
      const ev = sim.events;
      const hit = cur.tap === -1 && ev.some((e) => e.e === 'birdHit');
      if (hit || (cur.tap! >= 0 && sim.steps - launchedAt >= cur.tap!)) { sim.ability(); tapDone = true; }
    }
    sim.events.length = 0;
  }
  return { sim, used: i };
}
