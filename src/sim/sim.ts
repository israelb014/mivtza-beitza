// Headless game simulation (Matter.js). The Phaser scene only draws what this class reports,
// so the very same rules run in the browser and in the Node level test.
import Matter from 'matter-js';
import {
  BIRDS, BirdType, BlockDef, CATS, CatType, CHICK, EXPLOSION_R, GRAVITY_STEP, LevelDef, MATERIALS, Material, MAX_PULL,
  MAX_SPEED, POUCH_RISE, SCORE, SHAPE_SIZE, Shape, SLING_X, STEP_MS,
} from './defs';

const { Engine, Bodies, Body, Composite, Events, Vector, Sleeping } = Matter;

export interface GroundInfo { ground: number; plateau: number; plateauEnd: number }

export type Kind = 'block' | 'cat' | 'egg' | 'bird' | 'static';
export interface Ent {
  id: number;
  kind: Kind;
  body: Matter.Body;
  hp: number;
  maxHp: number;
  alive: boolean;
  // block
  m?: Material; s?: Shape; w?: number; h?: number;
  // cat
  t?: CatType;
  // bird
  b?: BirdType | 'chick';
  hit?: boolean;
  still?: number;
  age?: number;
  // egg
  support?: Set<number>;
}

export type SimEvent =
  | { e: 'damage'; id: number; amount: number; x: number; y: number; ratio: number }
  | { e: 'destroy'; id: number; x: number; y: number; m: Material; points: number }
  | { e: 'catHurt'; id: number }
  | { e: 'catDefeated'; id: number; x: number; y: number; points: number }
  | { e: 'egg'; id: number; x: number; y: number; points: number }
  | { e: 'impact'; id: number; x: number; y: number; m: Material | 'cat' | 'ground'; speed: number }
  | { e: 'birdHit'; id: number }
  | { e: 'birdGone'; id: number; x: number; y: number }
  | { e: 'launch'; id: number; b: BirdType }
  | { e: 'split'; ids: number[]; from: number }
  | { e: 'boost'; id: number }
  | { e: 'explode'; id: number; x: number; y: number }
  | { e: 'spawn'; id: number }
  | { e: 'bonus'; index: number; points: number }
  | { e: 'state'; state: SimState };

export type SimState = 'aim' | 'flying' | 'settling' | 'bonus' | 'won' | 'lost';

export class Sim {
  engine: Matter.Engine;
  ents = new Map<number, Ent>();
  byBody = new Map<number, Ent>();
  events: SimEvent[] = [];
  level: LevelDef;
  g: GroundInfo;
  score = 0;
  eggs = 0;
  eggsTotal: number;
  catsLeft: number;
  birdIndex = 0;          // next bird in level.birds to load
  active: Ent[] = [];     // birds currently in the air / on the field
  abilityUsed = false;
  state: SimState = 'aim';
  steps = 0;
  quietSteps = 0;
  sinceLaunch = 0;
  bonusLeft = 0;
  bonusTimer = 0;
  damageOn = false;
  groundBody: Matter.Body;
  private nextId = 1;

