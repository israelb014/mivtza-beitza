// Sound effects made with ZzFX, plus a light looping tune rendered in code (ZzFX notes mixed into one buffer).
import { ZZFX } from 'zzfx';
import { save, persist } from './save';

type P = (number | undefined)[];
// ZzFX parameter lists: volume, randomness, frequency, attack, sustain, release, shape, shapeCurve, slide, deltaSlide,
// pitchJump, pitchJumpTime, repeatTime, noise, modulation, bitCrush, delay, sustainVolume, decay, tremolo, filter
const SFX: Record<string, P> = {
  stretch: [0.35, 0.05, 160, 0.02, 0.06, 0.08, 2, 1.4, 18, , , , , 0.1],
  launch: [0.9, 0.05, 340, 0.01, 0.05, 0.22, 0, 1.6, 26, -0.4, , , , 0.3, , , , 0.7],
  wood: [0.8, 0.2, 110, 0, 0.02, 0.12, 4, 2.4, -2, , , , , 0.9, , 0.06, , 0.6],
  stone: [0.9, 0.2, 70, 0, 0.03, 0.2, 4, 3, -3, , , , , 1.4, , 0.1, , 0.5],
  glass: [0.6, 0.2, 1300, 0, 0.02, 0.25, 1, 1.5, , , 420, 0.03, 0.04, 0.6, , , , 0.6],
  ice: [0.55, 0.2, 900, 0, 0.03, 0.22, 3, 1.2, -8, , 250, 0.04, , 0.5, , , , 0.6],
  catHurt: [0.7, 0.1, 620, 0.02, 0.05, 0.16, 2, 1.8, -30, 6, , , , , 8],
  catDefeated: [0.8, 0.05, 520, 0.02, 0.12, 0.35, 2, 1.6, -9, , , , , , 12, , , 0.8],
  explosion: [1.4, 0.1, 60, 0.01, 0.25, 0.6, 4, 0.6, , , , , , 1.8, , 0.2, , 0.4, 0.1],
  egg: [0.7, 0, 880, 0.01, 0.06, 0.18, 0, 1.6, , , 440, 0.06],
  star: [0.8, 0, 1046, 0.01, 0.1, 0.4, 0, 1.8, , , 523, 0.08, , , , , , 0.7],
  click: [0.6, 0.02, 520, 0, 0.02, 0.06, 1, 2, , , , , , , , , , 0.4],
  win: [0.9, 0, 523, 0.02, 0.35, 0.5, 0, 1.6, , , 262, 0.12, 0.12, , , , , 0.8],
  lose: [0.8, 0, 300, 0.03, 0.3, 0.6, 2, 1.4, -2, , -60, 0.2, , , 6, , , 0.6],
  boost: [0.7, 0.05, 400, 0.01, 0.12, 0.2, 0, 1.4, 40, , , , , 0.2],
  split: [0.6, 0.05, 900, 0.01, 0.03, 0.1, 0, 1.5, , , 300, 0.03, 0.04],
  bonus: [0.6, 0, 660, 0.01, 0.06, 0.15, 0, 1.5, , , 330, 0.05],
  feathers: [0.4, 0.3, 300, 0.01, 0.05, 0.15, 3, 1, , , , , , 1.2, , , , 0.3],
};

const ctx: AudioContext = ZZFX.audioContext;
const master = ctx.createGain();
master.connect(ctx.destination);
const musicGain = ctx.createGain();
musicGain.gain.value = 0.32;
musicGain.connect(master);
const cache = new Map<string, AudioBuffer>();
const lastPlayed = new Map<string, number>();

function buffer(samples: number[][]): AudioBuffer {
  const b = ctx.createBuffer(samples.length, samples[0].length, ZZFX.sampleRate);
  samples.forEach((c, i) => b.getChannelData(i).set(c));
  return b;
}

export function applyMute() {
  master.gain.value = save.muted ? 0 : 0.55;
}
applyMute();

export function unlockAudio() {
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (save.music && !musicNode) startMusic();
}

