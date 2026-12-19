import '@fontsource/rubik/500.css';
import '@fontsource/rubik/700.css';
import '@fontsource/rubik/800.css';
import '@fontsource/rubik/900.css';
import './style.css';
import Phaser from 'phaser';
import { loadSave } from './game/save';
import { BootScene } from './scenes/Boot';
import { TitleScene } from './scenes/Title';
import { MapScene } from './scenes/Map';
import { GameScene } from './scenes/Game';
import { HudScene } from './scenes/Hud';
import { checkForUpdate } from './game/update';
import { setupPlatform } from './game/platform';

async function start() {
  await loadSave();
  await Promise.all(['500', '700', '800', '900'].map((w) => document.fonts.load(`${w} 40px Rubik`, 'אבג 123'))).catch(() => {});
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: 1344,
    height: 756,
    backgroundColor: '#140c06',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 3 },
    render: { antialias: true, roundPixels: false, powerPreference: 'high-performance' },
    fps: { target: 60 },
    scene: [BootScene, TitleScene, MapScene, GameScene, HudScene],
  });
  (window as unknown as { game: Phaser.Game }).game = game;
  setupPlatform();
  checkForUpdate();
}
start();

// Web: service worker keeps the game playable offline and always moves to the newest version
declare const __PWA__: boolean;
if (__PWA__ && 'serviceWorker' in navigator && location.protocol === 'https:' && !(window as unknown as { desktop?: unknown }).desktop) {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(() => {});
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller; // first install: no reload
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !hadController) return;
    const g = (window as unknown as { game?: Phaser.Game }).game;
    const playing = g?.scene.isActive('Game');
    const go = () => { if (!reloaded) { reloaded = true; location.reload(); } };
    if (!playing) go();
    else g!.events.on('step', () => { if (!g!.scene.isActive('Game')) go(); });
  });
}
