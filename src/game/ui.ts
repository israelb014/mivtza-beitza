// Shared UI bits: outlined Hebrew text, pressable buttons, scene transitions.
import Phaser from 'phaser';
import { sfx, unlockAudio } from './audio';

export const W = 1344, H = 756;
export const FONT = 'Rubik, Arial, sans-serif';
export const BROWN = '#3d200c';

export function text(scene: Phaser.Scene, x: number, y: number, str: string, size: number, o: { color?: string; stroke?: number; origin?: [number, number]; weight?: number; align?: string; wrap?: number } = {}) {
  const t = scene.add.text(x, y, str, {
    fontFamily: FONT,
    fontSize: `${size}px`,
    fontStyle: String(o.weight ?? 800),
    color: o.color ?? '#ffffff',
    stroke: BROWN,
    strokeThickness: o.stroke ?? Math.max(4, Math.round(size * 0.2)),
    align: o.align ?? 'center',
    rtl: /[֐-׿]/.test(str),
    shadow: { offsetX: 0, offsetY: Math.max(2, size * 0.06), color: 'rgba(40,18,4,0.55)', blur: 0, fill: false, stroke: true },
    ...(o.wrap ? { wordWrap: { width: o.wrap, useAdvancedWrap: true } } : {}),
  });
  t.setOrigin(...(o.origin ?? [0.5, 0.5]));
  t.setPadding(6, 6, 6, 8);
  return t;
}

/** An image button with a press-scale animation. `size` = displayed width in px. */
export function button(scene: Phaser.Scene, x: number, y: number, key: string, size: number, onClick: () => void, o: { depth?: number } = {}) {
  const img = scene.add.image(x, y, key);
  const s = size / img.width;
  img.setScale(s).setInteractive({ useHandCursor: true });
  if (o.depth !== undefined) img.setDepth(o.depth);
  img.setData('base', s);
  let down = false;
  img.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
    ev?.stopPropagation?.();
    unlockAudio();
    down = true;
    scene.tweens.killTweensOf(img);
    scene.tweens.add({ targets: img, scale: s * 0.86, duration: 70, ease: 'Quad.easeOut' });
  });
  const release = (fire: boolean) => {
    if (!down) return;
    down = false;
    scene.tweens.add({ targets: img, scale: s, duration: 160, ease: 'Back.easeOut' });
    if (fire) { sfx('click'); onClick(); }
  };
  img.on('pointerup', (_p: Phaser.Input.Pointer, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => { ev?.stopPropagation?.(); release(true); });
  img.on('pointerout', () => release(false));
  img.on('pointerover', () => { if (!down) scene.tweens.add({ targets: img, scale: s * 1.06, duration: 120 }); });
  img.on('pointerout', () => { if (!down) scene.tweens.add({ targets: img, scale: s, duration: 120 }); });
  return img;
}

/** Fade out, then start another scene (which fades in on its own via fadeIn()). */
export function goTo(scene: Phaser.Scene, key: string, data?: object, ms = 280) {
  if (scene.data.get('leaving')) return;
  scene.data.set('leaving', true);
  scene.input.enabled = false;
  const cam = scene.cameras.main;
  for (const other of scene.scene.manager.getScenes(true)) if (other !== scene) other.cameras.main.fadeOut(ms, 20, 12, 6);
  cam.fadeOut(ms, 20, 12, 6);
  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    for (const k of ['Hud']) if (scene.scene.isActive(k)) scene.scene.stop(k);
    scene.scene.start(key, data);
  });
}

export function fadeIn(scene: Phaser.Scene, ms = 320) {
  scene.data.set('leaving', false);
  scene.cameras.main.fadeIn(ms, 20, 12, 6);
}

/** Slide + pop a container in (panels). */
export function popIn(scene: Phaser.Scene, obj: Phaser.GameObjects.Container | Phaser.GameObjects.Image, delay = 0) {
  obj.setScale(0.6).setAlpha(0);
  obj.y += 60;
  scene.tweens.add({ targets: obj, scale: 1, alpha: 1, y: obj.y - 60, duration: 420, delay, ease: 'Back.easeOut' });
}

/** draw a wooden HUD plate in the mockup style: dark outline, warm wood body, top highlight, a few grain lines */
export function woodPlate(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r = 18) {
  g.fillStyle(0x4a2410, 1).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, r + 4);
  g.fillStyle(0xa8622c, 1).fillRoundedRect(x, y, w, h, r);
  g.fillStyle(0xc47c3e, 1).fillRoundedRect(x + 4, y + 4, w - 8, h * 0.5, { tl: r - 4, tr: r - 4, bl: 6, br: 6 });
  g.lineStyle(2, 0x7e4219, 0.55);
  for (let i = 1; i < 4; i++) {
    const yy = y + (h * i) / 4;
    g.beginPath(); g.moveTo(x + 14, yy); g.lineTo(x + w * 0.45, yy + 2); g.lineTo(x + w - 16, yy - 1); g.strokePath();
  }
  g.lineStyle(3, 0x2e1408, 1).strokeRoundedRect(x - 4, y - 4, w + 8, h + 8, r + 4);
}

/** a dark inset slot (for numbers / bars) */
export function slot(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number) {
  g.fillStyle(0x3a1d0b, 1).fillRoundedRect(x, y, w, h, h / 2);
  g.fillStyle(0x24110a, 0.6).fillRoundedRect(x + 2, y + 2, w - 4, h * 0.45, h / 2 - 2);
  g.lineStyle(2, 0xe0a85a, 0.7).strokeRoundedRect(x, y, w, h, h / 2);
}
