// World map (mockup 02): three worlds, 30 level nodes on a winding dashed path, drag / swipe to scroll.
import Phaser from 'phaser';
import { button, fadeIn, goTo, text, W, H } from '../game/ui';
import { save } from '../game/save';
import { toggleMute, startMusic, unlockAudio, sfx } from '../game/audio';

export const MAP_W = 2700;
export function nodePos(i: number) {
  // i = 0..29; a snake that stays clear of the top bar
  const x = 120 + i * 85.6;
  const y = 470 + 165 * Math.sin(i * 0.64 + 0.5) + (i % 10 === 9 ? -10 : 0);
  return { x, y };
}

export class MapScene extends Phaser.Scene {
  private dragX: number | null = null;
  private moved = 0;
  private vel = 0;
  constructor() { super('Map'); }

  create() {
    fadeIn(this);
    const cam = this.cameras.main;
    cam.setBounds(0, 0, MAP_W, H);
    this.add.image(0, 0, 'map_bg').setOrigin(0, 0);

    // dashed path through the nodes
    const pts = Array.from({ length: 30 }, (_, i) => new Phaser.Math.Vector2(nodePos(i).x, nodePos(i).y));
    const spline = new Phaser.Curves.Spline(pts);
    const g = this.add.graphics();
    const len = spline.getLength();
    const dash = 16, gap = 12;
    for (let d = 0; d < len; d += dash + gap) {
      const a = spline.getPointAt(d / len), b = spline.getPointAt(Math.min(1, (d + dash) / len));
      g.lineStyle(9, 0xfff3da, 0.35).lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(5, 0x4a2a14, 0.85).lineBetween(a.x, a.y, b.x, b.y);
    }

    // world titles
    const names = ['עולם 1 · האחו', 'עולם 2 · המדבר', 'עולם 3 · השלג'];
    names.forEach((n, i) => text(this, 450 + i * 900, 150, n, 40));

    const current = Math.min(30, save.unlocked);
    for (let i = 0; i < 30; i++) {
      const id = i + 1;
      const { x, y } = nodePos(i);
      const locked = id > save.unlocked;
      const isCur = id === current && !(save.stars[id] > 0);
      const node = this.add.image(x, y, isCur ? 'node_gold' : 'node_wood');
      node.setScale(92 / node.width);
      if (isCur) {
        const glow = this.add.image(x, y, 'node_gold').setScale(node.scale * 1.25).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: glow, scale: node.scale * 1.45, alpha: 0, duration: 1100, repeat: -1 });
        this.tweens.add({ targets: node, scale: node.scale * 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      if (locked) {
        const lk = this.add.image(x, y - 6, 'btn_lock');
        lk.setScale(44 / lk.width);
      } else {
        text(this, x, y - 7, String(id), 30, { stroke: 6 });
        const st = save.stars[id] ?? 0;
        for (let s = 0; s < 3; s++) {
          const im = this.add.image(x - 26 + s * 26, y + 40 + (s === 1 ? 4 : 0), s < st ? 'star_gold' : 'star_empty');
          im.setScale(26 / im.width);
        }
      }
      if (id % 10 === 0) {
        const boss = this.add.image(x + 34, y - 30, 'cat_boss_normal');
        boss.setScale(58 / boss.width);
        if (locked) boss.setAlpha(0.75);
      }
      const hit = this.add.zone(x, y, 100, 100).setInteractive({ useHandCursor: !locked });
      hit.on('pointerup', () => {
        if (this.moved > 12) return;
        if (locked) { sfx('click', 0.5); this.tweens.add({ targets: node, x: x + 6, duration: 50, yoyo: true, repeat: 2 }); return; }
        sfx('click');
        this.tweens.add({ targets: node, scale: node.scale * 0.85, duration: 80, yoyo: true });
        goTo(this, 'Game', { id });
      });
    }

    // fixed UI
    const ui = (o: Phaser.GameObjects.Image) => o.setScrollFactor(0).setDepth(10);
    const tabs = ui(this.add.image(672, 52, 'map_tabs'));
    tabs.setInteractive();
    tabs.on('pointerup', (p: Phaser.Input.Pointer) => {
      const k = p.x < 602 ? 0 : p.x < 742 ? 1 : 2;
      sfx('click');
      this.tweens.add({ targets: cam, scrollX: Phaser.Math.Clamp(k * 900 + 450 - W / 2, 0, MAP_W - W), duration: 500, ease: 'Cubic.easeInOut' });
    });
    ui(button(this, 52, 52, 'btn_home', 66, () => goTo(this, 'Title')));
    const snd = ui(button(this, W - 52, 52, save.muted ? 'btn_sound_off' : 'btn_sound_on', 66, () => {
      snd.setTexture(toggleMute() ? 'btn_sound_off' : 'btn_sound_on');
    }));

    cam.scrollX = Phaser.Math.Clamp(nodePos(current - 1).x - W / 2, 0, MAP_W - W);

    // drag / swipe / wheel scrolling
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { unlockAudio(); startMusic(); this.dragX = p.x; this.moved = 0; this.vel = 0; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.dragX === null || !p.isDown) return;
      const dx = p.x - this.dragX;
      this.dragX = p.x;
      this.moved += Math.abs(dx);
      cam.scrollX = Phaser.Math.Clamp(cam.scrollX - dx, 0, MAP_W - W);
      this.vel = -dx;
    });
    this.input.on('pointerup', () => { this.dragX = null; });
    this.input.on('wheel', (_p: unknown, _o: unknown, dx: number, dy: number) => {
      cam.scrollX = Phaser.Math.Clamp(cam.scrollX + (Math.abs(dx) > Math.abs(dy) ? dx : dy), 0, MAP_W - W);
    });
    this.input.keyboard?.on('keydown-ESC', () => goTo(this, 'Title'));
    const back = () => goTo(this, 'Title');
    window.addEventListener('game-back', back);
    this.events.once('shutdown', () => window.removeEventListener('game-back', back));
  }

  update() {
    if (this.dragX === null && Math.abs(this.vel) > 0.3) {
      const cam = this.cameras.main;
      cam.scrollX = Phaser.Math.Clamp(cam.scrollX + this.vel, 0, MAP_W - W);
      this.vel *= 0.92;
    }
  }
}