export function sfx(name: keyof typeof SFX | string, vol = 1) {
  if (save.muted) return;
  const p = SFX[name];
  if (!p) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? 0) < 45) return; // no machine-gun repeats
  lastPlayed.set(name, now);
  let b = cache.get(name);
  if (!b) { b = buffer([ZZFX.buildSamples(...(p as number[]))]); cache.set(name, b); }
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = 0.94 + Math.random() * 0.12;
  const g = ctx.createGain();
  g.gain.value = Math.min(1.2, vol);
  src.connect(g).connect(master);
  src.start();
}

// ---------- music: 16 bars, C major, bouncy, rendered once into a loop ----------
let musicNode: AudioBufferSourceNode | null = null;
function renderTune(): AudioBuffer {
  const bpm = 112, beat = 60 / bpm, sr = ZZFX.sampleRate;
  const bars = 16, len = Math.floor(bars * 4 * beat * sr);
  const out = new Float32Array(len);
  const N = (n: string) => { // note name -> Hz
    const m: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const semis = m[n[0]] + (n[1] === '#' ? 1 : 0) + (Number(n[n.length - 1]) - 4) * 12 - 9;
    return 440 * Math.pow(2, semis / 12);
  };
  const put = (time: number, freq: number, dur: number, vol: number, shape: number) => {
    const s = ZZFX.buildSamples(vol, 0, freq, 0.01, dur * 0.5, dur * 0.6, shape, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.6);
    const start = Math.floor(time * sr);
    for (let i = 0; i < s.length && start + i < len; i++) out[start + i] += s[i];
  };
  const chords = [['C3', 'E4', 'G4'], ['A2', 'C4', 'E4'], ['F2', 'A3', 'C4'], ['G2', 'B3', 'D4']];
  const melody = [
    'E5 G5 C6 G5 E5 D5 C5 D5', 'E5 E5 D5 C5 A4 C5 E5 -', 'F5 A5 F5 C5 A4 C5 F5 E5', 'D5 B4 G4 B4 D5 F5 E5 D5',
    'C5 E5 G5 E5 C6 B5 A5 G5', 'A5 G5 E5 C5 E5 - D5 -', 'F5 E5 D5 C5 A4 B4 C5 D5', 'G5 F5 E5 D5 B4 D5 C5 -',
  ];
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * 4 * beat;
    const ch = chords[bar % 4];
    // bass on 1 and 3, soft chord stabs on the off-beats
    put(t0, N(ch[0]), beat * 0.9, 0.55, 0);
    put(t0 + 2 * beat, N(ch[0]) * 1.5, beat * 0.9, 0.45, 0);
    for (const off of [1, 3]) for (const n of ch.slice(1)) put(t0 + off * beat, N(n), beat * 0.35, 0.16, 0);
    const mel = melody[bar % 8].split(' ');
    mel.forEach((n, i) => { if (n !== '-') put(t0 + i * beat * 0.5, N(n), beat * 0.42, bar >= 8 ? 0.26 : 0.22, 1); });
  }
  // soft limiter
  for (let i = 0; i < len; i++) out[i] = Math.tanh(out[i] * 0.9) * 0.8;
  return buffer([Array.from(out)]);
}
let tune: AudioBuffer | null = null;
export function startMusic() {
  if (musicNode || !save.music) return;
  if (!tune) tune = renderTune();
  musicNode = ctx.createBufferSource();
  musicNode.buffer = tune;
  musicNode.loop = true;
  musicNode.connect(musicGain);
  musicNode.start();
}
export function stopMusic() {
  if (musicNode) { try { musicNode.stop(); } catch { /* already stopped */ } musicNode.disconnect(); musicNode = null; }
}
export function toggleMute() {
  save.muted = !save.muted;
  applyMute();
  persist();
  return save.muted;
}
export function toggleMusic() {
  save.music = !save.music;
  if (save.music) startMusic(); else stopMusic();
  persist();
  return save.music;
}
export function duckMusic(on: boolean) {
  musicGain.gain.setTargetAtTime(on ? 0.12 : 0.32, ctx.currentTime, 0.2);
}
