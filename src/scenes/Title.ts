// Title screen (mockup 01).
import Phaser from 'phaser';
import { button, fadeIn, goTo, text, W, H } from '../game/ui';
import { save } from '../game/save';
import { startMusic, toggleMute, unlockAudio } from '../game/audio';
import { woodPanel } from '../game/panels';
import { VERSION } from '../game/update';

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }

  create() {
    fadeIn(this);
    this.add.image(0, 0, 'bg_meadow').setOrigin(0, 0);

    // the cats' fort on the right, built from the block art
    const fort = this.add.container(0, 0);
    const blk = (key: string, x: number, y: number, w: number, h: number, angle = 0) => {
      const im = this.add.image(x, y, key).setDisplaySize(w, h).setAngle(angle);
      fort.add(im);
      return im;
    };
    const baseY = 520;
    for (let i = 0; i < 6; i++) blk('stone_square_intact', 968 + i * 58, baseY - 29, 60, 60);
    for (const x of [968, 1258]) { blk('stone_square_intact', x, baseY - 89, 60, 60); blk('stone_square_intact', x, baseY - 149, 60, 60); }
    blk('wood_plank_intact', 1026, baseY - 108, 110, 24, 90);
    blk('wood_plank_intact', 1200, baseY - 108, 110, 24, 90);
    blk('wood_plank_intact', 1113, baseY - 174, 300, 26);
    blk('stone_square_intact', 968, baseY - 209, 60, 60);
    blk('stone_square_intact', 1258, baseY - 209, 60, 60);
    blk('wood_plank_intact', 1113, baseY - 250, 150, 24, 90);
    blk('wood_square_intact', 1113, baseY - 340, 52, 52);
    const boss = this.add.image(1113, baseY - 187, 'cat_boss_normal').setOrigin(0.5, 1);
    boss.setScale(150 / boss.width);
    fort.add(boss);
    const nest = this.add.image(1113, baseY - 362, 'nest');
    nest.setScale(92 / nest.width);
    fort.add(nest);
    for (const [x, y, k] of [[968, baseY - 238, 'cat_small_normal'], [1258, baseY - 238, 'cat_helmet_normal'], [1113, baseY - 60, 'cat_medium_normal']] as const) {
      const c = this.add.image(x, y, k).setOrigin(0.5, 1);
      c.setScale(66 / c.width).setFlipX(x > 1113);
      fort.add(c);
      this.tweens.add({ targets: c, scaleY: c.scaleY * 1.05, duration: 700 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    boss.setDepth(1);
    this.tweens.add({ targets: boss, angle: { from: -2, to: 2 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // slingshot with a relaxed band and the pouch hanging on the left
    const sx = 215, sBottom = 580;
    const sling = this.add.image(sx, sBottom, 'slingshot').setOrigin(0.5, 1);
    sling.setScale(350 / sling.height);
    const lp = { x: sx - sling.displayWidth * 0.33, y: sBottom - sling.displayHeight * 0.86 };
    const rp = { x: sx + sling.displayWidth * 0.33, y: sBottom - sling.displayHeight * 0.86 };
    const pouch = { x: 140, y: 430 };
    const band = (a: { x: number; y: number }, b: { x: number; y: number }, depth: number) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      this.add.image(a.x, a.y, 'band_strip').setOrigin(0, 0.5).setDisplaySize(d, 14).setRotation(Math.atan2(b.y - a.y, b.x - a.x)).setDepth(depth);
    };
    band(rp, pouch, -1);
    sling.setDepth(0);
    band(lp, pouch, 1);
    const p = this.add.image(pouch.x, pouch.y, 'pouch').setDepth(2).setAngle(-70);
    p.setScale(70 / p.width);

    // the five birds (positions from the mockup)
    const bird = (key: string, x: number, bottom: number, w: number, delay: number) => {
      const b = this.add.image(x, bottom, key).setOrigin(0.5, 1).setDepth(3);
      b.setScale(w / b.width);
      this.tweens.add({ targets: b, scaleY: b.scaleY * 1.05, scaleX: b.scaleX * 0.97, duration: 520, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', repeatDelay: 1400 + delay });
      return b;
    };
    bird('sparrow_normal', 150, 685, 175, 0);
    bird('chicks_normal', 322, 705, 160, 300);
    bird('hummingbird_normal', 505, 668, 215, 700);
    bird('owl_normal', 958, 698, 160, 200);
    bird('goose_normal', 1158, 708, 195, 900);

    // title + play
    const title = text(this, W / 2, 100, 'מבצע ביצה', 104, { weight: 900 });
    title.setDepth(5);
    this.tweens.add({ targets: title, scale: 1.03, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const play = button(this, 672, 322, 'btn_play', 226, () => goTo(this, 'Map'), { depth: 6 });
    this.tweens.add({ targets: play, scale: play.scale * 1.07, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    for (const [x, y, s] of [[548, 242, 30], [578, 212, 22], [772, 215, 34], [800, 262, 22], [548, 402, 26], [787, 408, 30]] as const) {
      const st = this.add.image(x, y, 'star_gold').setDepth(5);
      st.setScale(s / st.width);
      this.tweens.add({ targets: st, alpha: 0.25, scale: st.scale * 0.6, angle: 40, duration: 700 + Math.random() * 500, yoyo: true, repeat: -1, delay: Math.random() * 600 });
    }

    // corners
    button(this, 71, 72, 'btn_settings', 92, () => {
      const panel = woodPanel(this, 'settings', { resume: () => panel.destroy(), map: () => goTo(this, 'Map') });
    }, { depth: 6 });
    const snd = button(this, 180, 72, save.muted ? 'btn_sound_off' : 'btn_sound_on', 92, () => {
      snd.setTexture(toggleMute() ? 'btn_sound_off' : 'btn_sound_on');
    }, { depth: 6 });
    text(this, W - 12, H - 10, `v${VERSION}`, 18, { origin: [1, 1], stroke: 4 }).setDepth(6).setAlpha(0.85);

    this.input.once('pointerdown', () => { unlockAudio(); startMusic(); });
    this.input.keyboard?.on('keydown-ENTER', () => goTo(this, 'Map'));
    this.input.keyboard?.on('keydown-SPACE', () => goTo(this, 'Map'));
  }
}