  constructor(level: LevelDef, g: GroundInfo) {
    this.level = level;
    this.g = g;
    this.engine = Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8 });
    this.engine.gravity.y = 1;
    this.engine.gravity.scale = 0.001;
    const G = g.ground;
    // ground + the raised slingshot ground (same shape as the mound picture, simplified to a convex polygon)
    this.groundBody = Bodies.rectangle(level.width / 2, G + 150, level.width + 3000, 300, { isStatic: true, friction: 1, label: 'ground' });
    const mound = Bodies.fromVertices(0, 0, [[
      { x: -900, y: g.plateau }, { x: g.plateauEnd, y: g.plateau },
      { x: g.plateauEnd + 340, y: G + 2 }, { x: g.plateauEnd + 340, y: G + 120 }, { x: -900, y: G + 120 },
    ]], { isStatic: true, friction: 1, label: 'ground' });
    // fromVertices recentres on the centroid; move it back so the vertices are where we asked
    const minY = mound.bounds.min.y, minX = mound.bounds.min.x;
    Body.setPosition(mound, { x: mound.position.x + (-900 - minX), y: mound.position.y + (g.plateau - minY) });
    this.addStatic(this.groundBody);
    this.addStatic(mound);

    for (const b of level.blocks) this.addBlock(b);
    for (const c of level.cats) this.addCat(c.t, c.x, G - c.y);
    for (const e of level.eggs) this.addEgg(e.x, G - e.y);
    this.eggsTotal = level.eggs.length;
    this.catsLeft = level.cats.length;

    Events.on(this.engine, 'collisionStart', (ev) => this.onCollide(ev.pairs));
    // let the structures settle before anything can be damaged
    for (let i = 0; i < 90; i++) Engine.update(this.engine, STEP_MS);
    this.damageOn = true;
  }

  // ---------- building ----------
  private add(ent: Omit<Ent, 'id'>): Ent {
    const e = { ...ent, id: this.nextId++ } as Ent;
    this.ents.set(e.id, e);
    this.byBody.set(e.body.id, e);
    for (const p of e.body.parts) this.byBody.set(p.id, e);
    Composite.add(this.engine.world, e.body);
    return e;
  }
  private addStatic(body: Matter.Body) {
    this.add({ kind: 'static', body, hp: 1e9, maxHp: 1e9, alive: true });
  }

  addBlock(d: BlockDef): Ent {
    const size = SHAPE_SIZE[d.s];
    const w = d.w ?? size.w, h = d.h ?? size.h;
    const mat = MATERIALS[d.m];
    const x = d.x, y = this.g.ground - d.y;
    const opts: Matter.IChamferableBodyDefinition = { density: mat.density, friction: mat.friction, frictionStatic: 1, restitution: 0.04, label: 'block', slop: 0.03 };
    let body: Matter.Body;
    if (d.s === 'circle') body = Bodies.circle(x, y, w / 2, opts);
    else if (d.s === 'triangle') {
      // isosceles, or a right triangle for ice (the ice art is a wedge). Vertices relative to the box centre.
      const v = d.m === 'ice'
        ? [{ x: -w / 2, y: h / 2 }, { x: w / 2, y: h / 2 }, { x: -w / 2, y: -h / 2 }]
        : [{ x: -w / 2, y: h / 2 }, { x: w / 2, y: h / 2 }, { x: 0, y: -h / 2 }];
      body = Bodies.fromVertices(x, y, [v], opts);
      // centroid offset so the box centre stays where the level put it
      const cx = (v[0].x + v[1].x + v[2].x) / 3, cy = (v[0].y + v[1].y + v[2].y) / 3;
      Body.setPosition(body, { x: x + cx, y: y + cy });
    } else body = Bodies.rectangle(x, y, w, h, opts);
    if (d.r) Body.setAngle(body, (d.r * Math.PI) / 180);
    const hp = mat.hp * (d.s === 'plank' ? 1.1 : d.s === 'crate' ? 1.3 : 1) * Math.sqrt((w * h) / 2304);
    return this.add({ kind: 'block', body, hp, maxHp: hp, alive: true, m: d.m, s: d.s, w, h });
  }

  addCat(t: CatType, x: number, y: number): Ent {
    const c = CATS[t];
    const body = Bodies.rectangle(x, y, c.w, c.h, { chamfer: { radius: Math.min(c.w, c.h) * 0.3 }, density: 0.0022, friction: 0.8, frictionStatic: 1, restitution: 0.05, label: 'cat' });
    return this.add({ kind: 'cat', body, hp: c.hp, maxHp: c.hp, alive: true, t });
  }

  addEgg(x: number, y: number): Ent {
    const body = Bodies.circle(x, y, 13, { density: 0.0015, friction: 0.9, frictionStatic: 1, restitution: 0.1, label: 'egg' });
    return this.add({ kind: 'egg', body, hp: 1, maxHp: 1, alive: true, support: new Set() });
  }

  // ---------- slingshot ----------
  get pouch() { return { x: SLING_X, y: this.g.plateau - POUCH_RISE }; }
  get currentBird(): BirdType | null { return this.state === 'aim' && this.birdIndex < this.level.birds.length ? this.level.birds[this.birdIndex] : null; }
  birdsLeft() { return this.level.birds.length - this.birdIndex; }

  /** Clamp a pull vector (from the pouch rest point) to the sling radius. */
  static clampPull(dx: number, dy: number) {
    const d = Math.hypot(dx, dy);
    if (d > MAX_PULL) { dx *= MAX_PULL / d; dy *= MAX_PULL / d; }
    return { dx, dy };
  }
  static launchVelocity(dx: number, dy: number) {
    const p = Sim.clampPull(dx, dy);
    const k = MAX_SPEED / MAX_PULL;
    return { vx: -p.dx * k, vy: -p.dy * k };
  }
  /** Ballistic preview: positions every `every` steps for `n` points (no collisions). */
  static preview(x: number, y: number, vx: number, vy: number, n = 26, every = 2) {
    const pts: { x: number; y: number }[] = [];
    for (let i = 1; i <= n * every; i++) {
      vy += GRAVITY_STEP; x += vx; y += vy;
      if (i % every === 0) pts.push({ x, y });
    }
    return pts;
  }

  launch(dx: number, dy: number): boolean {
    const type = this.currentBird;
    if (!type) return false;
    const p = Sim.clampPull(dx, dy);
    if (Math.hypot(p.dx, p.dy) < 18) return false;
    const def = BIRDS[type];
    const { vx, vy } = Sim.launchVelocity(p.dx, p.dy);
    const body = Bodies.circle(this.pouch.x + p.dx, this.pouch.y + p.dy, def.r, { density: def.density, friction: 0.6, restitution: 0.25, frictionAir: 0, label: 'bird' });
    const e = this.add({ kind: 'bird', body, hp: 1, maxHp: 1, alive: true, b: type, hit: false, still: 0, age: 0 });
    Body.setVelocity(body, { x: vx, y: vy });
    this.birdIndex++;
    this.active.push(e);
    this.abilityUsed = false;
    this.sinceLaunch = 0;
    this.setState('flying');
    this.events.push({ e: 'launch', id: e.id, b: type });
    return true;
  }

  /** Tap ability of the bird in flight. Returns true if something happened. */
  ability(): boolean {
    if (this.state !== 'flying' || this.abilityUsed) return false;
    const bird = this.active[0];
    if (!bird || !bird.alive) return false;
    const type = bird.b;
    if (type === 'sparrow' || type === 'goose' || type === 'chick') return false;
    if (bird.hit && type !== 'owl') return false;
    this.abilityUsed = true;
    const v = bird.body.velocity;
    const pos = bird.body.position;
    if (type === 'chicks') {
      const speed = Math.max(6, Vector.magnitude(v));
      const ang = Math.atan2(v.y, v.x);
      const ids: number[] = [];
      this.removeEnt(bird, false);
      this.active = this.active.filter((b) => b !== bird);
      for (const da of [-0.2, 0, 0.2]) {
        const body = Bodies.circle(pos.x + Math.cos(ang + da) * 6, pos.y + Math.sin(ang + da) * 14, CHICK.r, { density: CHICK.density, friction: 0.6, restitution: 0.3, frictionAir: 0, label: 'bird' });
        Body.setVelocity(body, { x: Math.cos(ang + da) * speed, y: Math.sin(ang + da) * speed });
        const c = this.add({ kind: 'bird', body, hp: 1, maxHp: 1, alive: true, b: 'chick', hit: false, still: 0, age: 0 });
        this.active.push(c);
        ids.push(c.id);
      }
      this.events.push({ e: 'split', ids, from: bird.id });
      return true;
    }
    if (type === 'hummingbird') {
      const sp = Vector.magnitude(v);
      const ns = Math.min(34, Math.max(sp * 2.1, 20));
      Body.setVelocity(bird.body, { x: (v.x / (sp || 1)) * ns, y: (v.y / (sp || 1)) * ns });
      this.events.push({ e: 'boost', id: bird.id });
      return true;
    }
    if (type === 'owl') {
      this.explode(bird);
      return true;
    }
    return false;
  }

  private explode(bird: Ent) {
    const { x, y } = bird.body.position;
    this.events.push({ e: 'explode', id: bird.id, x, y });
    this.removeEnt(bird, false);
    this.active = this.active.filter((b) => b !== bird);
    for (const e of [...this.ents.values()]) {
      if (!e.alive || e.kind === 'static' || e.kind === 'bird') continue;
      const p = e.body.position;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > EXPLOSION_R) continue;
      const f = 1 - d / EXPLOSION_R;
      Sleeping.set(e.body, false);
      const dir = d > 1 ? { x: (p.x - x) / d, y: (p.y - y) / d } : { x: 0, y: -1 };
      const push = (13 * f) / Math.sqrt(Math.max(1, e.body.mass / 4));
      Body.setVelocity(e.body, { x: e.body.velocity.x + dir.x * push, y: e.body.velocity.y + dir.y * push - 2 * f });
      Body.setAngularVelocity(e.body, e.body.angularVelocity + (dir.x > 0 ? 0.08 : -0.08) * f);
      if (e.kind !== 'egg') this.hurt(e, 25 + 130 * f);
    }
    this.wakeAll();
  }

  // ---------- damage ----------
  private onCollide(pairs: Matter.Pair[]) {
    for (const pair of pairs) {
      const a = this.byBody.get(pair.bodyA.id), b = this.byBody.get(pair.bodyB.id);
      if (!a || !b) continue;
      const n = pair.collision.normal;
      const rv = { x: a.body.velocity.x - b.body.velocity.x, y: a.body.velocity.y - b.body.velocity.y };
      const speed = Math.abs(rv.x * n.x + rv.y * n.y);
      // eggs: collected on reaching the ground, remember which blocks hold them
      for (const [egg, other] of [[a, b], [b, a]] as const) {
        if (egg.kind !== 'egg' || !egg.alive) continue;
        if (other.kind === 'static' && this.damageOn) this.collectEgg(egg);
        else if (other.kind === 'block') egg.support!.add(other.id);
      }
      for (const [bird, other] of [[a, b], [b, a]] as const) {
        if (bird.kind === 'bird' && !bird.hit && other.kind !== 'bird') {
          bird.hit = true;
          this.events.push({ e: 'birdHit', id: bird.id });
        }
      }
      if (!this.damageOn || speed < 1.3) continue;
      const cp = pair.collision.supports?.[0] ?? a.body.position;
      const mat: Material | 'cat' | 'ground' = a.kind === 'block' ? a.m! : b.kind === 'block' ? b.m! : a.kind === 'cat' || b.kind === 'cat' ? 'cat' : 'ground';
      if (speed > 2.2 && (a.kind !== 'egg' && b.kind !== 'egg')) this.events.push({ e: 'impact', id: a.id, x: cp.x, y: cp.y, m: mat, speed });
      this.applyHit(a, b, speed);
      this.applyHit(b, a, speed);
    }
  }

  private applyHit(target: Ent, by: Ent, speed: number) {
    if (!target.alive || (target.kind !== 'block' && target.kind !== 'cat')) return;
    const base = speed - 1.3;
    if (base <= 0) return;
    const otherMass = by.kind === 'static' ? target.body.mass : by.body.mass;
    let k = 7 * Math.min(3, Math.max(0.5, Math.sqrt(otherMass / 4)));
    if (by.kind === 'bird') {
      const p = by.b === 'chick' ? CHICK.power : BIRDS[by.b as BirdType].power;
      k *= p;
      if (by.b === 'goose' && target.m === 'stone') k *= 2;
      if (target.kind === 'cat') k *= 1.3;
    }
    if (by.kind === 'egg') k *= 0.2;
    this.hurt(target, base * k);
  }

  private hurt(e: Ent, amount: number) {
    if (!e.alive || amount < 1) return;
    const before = e.hp;
    e.hp -= amount;
    const p = e.body.position;
    this.score += Math.round(Math.min(before, amount) * (e.kind === 'cat' ? 3 : 1));
    this.events.push({ e: 'damage', id: e.id, amount, x: p.x, y: p.y, ratio: Math.max(0, e.hp / e.maxHp) });
    if (e.kind === 'cat' && before === e.maxHp && e.hp > 0) this.events.push({ e: 'catHurt', id: e.id });
    if (e.hp <= 0) {
      if (e.kind === 'block') {
        const pts = MATERIALS[e.m!].score;
        this.score += pts;
        this.events.push({ e: 'destroy', id: e.id, x: p.x, y: p.y, m: e.m!, points: pts });
        this.removeEnt(e, true);
        for (const egg of this.ents.values()) if (egg.kind === 'egg' && egg.alive && egg.support!.has(e.id) && this.touching(egg, e)) this.collectEgg(egg);
        for (const egg of this.ents.values()) egg.support?.delete(e.id);
      } else if (e.kind === 'cat') this.defeatCat(e);
    }
  }

  private touching(egg: Ent, block: Ent): boolean {
    // removal already happened, so test the last known geometry: centre distance against the block size
    const p = egg.body.position, q = block.body.position;
    const reach = Math.max(block.w ?? 50, block.h ?? 50) / 2 + 22;
    return Math.hypot(p.x - q.x, p.y - q.y) < reach;
  }

  private defeatCat(e: Ent) {
    const pts = CATS[e.t!].score;
    this.score += pts;
    this.catsLeft--;
    const p = e.body.position;
    this.events.push({ e: 'catDefeated', id: e.id, x: p.x, y: p.y, points: pts });
    this.removeEnt(e, true);
  }

  private collectEgg(egg: Ent) {
    if (!egg.alive) return;
    this.eggs++;
    this.score += SCORE.egg;
    const p = egg.body.position;
    this.events.push({ e: 'egg', id: egg.id, x: p.x, y: p.y, points: SCORE.egg });
    this.removeEnt(egg, true);
  }

  private removeEnt(e: Ent, wake: boolean) {
    if (!e.alive) return;
    e.alive = false;
    Composite.remove(this.engine.world, e.body);
    if (wake) this.wakeAll();
  }

  private wakeAll() {
    for (const e of this.ents.values()) if (e.alive && e.kind !== 'static') Sleeping.set(e.body, false);
  }

  private setState(s: SimState) {
    if (this.state === s) return;
    this.state = s;
    this.events.push({ e: 'state', state: s });
  }

  // ---------- stepping ----------
  isQuiet(): boolean {
    for (const e of this.ents.values()) {
      if (!e.alive || e.kind === 'static') continue;
      const b = e.body;
      if (b.isSleeping) continue;
      if (b.speed > 0.25 || Math.abs(b.angularVelocity) > 0.01) return false;
    }
    return true;
  }

  step() {
    if (this.state === 'won' || this.state === 'lost') return;
    Engine.update(this.engine, STEP_MS);
    this.steps++;
    this.sinceLaunch++;
    const W = this.level.width;
    // out of the level: things that fly off are gone (cats count as defeated, eggs as collected)
    for (const e of [...this.ents.values()]) {
      if (!e.alive || e.kind === 'static') continue;
      const p = e.body.position;
      if (p.x < -500 || p.x > W + 600 || p.y > this.g.ground + 400) {
        if (e.kind === 'cat') this.defeatCat(e);
        else if (e.kind === 'egg') this.collectEgg(e);
        else if (e.kind === 'bird') this.birdGone(e);
        else this.removeEnt(e, false);
      }
    }
    // birds vanish 3 s after they stop moving
    for (const bird of [...this.active]) {
      if (!bird.alive) continue;
      bird.age!++;
      if (bird.body.speed < 0.45 || bird.body.isSleeping) bird.still!++;
      else bird.still = 0;
      if (bird.still! >= 180 || bird.age! > 60 * 14) this.birdGone(bird);
    }
    this.quietSteps = this.isQuiet() ? this.quietSteps + 1 : 0;

    if (this.state === 'flying' && this.active.length === 0) {
      this.setState('settling');
    }
    if (this.catsLeft <= 0 && (this.state === 'aim' || this.state === 'settling' || this.state === 'flying')) {
      if (this.active.length === 0 && (this.quietSteps > 30 || this.sinceLaunch > 60 * 6)) {
        this.bonusLeft = this.birdsLeft();
        this.bonusTimer = 0;
        this.setState('bonus');
      }
    }
    if (this.state === 'settling' && this.catsLeft > 0) {
      if (this.quietSteps > 30 || this.sinceLaunch > 60 * 12) {
        if (this.birdIndex < this.level.birds.length) this.setState('aim');
        else this.setState('lost');
      }
    }
    if (this.state === 'bonus') {
      this.bonusTimer++;
      if (this.bonusTimer % 30 === 0 && this.bonusLeft > 0) {
        this.score += SCORE.birdLeft;
        this.events.push({ e: 'bonus', index: this.birdIndex + (this.birdsLeft() - this.bonusLeft), points: SCORE.birdLeft });
        this.bonusLeft--;
      }
      if (this.bonusLeft === 0 && this.bonusTimer > 30 * (this.birdsLeft() + 1)) this.setState('won');
    }
  }

  private birdGone(bird: Ent) {
    const p = bird.body.position;
    this.events.push({ e: 'birdGone', id: bird.id, x: p.x, y: p.y });
    this.removeEnt(bird, false);
    this.active = this.active.filter((b) => b !== bird);
  }

  stars(): number {
    if (this.state !== 'won') return 0;
    const s = this.level.stars;
    return this.score >= s[2] ? 3 : this.score >= s[1] ? 2 : 1;
  }

  drain(): SimEvent[] {
    const ev = this.events;
    this.events = [];
    return ev;
  }
}
