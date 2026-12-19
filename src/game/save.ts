// Progress: localStorage on web/desktop, Capacitor Preferences on Android (mirrored to localStorage too).
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export interface SaveData { unlocked: number; stars: Record<number, number>; best: Record<number, number>; muted: boolean; music: boolean; seen: string[] }
const KEY = 'mivtza-beitza-save-v1';
const fresh = (): SaveData => ({ unlocked: 1, stars: {}, best: {}, muted: false, music: true, seen: [] });

export const save: SaveData = fresh();

function merge(raw: string | null | undefined) {
  if (!raw) return;
  try {
    const d = JSON.parse(raw) as Partial<SaveData>;
    Object.assign(save, fresh(), d);
  } catch { /* corrupt save: keep defaults */ }
}

export async function loadSave() {
  try { merge(localStorage.getItem(KEY)); } catch { /* storage blocked */ }
  if (Capacitor.isNativePlatform()) {
    try { const r = await Preferences.get({ key: KEY }); if (r.value) merge(r.value); } catch { /* ignore */ }
  }
  // debug: ?unlock=30 opens levels for testing
  const u = new URLSearchParams(location.search).get('unlock');
  if (u) save.unlocked = Math.max(save.unlocked, Number(u));
}

export function persist() {
  const s = JSON.stringify(save);
  try { localStorage.setItem(KEY, s); } catch { /* ignore */ }
  if (Capacitor.isNativePlatform()) Preferences.set({ key: KEY, value: s }).catch(() => {});
}

export function recordResult(id: number, stars: number, score: number) {
  save.stars[id] = Math.max(save.stars[id] ?? 0, stars);
  save.best[id] = Math.max(save.best[id] ?? 0, score);
  if (stars > 0) save.unlocked = Math.max(save.unlocked, Math.min(30, id + 1));
  persist();
}

export function resetProgress() {
  const { muted, music } = save;
  Object.assign(save, fresh(), { muted, music });
  persist();
}
