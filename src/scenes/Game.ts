// Gameplay (mockups 03-05). The physics and rules live in src/sim; this scene draws them and handles input/camera.
import Phaser from 'phaser';
import levelsJson from '../data/levels.json';
import groundJson from '../data/ground.json';
import solutions from '../data/solutions.json';
import { BIRDS, BirdType, CATS, CHICK, LevelDef, MAX_PULL, SLING_X, Material } from '../sim/defs';
import { Ent, Sim, SimEvent } from '../sim/sim';
import { Shot } from '../sim/replay';
import { goTo, fadeIn, text, W, H } from '../game/ui';
import { sfx, unlockAudio, startMusic } from '../game/audio';
import { save, recordResult } from '../game/save';

const LEVELS = levelsJson as LevelDef[];
type GroundRec = { ground: number; plateau: number; plateauEnd: number; moundTop: number };
const GROUND = groundJson as Record<string, GroundRec>;
const STEP = 1000 / 60;
const FX: Record<Material, string> = { wood: 'fx_wood', stone: 'fx_stone', glass: 'fx_glass', ice: 'fx_ice' };

export class GameScene extends Phaser.Scene {
  sim!: Sim;
  level!: LevelDef;
  gr!: GroundRec;
  sprites = new Map<number, Phaser.GameObjects.Image>();
  nests = new Map<number, Phaser.GameObjects.Image>();
  queue: Phaser.GameObjects.Image[] = [];
  loaded: Phaser.GameObjects.Image | null = null;
  sling!: Phaser.GameObjects.Image;
  bandBack!: Phaser.GameObjects.Image;
  bandFront!: Phaser.GameObjects.Image;
  pouch!: Phaser.GameObjects.Image;
  dots!: Phaser.GameObjects.Graphics;
  trail!: Phaser.GameObjects.Graphics;
  trailPts: { x: number; y: number }[] = [];
  acc = 0;
  dragging = false;
  pull = { dx: 0, dy: 0 };
  intro = true;
  over = false;
  panning: { x: number; y: number; sx: number; sy: number } | null = null;
  pinch: { d: number; z: number } | null = null;
  fitZoom = 1;
  userCam = 0; // ms since the player moved the camera
  followId = 0;
  speed = 1;
  bot: Shot[] | null = null;
  botTap = false;
  botLaunchStep = 0;
  stretchSound = 0;

  constructor() { super('Game'); }

  init(data: { id?: number }) {
    const id = Phaser.Math.Clamp(data.id ?? 1, 1, LEVELS.length);
    this.level = LEVELS[id - 1];
    this.gr = GROUND[this.level.world];
    this.sprites = new Map();
    this.nests = new Map();
    this.queue = [];
    this.loaded = null;
    this.acc = 0;
    this.dragging = false;
    this.intro = true;
    this.over = false;
    this.panning = null;
    this.pinch = null;
    this.trailPts = [];
    this.followId = 0;
    const q = new URLSearchParams(location.search);
    this.speed = Number(q.get('speed') ?? 1) || 1;
    const sol = (solutions as Record<string, { shots: Shot[] }>)[String(id)];
    this.bot = q.has('bot') && sol ? [...sol.shots] : null;
  }

