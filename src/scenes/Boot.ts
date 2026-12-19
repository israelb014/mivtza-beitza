import Phaser from 'phaser';
import manifest from '../data/manifest.json';
import { text, W, H } from '../game/ui';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    const t = text(this, W / 2, H / 2 - 40, 'מבצע ביצה', 72);
    const barBg = this.add.graphics();
    barBg.fillStyle(0x3a1d0b, 1).fillRoundedRect(W / 2 - 260, H / 2 + 30, 520, 30, 15);
    barBg.lineStyle(3, 0xe0a85a, 1).strokeRoundedRect(W / 2 - 260, H / 2 + 30, 520, 30, 15);
    const bar = this.add.graphics();
    this.load.on('progress', (p: number) => {
      bar.clear().fillStyle(0xffc531, 1).fillRoundedRect(W / 2 - 254, H / 2 + 36, Math.max(18, 508 * p), 18, 9);
    });
    t.setAlpha(0.95);
    for (const f of manifest.sprites) this.load.image(f.replace(/\.png$/, ''), `assets/sprites/${f}`);
    for (const f of manifest.ui) this.load.image(f.replace(/\.png$/, ''), `assets/ui/${f}`);
    for (const f of manifest.bg) this.load.image(f.replace(/\.(png|jpg)$/, ''), `assets/bg/${f}`);
  }

  create() {
    const q = new URLSearchParams(location.search);
    const lv = q.get('level');
    if (lv) this.scene.start('Game', { id: Number(lv) });
    else if (q.get('scene') === 'map') this.scene.start('Map');
    else this.scene.start('Title');
  }
}
