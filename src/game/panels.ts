// The wooden pause / settings panel (art cut from mockup 08). Real buttons sit exactly on the painted ones.
import Phaser from 'phaser';
import boxes from '../data/mockup-boxes.json';
import { button, text, popIn, W, H } from './ui';
import { save, resetProgress } from './save';
import { toggleMute, toggleMusic } from './audio';
import { toggleFullscreen } from './platform';

export interface PanelActions { resume: () => void; restart?: () => void; map?: () => void }

/** Builds the panel inside a container at depth 1000. mode 'pause' (in a level) or 'settings' (title / map). */
export function woodPanel(scene: Phaser.Scene, mode: 'pause' | 'settings', act: PanelActions) {
  const root = scene.add.container(0, 0).setDepth(1000);
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x0a0603, 0.6).setInteractive();
  root.add(dim);
  const box = boxes.panel_pause; // [x, y, w, h] in mockup pixels
  const panel = scene.add.container(W / 2, H / 2);
  root.add(panel);
  const ox = box[0] - W / 2, oy = box[1] - H / 2; // panel coords relative to the screen centre
  // friends peeking around the panel, as in the mockup
  const peek = (key: string, x: number, y: number, w: number, flip = false) => {
    const s = scene.add.image(x - W / 2, y - H / 2, key);
    s.setScale(w / s.width).setFlipX(flip);
    panel.add(s);
    scene.tweens.add({ targets: s, y: s.y - 6, duration: 900 + Math.random() * 400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return s;
  };
  if (mode === 'pause') {
    peek('sparrow_normal', 370, 262, 120);
    peek('chicks_normal', 392, 575, 96);
    peek('goose_normal', 985, 515, 120, true);
  }
  const img = scene.add.image(ox, oy, 'panel_pause').setOrigin(0, 0);
  panel.add(img);
  const at = (x: number, y: number) => [x - W / 2, y - H / 2] as const;
  const add = (o: Phaser.GameObjects.GameObject) => { panel.add(o); return o; };

  if (mode === 'settings') {
    // cover the painted pause sign on the medallion with the gear
    add(scene.add.image(...at(672, 128), 'btn_gear').setScale(112 / 107));
    add(text(scene, ...at(672, 212), 'הגדרות', 34));
  }
  add(button(scene, ...at(672, 300), 'btn_play', 146, act.resume));
  if (mode === 'pause') {
    add(button(scene, ...at(595, 447), 'btn_restart', 122, () => act.restart?.()));
    add(button(scene, ...at(750, 447), 'btn_map', 122, () => act.map?.()));
  } else {
    let armed = false;
    const label = text(scene, ...at(595, 516), 'איפוס', 22) as Phaser.GameObjects.Text;
    const rb = button(scene, ...at(595, 447), 'btn_restart', 122, () => {
      if (!armed) { armed = true; label.setText('בטוח? הקישו שוב'); return; }
      resetProgress(); label.setText('ההתקדמות אופסה'); armed = false;
    });
    add(rb); add(label);
    add(button(scene, ...at(750, 447), 'btn_map', 122, () => (act.map ? act.map() : act.resume())));
  }
  const snd = button(scene, ...at(540, 582), save.muted ? 'btn_sound_off' : 'btn_sound_on', 106, () => {
    const m = toggleMute();
    snd.setTexture(m ? 'btn_sound_off' : 'btn_sound_on');
  });
  add(snd);
  const mus = button(scene, ...at(672, 582), 'btn_music', 106, () => {
    const on = toggleMusic();
    mus.setAlpha(on ? 1 : 0.45);
  });
  mus.setAlpha(save.music ? 1 : 0.45);
  add(mus);
  add(button(scene, ...at(803, 582), 'btn_gear', 106, () => toggleFullscreen()));
  popIn(scene, panel);
  dim.setAlpha(0);
  scene.tweens.add({ targets: dim, alpha: 1, duration: 220 });
  return root;
}
