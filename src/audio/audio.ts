/** Âm thanh tổng hợp hoàn toàn bằng Web Audio API (không dùng file ngoài). */
export type Sfx = 'click' | 'slash' | 'shoot' | 'roar' | 'pickup' | 'gold' | 'plant' | 'chest' | 'newDay' | 'siren';

const MUTE_KEY = 'apocalypse-empire:muted';
let ctx: AudioContext | null = null;
let muted = (() => {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
})();
const listeners = new Set<() => void>();

/** Chỉ tạo AudioContext sau lần bấm đầu tiên của người chơi. */
function ensureCtx(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

let armed = false;
/** Gọi một lần khi khởi động: chờ cú bấm đầu tiên rồi mới khởi tạo AudioContext. */
export function initAudioOnFirstGesture(): void {
  if (armed) return;
  armed = true;
  const unlock = () => {
    ensureCtx();
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

interface ToneOpts {
  type?: OscillatorType;
  from: number;
  to?: number;
  dur: number;
  vol?: number;
  delay?: number;
}

function tone(c: AudioContext, o: ToneOpts) {
  const t0 = c.currentTime + (o.delay ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.from, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.dur);
  const v = o.vol ?? 0.15;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

function noise(c: AudioContext, dur: number, vol: number, freq: number, delay = 0) {
  const t0 = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}

const SOUNDS: Record<Sfx, (c: AudioContext) => void> = {
  click: (c) => tone(c, { type: 'square', from: 520, to: 380, dur: 0.05, vol: 0.05 }),
  slash: (c) => {
    noise(c, 0.15, 0.25, 3000);
    tone(c, { type: 'sawtooth', from: 900, to: 200, dur: 0.12, vol: 0.06 });
  },
  shoot: (c) => {
    noise(c, 0.18, 0.4, 1200);
    tone(c, { type: 'square', from: 300, to: 60, dur: 0.15, vol: 0.12 });
  },
  roar: (c) => {
    tone(c, { type: 'sawtooth', from: 110, to: 55, dur: 0.6, vol: 0.14 });
    tone(c, { type: 'square', from: 83, to: 40, dur: 0.6, vol: 0.08 });
    noise(c, 0.5, 0.15, 400);
  },
  pickup: (c) => {
    tone(c, { type: 'triangle', from: 660, dur: 0.08, vol: 0.12 });
    tone(c, { type: 'triangle', from: 990, dur: 0.12, vol: 0.12, delay: 0.07 });
  },
  gold: (c) => {
    tone(c, { type: 'square', from: 1318, dur: 0.07, vol: 0.07 });
    tone(c, { type: 'square', from: 1760, dur: 0.18, vol: 0.07, delay: 0.07 });
  },
  plant: (c) => {
    tone(c, { type: 'sine', from: 180, to: 90, dur: 0.12, vol: 0.2 });
    noise(c, 0.1, 0.12, 700, 0.03);
  },
  chest: (c) => {
    tone(c, { type: 'sawtooth', from: 120, to: 90, dur: 0.18, vol: 0.1 });
    [523, 659, 784, 1046].forEach((f, i) => tone(c, { type: 'triangle', from: f, dur: 0.2, vol: 0.12, delay: 0.15 + i * 0.08 }));
  },
  siren: (c) => {
    for (let i = 0; i < 3; i++) tone(c, { type: 'sawtooth', from: 440, to: 740, dur: 0.45, vol: 0.09, delay: i * 0.5 });
  },
  newDay: (c) => {
    [392, 523, 659, 784].forEach((f, i) => tone(c, { type: 'sine', from: f, dur: 0.35, vol: 0.12, delay: i * 0.14 }));
  },
};

export function playSfx(name: Sfx): void {
  if (muted || !ctx) return; // chưa có cú bấm đầu tiên thì không phát
  const c = ensureCtx();
  if (c) SOUNDS[name](c);
}

export const isMuted = (): boolean => muted;

export function setMuted(m: boolean): void {
  muted = m;
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* bỏ qua */ }
  listeners.forEach((l) => l());
}

export const subscribeMuted = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