  create() {
    fadeIn(this);
    const lv = this.level, g = this.gr;
    this.sim = new Sim(lv, g);
    const Wl = lv.width;

    // background: the world picture, mirrored copies to the right, sky strip stretched upward
    const tiles = Math.ceil((Wl + 200) / 1344);
    for (let i = 0; i < tiles; i++) {
      const flip = i % 2 === 1;
      this.add.image(i * 1344, 0, `bg_${lv.world}`).setOrigin(0, 0).setFlipX(flip).setDepth(-10);
      this.add.image(i * 1344, 0, `sky_${lv.world}`).setOrigin(0, 1).setDisplaySize(1344, 900).setFlipX(flip).setDepth(-10);
    }
    this.add.image(0, g.moundTop, `mound_${lv.world}`).setOrigin(0, 0).setDepth(-5);

    // camera
    this.fitZoom = Math.min(1, Math.max(0.6, W / Wl));
    const cam = this.cameras.main;
    const top = H - H / 0.6;
    cam.setBounds(0, top, Wl, H - top);
    cam.setZoom(1);
    cam.centerOn(W / 2, H / 2);

    // slingshot
    const p = this.sim.pouch;
    this.sling = this.add.image(SLING_X, g.plateau + 6, 'slingshot').setOrigin(0.5, 1).setDepth(1);
    this.sling.setScale(262 / this.sling.height);
    this.bandBack = this.add.image(0, 0, 'band_strip').setOrigin(0, 0.5).setDepth(2);
    this.bandFront = this.add.image(0, 0, 'band_strip').setOrigin(0, 0.5).setDepth(6);
    this.pouch = this.add.image(p.x, p.y, 'pouch').setDepth(5);
    this.pouch.setScale(62 / this.pouch.width);
    this.dots = this.add.graphics().setDepth(7);
    this.trail = this.add.graphics().setDepth(3);

    // waiting birds
    const n = lv.birds.length;
    const gap = Math.min(64, (SLING_X - 80) / Math.max(1, n - 1));
    lv.birds.forEach((b, i) => {
      const im = this.add.image(SLING_X - 70 - i * gap, g.plateau + 2, `${b}_normal`).setOrigin(0.5, 1).setDepth(4 - i * 0.01);
      im.setScale((BIRDS[b].draw * 1.05) / im.width);
      this.queue.push(im);
      this.tweens.add({ targets: im, scaleY: im.scaleY * 1.06, duration: 380, delay: 600 + i * 260, yoyo: true, repeat: -1, repeatDelay: 1800 + i * 300, ease: 'Sine.easeInOut' });
    });

    // world objects
    for (const e of this.sim.ents.values()) this.makeSprite(e);
    this.syncSprites();
    this.drawBand(p.x, p.y);

    this.setupInput();
    this.scene.launch('Hud', { game: this });
    this.scene.bringToTop('Hud');

    // intro: pan across the level and back to the slingshot, ending on the play view (1.5 s)
    const right = Math.max(0, Wl - W);
    cam.scrollX = 0;
    this.tweens.addCounter({
      from: 0, to: 1, duration: 1500, ease: 'Linear',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        if (!this.intro) return;
        if (t < 0.42) { const k = Phaser.Math.Easing.Sine.InOut(t / 0.42); cam.setZoom(1); cam.scrollX = right * k; cam.scrollY = 0; }
        else if (t < 0.52) { cam.scrollX = right; }
        else {
          const k = Phaser.Math.Easing.Sine.InOut((t - 0.52) / 0.48);
          cam.setZoom(Phaser.Math.Linear(1, this.fitZoom, k));
          this.placeCamera(Phaser.Math.Linear(right + W / 2, this.playCenterX(), k), Phaser.Math.Linear(H / 2, this.playCenterY(), k));
        }
      },
      onComplete: () => this.endIntro(),
    });
    this.loadNextBird();
    this.input.keyboard?.on('keydown-ESC', () => this.events.emit('ui-pause'));
    this.input.keyboard?.on('keydown-R', () => this.restart());
    const back = () => this.events.emit('ui-pause');
    window.addEventListener('game-back', back);
    this.events.once('shutdown', () => window.removeEventListener('game-back', back));
    startMusic();
  }

  // ---------- camera helpers ----------
  playCenterX() { const cam = this.cameras.main; return Math.min(this.level.width - W / (2 * cam.zoom), W / (2 * cam.zoom)); }
  playCenterY() { const cam = this.cameras.main; return H - H / (2 * cam.zoom); }
  placeCamera(cx: number, cy: number) {
    const cam = this.cameras.main;
    cam.centerOn(cx, cy);
  }
  endIntro() {
    if (!this.intro) return;
    this.intro = false;
    const cam = this.cameras.main;
    cam.setZoom(this.fitZoom);
    this.placeCamera(this.playCenterX(), this.playCenterY());
    this.events.emit('intro-done');
  }

  restart() { goTo(this, 'Game', { id: this.level.id }); }

  // ---------- sprites ----------
  spriteKey(e: Ent, state?: string): string {
    if (e.kind === 'block') {
      if (e.s === 'crate') return 'crate';
      const r = e.hp / e.maxHp;
      const st = state ?? (r < 0.33 ? 'broken' : r < 0.66 ? 'cracked' : 'intact');
      return `${e.m}_${e.s}_${st}`;
    }
    if (e.kind === 'cat') return `cat_${e.t}_${state ?? 'normal'}`;
    if (e.kind === 'egg') return 'egg';
    if (e.kind === 'bird') return e.b === 'chick' ? 'chick_single_flying' : `${e.b}_${state ?? 'flying'}`;
    return '';
  }

  makeSprite(e: Ent) {
    if (e.kind === 'static') return;
    const im = this.add.image(e.body.position.x, e.body.position.y, this.spriteKey(e));
    if (e.kind === 'block') {
      im.setDisplaySize(e.w!, e.h!);
      if (e.s === 'triangle') im.setOrigin(e.m === 'ice' ? 1 / 3 : 0.5, 2 / 3);
      im.setDepth(3);
    } else if (e.kind === 'cat') {
      const c = CATS[e.t!];
      im.setScale(c.draw / im.width);
      im.setOrigin(0.5, 1 - (c.h / 2 + 3) / im.displayHeight);
      im.setFlipX(true);
      im.setDepth(3.5);
    } else if (e.kind === 'egg') {
      im.setScale(30 / im.width);
      im.setOrigin(0.5, 0.6);
      im.setDepth(3.42);
      const nest = this.add.image(im.x, im.y, 'nest').setDepth(3.41);
      nest.setScale(62 / nest.width);
      this.nests.set(e.id, nest);
    } else if (e.kind === 'bird') {
      const d = e.b === 'chick' ? CHICK.draw : BIRDS[e.b as BirdType].draw;
      im.setScale(d / im.width);
      im.setDepth(5);
    }
    this.sprites.set(e.id, im);
  }

  syncSprites() {
    for (const [id, im] of this.sprites) {
      const e = this.sim.ents.get(id);
      if (!e || !e.alive) continue;
      im.setPosition(e.body.position.x, e.body.position.y);
      if (e.kind === 'egg') this.nests.get(id)?.setPosition(e.body.position.x, e.body.position.y + 4);
      if (e.kind === 'bird' && !e.hit) {
        const v = e.body.velocity;
        im.setRotation(Phaser.Math.Clamp(Math.atan2(v.y, v.x), -0.8, 0.9));
      } else if (e.kind === 'bird') {
        im.setRotation(e.body.angle * 0.35);
      } else im.setRotation(e.body.angle);
    }
  }

  // ---------- slingshot ----------
  prongs() {
    const s = this.sling;
    const top = s.y - s.displayHeight;
    return {
      l: { x: s.x - s.displayWidth * 0.36, y: top + s.displayHeight * 0.1 },
      r: { x: s.x + s.displayWidth * 0.33, y: top + s.displayHeight * 0.09 },
    };
  }
  drawBand(px: number, py: number) {
    const { l, r } = this.prongs();
    const set = (im: Phaser.GameObjects.Image, a: { x: number; y: number }) => {
      const d = Math.max(4, Math.hypot(px - a.x, py - a.y));
      im.setPosition(a.x, a.y).setRotation(Math.atan2(py - a.y, px - a.x));
      im.setDisplaySize(d + 6, Phaser.Math.Clamp(15 - d * 0.04, 9, 15));
    };
    set(this.bandBack, r);
    set(this.bandFront, l);
    this.pouch.setPosition(px, py);
    this.pouch.setRotation(Math.atan2(py - (l.y + r.y) / 2, px - (l.x + r.x) / 2) + Math.PI / 2 - (this.dragging ? 0 : Math.PI / 2));
  }

  loadNextBird() {
    const type = this.sim.currentBird;
    if (!type || this.loaded) return;
    const next = this.queue.shift();
    if (!next) return;
    this.loaded = next;
    this.tweens.killTweensOf(next);
    next.setOrigin(0.5, 0.5).setDepth(5.5);
    next.setScale(BIRDS[type].draw / next.width);
    const p = this.sim.pouch;
    this.tweens.add({ targets: next, x: p.x, y: p.y - 4, duration: 380, ease: 'Quad.easeOut', onUpdate: (tw) => { next.y -= Math.sin((tw.progress) * Math.PI) * 30 * 0.1; } });
    // shuffle the rest of the line forward
    const gap = Math.min(64, (SLING_X - 80) / Math.max(1, this.level.birds.length - 1));
    this.queue.forEach((im, i) => this.tweens.add({ targets: im, x: SLING_X - 70 - i * gap, duration: 300, delay: 100 + i * 60 }));
    this.events.emit('bird-loaded', type);
  }

  // ---------- input ----------
  setupInput() {
    const cam = this.cameras.main;
    this.input.on('pointerdown', (ptr: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      unlockAudio();
      if (over.length || this.over) return;
      if (this.intro) { this.endIntro(); return; }
      const pts = this.input.manager.pointers.filter((pp) => pp.isDown);
      if (pts.length >= 2) {
        this.dragging = false;
        this.panning = null;
        this.pinch = { d: Phaser.Math.Distance.Between(pts[0].x, pts[0].y, pts[1].x, pts[1].y), z: cam.zoom };
        return;
      }
      const wp = cam.getWorldPoint(ptr.x, ptr.y);
      const p = this.sim.pouch;
      if (this.sim.state === 'aim' && this.loaded && Phaser.Math.Distance.Between(wp.x, wp.y, p.x, p.y) < 90 / Math.min(1, cam.zoom) * 0.8 && !this.bot) {
        this.dragging = true;
        this.pull = { dx: 0, dy: 0 };
        this.tweens.killTweensOf(this.loaded);
        return;
      }
      if (this.sim.state === 'flying') {
        if (this.sim.ability()) return;
      }
      this.panning = { x: ptr.x, y: ptr.y, sx: cam.scrollX, sy: cam.scrollY };
    });
    this.input.on('pointermove', (ptr: Phaser.Input.Pointer) => {
      if (this.pinch) {
        const pts = this.input.manager.pointers.filter((pp) => pp.isDown);
        if (pts.length >= 2) {
          const d = Phaser.Math.Distance.Between(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
          this.zoomTo(this.pinch.z * (d / this.pinch.d), (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
        }
        return;
      }
      if (this.dragging) {
        const wp = cam.getWorldPoint(ptr.x, ptr.y);
        const p = this.sim.pouch;
        const c = Sim.clampPull(wp.x - p.x, wp.y - p.y);
        // never pull forward past the slingshot
        if (c.dx > 30) c.dx = 30;
        const before = Math.hypot(this.pull.dx, this.pull.dy);
        this.pull = c;
        const now = Math.hypot(c.dx, c.dy);
        if (now - this.stretchSound > 28 || (now > before && now >= MAX_PULL - 1 && this.stretchSound < MAX_PULL - 1)) { sfx('stretch', 0.5 + now / MAX_PULL); this.stretchSound = now; }
        if (now < this.stretchSound - 40) this.stretchSound = now;
        return;
      }
      if (this.panning && ptr.isDown) {
        cam.scrollX = this.panning.sx - (ptr.x - this.panning.x) / cam.zoom;
        cam.scrollY = this.panning.sy - (ptr.y - this.panning.y) / cam.zoom;
        this.userCam = 0;
      }
    });
    const up = () => {
      if (this.pinch) {
        if (this.input.manager.pointers.filter((pp) => pp.isDown).length < 2) this.pinch = null;
        return;
      }
      this.panning = null;
      if (!this.dragging) return;
      this.dragging = false;
      this.stretchSound = 0;
      const ok = this.sim.launch(this.pull.dx, this.pull.dy);
      if (!ok) { this.pull = { dx: 0, dy: 0 }; return; }
      this.afterLaunch();
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.input.on('wheel', (ptr: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (this.intro) this.endIntro();
      this.zoomTo(cam.zoom * (dy > 0 ? 0.9 : 1.1), ptr.x, ptr.y);
    });
  }

  zoomTo(z: number, sx: number, sy: number) {
    const cam = this.cameras.main;
    const before = cam.getWorldPoint(sx, sy);
    cam.setZoom(Phaser.Math.Clamp(z, Math.max(0.6, W / this.level.width) * 0.999, 1.4));
    cam.preRender();
    const after = cam.getWorldPoint(sx, sy);
    cam.scrollX += before.x - after.x;
    cam.scrollY += before.y - after.y;
    this.userCam = 0;
  }

  afterLaunch() {
    const p = this.sim.pouch;
    sfx('launch');
    const im = this.loaded;
    this.loaded = null;
    im?.destroy();
    this.pull = { dx: 0, dy: 0 };
    // band snaps back
    const s = { x: this.pouch.x, y: this.pouch.y };
    this.tweens.addCounter({ from: 0, to: 1, duration: 260, ease: 'Elastic.easeOut', easeParams: [1.2, 0.4], onUpdate: (tw) => {
      const t = tw.getValue() ?? 0;
      this.drawBand(Phaser.Math.Linear(s.x, p.x, t), Phaser.Math.Linear(s.y, p.y, t));
    } });
    this.trailPts = [];
    this.trail.clear();
  }

  // ---------- events from the simulation ----------
  handle(ev: SimEvent) {
    switch (ev.e) {
      case 'launch': {
        const e = this.sim.ents.get(ev.id)!;
        this.makeSprite(e);
        this.followId = e.id;
        this.events.emit('launched');
        break;
      }
      case 'split': {
        this.sprites.get(ev.from)?.destroy();
        this.sprites.delete(ev.from);
        for (const id of ev.ids) this.makeSprite(this.sim.ents.get(id)!);
        this.followId = ev.ids[1];
        sfx('split');
        this.puff('fx_feathers', this.sim.ents.get(ev.ids[1])!.body.position.x, this.sim.ents.get(ev.ids[1])!.body.position.y, 4, 0.18);
        break;
      }
      case 'boost': {
        const e = this.sim.ents.get(ev.id)!;
        sfx('boost');
        this.puff('fx_feathers', e.body.position.x, e.body.position.y, 5, 0.2);
        const im = this.sprites.get(ev.id);
        if (im) this.tweens.add({ targets: im, scaleX: im.scaleX * 1.25, duration: 120, yoyo: true });
        break;
      }
      case 'explode': {
        this.sprites.get(ev.id)?.destroy();
        this.sprites.delete(ev.id);
        sfx('explosion');
        const ex = this.add.image(ev.x, ev.y, 'fx_explosion').setDepth(9);
        ex.setScale(0.25);
        this.tweens.add({ targets: ex, scale: 1.6, alpha: { from: 1, to: 0 }, angle: 25, duration: 650, ease: 'Cubic.easeOut', onComplete: () => ex.destroy() });
        this.puff('fx_feathers', ev.x, ev.y, 6, 0.3);
        this.puff('fx_dust', ev.x, ev.y, 4, 0.45);
        this.cameras.main.shake(260, 0.012);
        break;
      }
      case 'birdHit': {
        const e = this.sim.ents.get(ev.id);
        const im = this.sprites.get(ev.id);
        if (e && im && e.b !== 'chick') im.setTexture(`${e.b}_hurt`);
        break;
      }
      case 'birdGone': {
        const im = this.sprites.get(ev.id);
        if (im) {
          this.puff('fx_feathers', ev.x, ev.y, 5, 0.22);
          sfx('feathers');
          this.tweens.add({ targets: im, alpha: 0, scale: im.scale * 0.6, duration: 250, onComplete: () => im.destroy() });
        }
        this.sprites.delete(ev.id);
        break;
      }
      case 'impact': {
        const v = Math.min(1, ev.speed / 10);
        if (ev.m === 'cat' || ev.m === 'ground') { if (ev.speed > 4) sfx('wood', v * 0.5); }
        else sfx(ev.m, v);
        if (ev.speed > 5) this.puff('fx_dust', ev.x, ev.y, 1, 0.12, 300);
        break;
      }
      case 'damage': {
        const e = this.sim.ents.get(ev.id);
        const im = this.sprites.get(ev.id);
        if (e && im && e.kind === 'block' && e.alive) im.setTexture(this.spriteKey(e));
        break;
      }
      case 'catHurt': {
        const e = this.sim.ents.get(ev.id), im = this.sprites.get(ev.id);
        if (e && im) { im.setTexture(this.spriteKey(e, 'hurt')); sfx('catHurt'); }
        break;
      }
      case 'destroy': {
        const im = this.sprites.get(ev.id);
        im?.destroy();
        this.sprites.delete(ev.id);
        this.burst(FX[ev.m], ev.x, ev.y);
        sfx(ev.m);
        this.popText(`+${ev.points}`, ev.x, ev.y - 10, '#ffe14a');
        break;
      }
      case 'catDefeated': {
        const e = this.sim.ents.get(ev.id), im = this.sprites.get(ev.id);
        this.sprites.delete(ev.id);
        sfx('catDefeated');
        if (e && im) {
          im.setTexture(this.spriteKey(e, 'defeated'));
          this.tweens.add({ targets: im, y: im.y - 26, angle: im.angle + (Math.random() < 0.5 ? -12 : 12), duration: 420, ease: 'Quad.easeOut' });
          this.time.delayedCall(650, () => {
            this.puff('fx_dust', im.x, im.y, 1, 0.55, 600, true);
            this.tweens.add({ targets: im, alpha: 0, scale: im.scale * 0.7, duration: 220, onComplete: () => im.destroy() });
          });
        }
        this.popText(`+${ev.points}`, ev.x, ev.y - 50, '#ffffff', 34);
        break;
      }
      case 'egg': {
        const im = this.sprites.get(ev.id);
        this.sprites.delete(ev.id);
        const nest = this.nests.get(ev.id);
        this.nests.delete(ev.id);
        if (nest) this.tweens.add({ targets: nest, alpha: 0, duration: 400, onComplete: () => nest.destroy() });
        sfx('egg');
        if (im) {
          this.tweens.add({ targets: im, y: im.y - 90, scale: im.scale * 1.6, angle: 0, duration: 520, ease: 'Back.easeOut' });
          this.tweens.add({ targets: im, alpha: 0, delay: 520, duration: 260, onComplete: () => im.destroy() });
          for (let i = 0; i < 5; i++) {
            const st = this.add.image(ev.x, ev.y - 40, 'star_gold').setDepth(9).setScale(0.12);
            this.tweens.add({ targets: st, x: ev.x + Phaser.Math.Between(-60, 60), y: ev.y - Phaser.Math.Between(60, 130), alpha: 0, angle: 180, duration: 700, onComplete: () => st.destroy() });
          }
        }
        this.popText(`+${ev.points}`, ev.x, ev.y - 110, '#fff2b8');
        this.events.emit('egg');
        break;
      }
      case 'bonus': {
        const im = this.queue.shift() ?? this.loaded;
        if (im === this.loaded) this.loaded = null;
        sfx('bonus');
        if (im) {
          this.tweens.killTweensOf(im);
          this.tweens.add({ targets: im, y: im.y - 46, duration: 220, yoyo: true, ease: 'Quad.easeOut', onComplete: () => {
            this.puff('fx_feathers', im.x, im.y - 30, 4, 0.18);
            this.tweens.add({ targets: im, alpha: 0, duration: 200, onComplete: () => im.destroy() });
          } });
          this.popText(`+${ev.points}`, im.x, im.y - 90, '#ffe14a', 34);
        }
        break;
      }
      case 'state': {
        if (ev.state === 'aim') this.loadNextBird();
        if (ev.state === 'won' || ev.state === 'lost') this.finish(ev.state === 'won');
        break;
      }
    }
  }

  finish(won: boolean) {
    if (this.over) return;
    this.over = true;
    const stars = this.sim.stars();
    if (won) recordResult(this.level.id, stars, this.sim.score);
    this.time.delayedCall(won ? 300 : 700, () => this.events.emit(won ? 'won' : 'lost', { stars, score: this.sim.score, eggs: this.sim.eggs }));
  }

  // ---------- effects ----------
  /** block burst: pieces of the matching fx sprite fly out, spin and fade */
  burst(key: string, x: number, y: number) {
    const big = this.add.image(x, y, key).setDepth(8).setScale(0.22);
    this.tweens.add({ targets: big, scale: 0.55, alpha: { from: 1, to: 0 }, duration: 420, ease: 'Quad.easeOut', onComplete: () => big.destroy() });
    for (let i = 0; i < 8; i++) {
      const p = this.add.image(x, y, key).setDepth(8);
      p.setScale(Phaser.Math.FloatBetween(0.13, 0.24)).setAngle(Phaser.Math.Between(0, 360));
      const a = Phaser.Math.FloatBetween(-Math.PI, 0), sp = Phaser.Math.FloatBetween(120, 300);
      const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
      const dur = Phaser.Math.Between(650, 1000);
      this.tweens.addCounter({ from: 0, to: 1, duration: dur, onUpdate: (tw) => {
        const t = (tw.getValue() ?? 0) * dur / 1000;
        p.setPosition(x + vx * t, y + vy * t + 520 * t * t);
        p.angle += 6;
        p.setAlpha(1 - (tw.getValue() ?? 0) ** 2);
      }, onComplete: () => p.destroy() });
    }
  }
  puff(key: string, x: number, y: number, n: number, scale: number, dur = 700, single = false) {
    for (let i = 0; i < n; i++) {
      const p = this.add.image(x, y, key).setDepth(8).setScale(scale * 0.5).setAngle(Phaser.Math.Between(-30, 30));
      const dx = single ? 0 : Phaser.Math.Between(-70, 70), dy = single ? -20 : Phaser.Math.Between(-80, 20);
      this.tweens.add({ targets: p, x: x + dx, y: y + dy, scale: scale * Phaser.Math.FloatBetween(0.9, 1.3), alpha: 0, angle: p.angle + Phaser.Math.Between(-90, 90), duration: dur, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
    }
  }
  popText(s: string, x: number, y: number, color: string, size = 26) {
    const t = text(this, x, y, s, size, { color }).setDepth(9);
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 1000, delay: 250, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  // ---------- frame ----------
  update(_t: number, delta: number) {
    const dt = Math.min(delta, 100) * this.speed;
    if (!this.intro && !this.over || this.sim.state === 'bonus') {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 6 * this.speed) {
        this.botTick();
        this.sim.step();
        for (const ev of this.sim.drain()) this.handle(ev);
        this.acc -= STEP;
        n++;
      }
    }
    this.syncSprites();
    this.updateSling();
    this.updateCamera(delta);
    this.updateTrail();
  }

  botTick() {
    if (!this.bot || this.intro) return;
    if (this.sim.state === 'aim' && this.loaded && this.bot.length) {
      const s = this.bot[0];
      this.pull = { dx: s.dx, dy: s.dy };
      if (this.sim.launch(s.dx, s.dy)) {
        this.bot.shift();
        this.botTap = s.tap !== null;
        this.botLaunchStep = this.sim.steps;
        (this as unknown as { botShot: Shot }).botShot = s;
        this.afterLaunch();
      }
    } else if (this.botTap && this.sim.state === 'flying') {
      const s = (this as unknown as { botShot: Shot }).botShot;
      const hit = s.tap === -1 && this.sim.active[0]?.hit;
      if (hit || (s.tap! >= 0 && this.sim.steps - this.botLaunchStep >= s.tap!)) { this.sim.ability(); this.botTap = false; }
    }
  }

  updateSling() {
    const p = this.sim.pouch;
    this.dots.clear();
    if (this.dragging && this.loaded) {
      const x = p.x + this.pull.dx, y = p.y + this.pull.dy;
      this.drawBand(x, y);
      this.loaded.setPosition(x, y).setRotation(Math.atan2(-this.pull.dy, -this.pull.dx) * 0.5);
      const len = Math.hypot(this.pull.dx, this.pull.dy);
      if (len > 18) {
        const v = Sim.launchVelocity(this.pull.dx, this.pull.dy);
        const pts = Sim.preview(x, y, v.vx, v.vy, 22, 2);
        pts.forEach((q, i) => {
          const r = 6.5 - i * 0.18;
          this.dots.fillStyle(0x3d200c, 0.55).fillCircle(q.x, q.y + 1.5, r + 2);
          this.dots.fillStyle(0xffffff, 0.95 - i * 0.025).fillCircle(q.x, q.y, r);
        });
      }
    } else if (this.loaded && !this.tweens.isTweening(this.loaded)) {
      this.loaded.setPosition(p.x, p.y - 4).setRotation(0);
    }
  }

  updateTrail() {
    const e = this.sim.ents.get(this.followId);
    if (e && e.alive && e.kind === 'bird' && !e.hit && this.sim.state === 'flying') {
      const last = this.trailPts[this.trailPts.length - 1];
      const q = e.body.position;
      if (!last || Math.hypot(q.x - last.x, q.y - last.y) > 26) this.trailPts.push({ x: q.x, y: q.y });
    }
    this.trail.clear();
    this.trailPts.forEach((q, i) => this.trail.fillStyle(0xffffff, 0.75).fillCircle(q.x, q.y, i % 3 === 0 ? 5 : 3.5));
  }

  updateCamera(delta: number) {
    if (this.intro) return;
    this.userCam += delta;
    const cam = this.cameras.main;
    const e = this.sim.ents.get(this.followId);
    const viewW = W / cam.zoom, viewH = H / cam.zoom;
    let tx: number | null = null, ty: number | null = null; // wanted view centre
    if (e && e.alive && e.kind === 'bird' && this.sim.state === 'flying') {
      const q = e.body.position;
      tx = q.x + viewW * 0.1;
      ty = Math.min(H - viewH / 2, q.y);
    } else if (this.sim.state === 'aim' && !this.dragging && this.userCam > 1600) {
      tx = viewW / 2; ty = H - viewH / 2;
    }
    if (tx !== null && ty !== null && !this.panning && !this.pinch) {
      const k = 1 - Math.pow(0.0025, delta / 1000);
      const m = cam.midPoint;
      cam.centerOn(m.x + (tx - m.x) * k, m.y + (ty - m.y) * k);
    }
  }
}
