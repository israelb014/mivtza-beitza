// HUD over the level (mockup 03 top bar) and the pause / complete / failed panels (mockups 06-08).
import Phaser from 'phaser';
import type { GameScene } from './Game';
import boxes from '../data/mockup-boxes.json';
import { BIRDS, BirdType } from '../sim/defs';
import { button, goTo, popIn, slot, text, woodPlate, W, H } from '../game/ui';
import { woodPanel } from '../game/panels';
import { sfx, duckMusic } from '../game/audio';
import { save, persist } from '../game/save';

export class HudScene extends Phaser.Scene {
  game2!: GameScene;
  scoreText!: Phaser.GameObjects.Text;
  eggText!: Phaser.GameObjects.Text;
  bar!: Phaser.GameObjects.Graphics;
  barStars: Phaser.GameObjects.Image[] = [];
  shownScore = 0;
  panel: Phaser.GameObjects.Container | null = null;
  pauseBtn!: Phaser.GameObjects.Image;
  hudParts: Phaser.GameObjects.GameObject[] = [];

  constructor() { super('Hud'); }
  init(d: { game: GameScene }) { this.game2 = d.game; this.hudParts = []; this.shownScore = 0; this.panel = null; this.barStars = []; }

  create() {
    const g = this.game2;
    this.pauseBtn = button(this, 60, 60, 'btn_pause', 84, () => this.pause());
    button(this, 60, H - 58, 'btn_restart', 76, () => g.restart());

    // top-right wooden plate: star bar, score, eggs (mockup 03)
    const px = W - 452, py = 14, pw = 436, ph = 108;
    const plate = this.add.graphics();
    woodPlate(plate, px, py, pw, ph, 20);
    slot(plate, px + 18, py + 16, 286, 32);
    this.bar = this.add.graphics();
    text(this, px + 372, py + 32, `שלב ${g.level.id}`, 24, { stroke: 5 });
    slot(plate, px + 18, py + 60, 170, 36);
    slot(plate, px + 204, py + 60, 214, 36);
    const egg = this.add.image(px + 216, py + 78, 'egg');
    egg.setScale(32 / egg.height);
    this.eggText = text(this, px + 300, py + 78, '', 26, { stroke: 5 });
    this.scoreText = text(this, px + 103, py + 78, '0', 28, { stroke: 5 });
    const s = g.level.stars;
    const marks = [s[1] * 0.5, s[1], s[2]];
    marks.forEach((m) => {
      const x = px + 22 + 278 * Math.min(1, m / s[2]) - (m === s[2] ? 12 : 0);
      const im = this.add.image(x, py + 32, 'star_empty');
      im.setScale(40 / im.width);
      im.setData('need', m);
      this.barStars.push(im);
    });
    this.updateHud(true);
    this.hudParts = [...this.children.list];

    g.events.on('ui-pause', this.pause, this);
    g.events.on('won', this.showWon, this);
    g.events.on('lost', this.showLost, this);
    g.events.on('egg', () => this.tweens.add({ targets: egg, scale: egg.scale * 1.5, duration: 140, yoyo: true }));
    g.events.on('intro-done', this.introCards, this);
    this.events.once('shutdown', () => {
      g.events.off('ui-pause', this.pause, this);
      g.events.off('won', this.showWon, this);
      g.events.off('lost', this.showLost, this);
      g.events.off('intro-done', this.introCards, this);
    });
  }

