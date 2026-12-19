// Platform glue: Android (Capacitor), desktop (Electron preload exposes window.desktop) or plain web.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

interface DesktopApi { platform: string; toggleFullscreen: () => void; openExternal: (u: string) => void; quit: () => void }
export const desktop = (window as unknown as { desktop?: DesktopApi }).desktop;
export const isAndroid = Capacitor.getPlatform() === 'android';
export const isDesktop = !!desktop;

export function platformName(): 'android' | 'windows' | 'linux' | 'web' {
  if (isAndroid) return 'android';
  if (desktop) return desktop.platform === 'win32' ? 'windows' : 'linux';
  return 'web';
}

export function openUrl(url: string) {
  if (desktop) desktop.openExternal(url);
  else window.open(url, '_blank');
}

export function toggleFullscreen() {
  if (desktop) { desktop.toggleFullscreen(); return; }
  if (isAndroid) return; // always immersive
  const d = document as Document & { webkitFullscreenElement?: Element };
  if (d.fullscreenElement || d.webkitFullscreenElement) d.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}

/** Android back button: ask the active scene to go back (pause / previous screen). */
export function setupPlatform() {
  if (isAndroid) {
    App.addListener('backButton', () => {
      window.dispatchEvent(new CustomEvent('game-back'));
    }).catch(() => {});
  }
}