  /** first time a bird appears: a short card that explains its tap ability; level hint below */
  introCards() {
    const g = this.game2;
    if (new URLSearchParams(location.search).has('nocards')) return;
    const fresh = [...new Set(g.level.birds)].filter((b) => !save.seen.includes(b));
    let delay = 0;
    if (g.level.hint) {
      const t = text(this, W / 2, H - 70, g.level.hint, 30);
      t.setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, duration: 300, hold: 3200, yoyo: true, onComplete: () => t.destroy() });
    }
    for (const b of fresh) {
      this.time.delayedCall(delay, () => this.birdCard(b as BirdType));
      delay += 2600;
      save.seen.push(b);
    }
    if (fresh.length) persist();
  }
  birdCard(b: BirdType) {
    const c = this.add.container(W / 2, 200);
    const g = this.add.graphics();
    woodPlate(g, -300, -58, 600, 116, 22);
    const im = this.add.image(220, 0, `${b}_normal`);
    im.setScale(96 / Math.max(im.width, im.height));
    const n = text(this, 120, -22, `ציפור חדשה: ${BIRDS[b].name}`, 30, { origin: [1, 0.5] });
    const a = text(this, 120, 22, BIRDS[b].ability, 22, { origin: [1, 0.5], stroke: 5 });
    c.add([g, im, n, a]);
    popIn(this, c);
    this.time.delayedCall(2300, () => this.tweens.add({ targets: c, alpha: 0, y: 160, duration: 300, onComplete: () => c.destroy() }));
  }

  updateHud(force = false) {
    const g = this.game2, sim = g.sim;
    const target = sim.score;
    if (!force && this.shownScore === target && this.eggText.text) return;
    this.shownScore += Math.ceil((target - this.shownScore) * 0.2);
    if (Math.abs(target - this.shownScore) < 5) this.shownScore = target;
    this.scoreText.setText(this.shownScore.toLocaleString('en-US'));
    this.eggText.setText(`${sim.eggs}/${sim.eggsTotal}`);
    const s = g.level.stars;
    const f = Math.min(1, this.shownScore / s[2]);
    const px = W - 452, py = 14;
    this.bar.clear();
    if (f > 0) {
      this.bar.fillStyle(0xf7b928, 1).fillRoundedRect(px + 21, py + 19, Math.max(26, 280 * f), 26, 13);
      this.bar.fillStyle(0xffe27a, 1).fillRoundedRect(px + 27, py + 22, Math.max(14, 280 * f - 12), 8, 4);
    }
    for (const st of this.barStars) {
      if (st.texture.key === 'star_empty' && this.shownScore >= st.getData('need')) {
        st.setTexture('star_gold');
        this.tweens.add({ targets: st, scale: st.scale * 1.5, duration: 160, yoyo: true });
        sfx('star', 0.6);
      }
    }
  }

  update() { this.updateHud(); }

  hideHud() {
    for (const o of this.hudParts) this.tweens.add({ targets: o, alpha: 0, duration: 250 });
  }

  pause() {
    const g = this.game2;
    if (this.panel || g.over) return;
    this.scene.pause('Game');
    duckMusic(true);
    this.panel = woodPanel(this, 'pause', {
      resume: () => { this.panel?.destroy(); this.panel = null; duckMusic(false); this.scene.resume('Game'); },
      restart: () => { duckMusic(false); this.scene.resume('Game'); g.restart(); },
      map: () => { duckMusic(false); this.scene.resume('Game'); goTo(g, 'Map'); },
    });
  }

  // ---------- level complete (mockup 06) ----------
  showWon(r: { stars: number; score: number; eggs: number }) {
    const g = this.game2;
    sfx('win');
    duckMusic(true);
    this.pauseBtn.disableInteractive();
    this.hideHud();
    const root = this.add.container(0, 0).setDepth(900);
    this.panel = root;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x0a0603, 0.45).setInteractive();
    root.add(dim);
    const box = boxes.panel_complete;
    const c = this.add.container(W / 2, H / 2);
    root.add(c);
    const at = (x: number, y: number) => [x - W / 2, y - H / 2] as const;
    // celebrating birds behind the banner
    const cel = (key: string, x: number, y: number, w: number, delay: number, flip = false) => {
      const im = this.add.image(...at(x, y), key).setFlipX(flip);
      im.setScale(w / im.width);
      c.add(im);
      this.tweens.add({ targets: im, y: im.y - 14, duration: 420, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return im;
    };
    const nest = this.add.image(...at(672, 228), 'nest');
    nest.setScale(190 / nest.width);
    c.add(nest);
    cel('sparrow_flying', 440, 215, 210, 0);
    cel('chick_single_flying', 592, 128, 86, 120);
    cel('chick_single_flying', 672, 98, 86, 240);
    cel('chick_single_flying', 752, 140, 86, 360);
    cel('hummingbird_flying', 878, 104, 150, 180, true);
    cel('owl_normal', 864, 236, 132, 300);
    cel('goose_normal', 1012, 250, 170, 420, true);
    c.add(this.add.image(...at(box[0], box[1]), 'panel_complete').setOrigin(0, 0));
    // stars: grey first, then gold one by one
    const pos = [[518, 330, 132], [672, 314, 156], [826, 330, 132]] as const;
    pos.forEach(([x, y, s], i) => {
      const e = this.add.image(...at(x, y), 'star_empty');
      e.setScale(s / e.width);
      c.add(e);
      if (i < r.stars) {
        const gs = this.add.image(...at(x, y), 'star_gold');
        const sc = s / gs.width;
        gs.setScale(sc * 2.4).setAlpha(0).setAngle(-40);
        c.add(gs);
        this.tweens.add({ targets: gs, scale: sc, alpha: 1, angle: 0, duration: 380, delay: 650 + i * 450, ease: 'Back.easeOut', onStart: () => sfx('star') });
      }
    });
    const scoreT = text(this, ...at(600, 497), '0', 44, { origin: [0.5, 0.5] });
    c.add(scoreT);
    this.tweens.addCounter({ from: 0, to: r.score, duration: 1200, delay: 400, onUpdate: (tw) => scoreT.setText(Math.round(tw.getValue() ?? 0).toLocaleString('en-US')) });
    const best = save.best[g.level.id] ?? 0;
    c.add(text(this, ...at(600, 538), best > r.score ? `שיא: ${best.toLocaleString('en-US')}` : 'שיא חדש!', 20, { stroke: 4, color: '#ffe9a8' }));
    c.add(text(this, ...at(808, 497), `${r.eggs}/${g.sim.eggsTotal}`, 40));
    const last = g.level.id >= 30;
    c.add(button(this, ...at(515, 640), 'btn_menu', 118, () => goTo(g, 'Map')));
    c.add(button(this, ...at(672, 640), 'btn_restart', 118, () => g.restart()));
    c.add(button(this, ...at(830, 640), 'btn_next', 140, () => (last ? goTo(g, 'Map') : goTo(g, 'Game', { id: g.level.id + 1 }))));
    c.add(text(this, ...at(672, 40), last ? 'סיימתם את כל השלבים!' : `שלב ${g.level.id} הושלם!`, 46));
    popIn(this, c);
  }

  // ---------- level failed (mockup 07) ----------
  showLost() {
    const g = this.game2;
    sfx('lose');
    duckMusic(true);
    this.pauseBtn.disableInteractive();
    this.hideHud();
    const root = this.add.container(0, 0).setDepth(900);
    this.panel = root;
    root.add(this.add.rectangle(W / 2, H / 2, W, H, 0x0a0603, 0.5).setInteractive());
    const c = this.add.container(W / 2, H / 2);
    root.add(c);
    const at = (x: number, y: number) => [x - W / 2, y - H / 2] as const;
    // cheering cats at the sides, sad birds in front (as in the mockup)
    for (const [x, k] of [[96, 'cat_small_normal'], [214, 'cat_medium_normal'], [1130, 'cat_medium_normal'], [1248, 'cat_small_normal']] as const) {
      const im = this.add.image(...at(x, 500), k).setOrigin(0.5, 1).setFlipX(x > 672);
      im.setScale(110 / im.width);
      c.add(im);
      this.tweens.add({ targets: im, y: im.y - 22, duration: 300, yoyo: true, repeat: -1, delay: x % 300, ease: 'Quad.easeOut' });
    }
    const box = boxes.panel_failed;
    c.add(this.add.image(...at(box[0], box[1]), 'panel_failed').setOrigin(0, 0));
    for (const [k, x, y, w] of [['sparrow_hurt', 135, 700, 170], ['chicks_hurt', 315, 712, 170], ['hummingbird_hurt', 958, 712, 140], ['owl_hurt', 1068, 700, 150], ['goose_hurt', 1222, 712, 175]] as const) {
      const im = this.add.image(...at(x, y), k).setOrigin(0.5, 1);
      im.setScale(w / im.width);
      c.add(im);
    }
    c.add(button(this, ...at(595, 640), 'btn_menu', 118, () => goTo(g, 'Map')));
    c.add(button(this, ...at(750, 640), 'btn_restart', 118, () => g.restart()));
    c.add(text(this, ...at(672, 25), 'החתולים ניצחו הפעם…', 40));
    popIn(this, c);
  }
}
