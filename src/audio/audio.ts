/** Quản lý âm thanh trung tâm (Web Audio): SFX theo công thức, nhạc nền theo ngữ cảnh, âm lượng, rung. */
export type Sfx =
  | 'click' | 'tab' | 'open' | 'close' | 'confirm' | 'cancel' | 'error' | 'toggle' | 'toast'
  | 'coin' | 'gem' | 'buy' | 'upgrade' | 'levelup' | 'equip'
  | 'slash' | 'shoot' | 'roar' | 'pickup' | 'gold' | 'plant' | 'chest' | 'newDay' | 'siren';
export type MusicCtx = 'menu' | 'base-day' | 'base-night' | 'map' | 'battle' | 'boss';

// ───────────── Bảng cấu hình SFX: mỗi âm = danh sách "giọng" (dao động hoặc nhiễu) ─────────────
interface Voice {
  n?: 1;                       // 1 = nhiễu trắng (bỏ qua osc/type)
  type?: OscillatorType;       // dạng sóng
  f?: number;                  // tần số đầu (Hz) hoặc tâm bộ lọc khi là nhiễu
  to?: number;                 // tần số cuối (trượt theo hàm mũ)
  dur: number;                 // giây
  vol: number;
  at?: number;                 // trễ bắt đầu
  atk?: number;                // thời gian attack (mặc định 0.01)
  filt?: [BiquadFilterType, number, number?]; // [loại, tần số, Q]
}
interface Recipe { v: Voice[]; vib?: number | number[]; duck?: [number, number]; } // duck: [mức còn lại, giây]
const SFX: Record<Sfx, Recipe> = {
  click:   { v: [{ type: 'square', f: 520, to: 380, dur: 0.05, vol: 0.05 }], vib: 6 },
  tab:     { v: [{ type: 'triangle', f: 440, to: 620, dur: 0.07, vol: 0.09 }] },
  open:    { v: [{ type: 'sine', f: 300, to: 620, dur: 0.14, vol: 0.1 }, { n: 1, f: 2500, dur: 0.08, vol: 0.05, filt: ['highpass', 1800] }] },
  close:   { v: [{ type: 'sine', f: 560, to: 260, dur: 0.12, vol: 0.09 }] },
  confirm: { v: [{ type: 'triangle', f: 523, dur: 0.07, vol: 0.11 }, { type: 'triangle', f: 784, dur: 0.12, vol: 0.11, at: 0.07 }], vib: 10 },
  cancel:  { v: [{ type: 'triangle', f: 400, to: 260, dur: 0.12, vol: 0.1 }] },
  error:   { v: [{ type: 'sawtooth', f: 180, to: 120, dur: 0.22, vol: 0.09, filt: ['lowpass', 900] }, { type: 'square', f: 150, dur: 0.12, vol: 0.05, at: 0.1 }], vib: [40, 30, 40] },
  toggle:  { v: [{ type: 'square', f: 700, to: 900, dur: 0.04, vol: 0.05 }, { n: 1, f: 4000, dur: 0.03, vol: 0.03, at: 0.02 }] },
  toast:   { v: [{ type: 'sine', f: 880, dur: 0.1, vol: 0.09 }, { type: 'sine', f: 1175, dur: 0.16, vol: 0.07, at: 0.08 }] },
  coin:    { v: [{ type: 'square', f: 1318, dur: 0.07, vol: 0.07 }, { type: 'square', f: 1760, dur: 0.18, vol: 0.07, at: 0.07 }, { type: 'sine', f: 3520, dur: 0.25, vol: 0.03, at: 0.1 }] },
  gem:     { v: [1568, 2093, 2637, 3136].map((f, i): Voice => ({ type: 'sine', f, dur: 0.22, vol: 0.07, at: i * 0.06 })).concat([{ n: 1, f: 6000, dur: 0.3, vol: 0.03, at: 0.05, filt: ['highpass', 5000] }]), vib: 15 },
  buy:     { v: [{ type: 'square', f: 988, dur: 0.06, vol: 0.07 }, { type: 'square', f: 1318, dur: 0.16, vol: 0.07, at: 0.06 }, { n: 1, f: 3000, dur: 0.05, vol: 0.05, filt: ['highpass', 2500] }], vib: 15 },
  upgrade: { v: [392, 494, 587, 784].map((f, i): Voice => ({ type: 'triangle', f, dur: 0.16, vol: 0.1, at: i * 0.07 })), vib: [15, 20, 25] },
  levelup: { v: [523, 659, 784, 1046, 1318].map((f, i): Voice => ({ type: 'square', f, dur: 0.22, vol: 0.07, at: i * 0.09 })).concat([{ type: 'sine', f: 2093, dur: 0.5, vol: 0.06, at: 0.4 }]), vib: [20, 30, 20, 30, 50] },
  equip:   { v: [{ n: 1, f: 1800, dur: 0.06, vol: 0.2, filt: ['bandpass', 1800, 2] }, { type: 'square', f: 220, to: 150, dur: 0.08, vol: 0.08, at: 0.03 }], vib: 12 },
  slash:   { v: [{ n: 1, f: 3000, dur: 0.15, vol: 0.25 }, { type: 'sawtooth', f: 900, to: 200, dur: 0.12, vol: 0.06 }] },
  shoot:   { v: [{ n: 1, f: 1200, dur: 0.18, vol: 0.4 }, { type: 'square', f: 300, to: 60, dur: 0.15, vol: 0.12 }], vib: 8 },
  roar:    { v: [{ type: 'sawtooth', f: 110, to: 55, dur: 0.6, vol: 0.14 }, { type: 'square', f: 83, to: 40, dur: 0.6, vol: 0.08 }, { n: 1, f: 400, dur: 0.5, vol: 0.15 }], vib: 50, duck: [0.55, 1.2] },
  pickup:  { v: [{ type: 'triangle', f: 660, dur: 0.08, vol: 0.12 }, { type: 'triangle', f: 990, dur: 0.12, vol: 0.12, at: 0.07 }] },
  gold:    { v: [{ type: 'square', f: 1318, dur: 0.07, vol: 0.07 }, { type: 'square', f: 1760, dur: 0.18, vol: 0.07, at: 0.07 }, { type: 'sine', f: 3520, dur: 0.25, vol: 0.03, at: 0.1 }], vib: 10 },
  plant:   { v: [{ type: 'sine', f: 180, to: 90, dur: 0.12, vol: 0.2 }, { n: 1, f: 700, dur: 0.1, vol: 0.12, at: 0.03 }] },
  chest:   { v: [{ type: 'sawtooth', f: 120, to: 90, dur: 0.18, vol: 0.1 }, ...[523, 659, 784, 1046].map((f, i): Voice => ({ type: 'triangle', f, dur: 0.2, vol: 0.12, at: 0.15 + i * 0.08 }))], vib: [20, 30, 40] },
  siren:   { v: [0, 1, 2].map((i): Voice => ({ type: 'sawtooth', f: 440, to: 740, dur: 0.45, vol: 0.09, at: i * 0.5 })), vib: [200, 100, 200], duck: [0.3, 2.2] },
  newDay:  { v: [392, 523, 659, 784].map((f, i): Voice => ({ type: 'sine', f, dur: 0.35, vol: 0.12, at: i * 0.14 })) },
};

// ───────────── Cài đặt (lưu localStorage) ─────────────
export interface AudioSettings { master: number; music: number; sfx: number; vibrate: boolean }
const MUTE_KEY = 'apocalypse-empire:muted';
const SET_KEY = 'apocalypse-empire:audio';
const DEFAULTS: AudioSettings = { master: 0.8, music: 0.6, sfx: 0.8, vibrate: true };
const clamp01 = (n: unknown, d: number) => (typeof n === 'number' && isFinite(n) ? Math.min(1, Math.max(0, n)) : d);
let settings: AudioSettings = (() => {
  try {
    const j = JSON.parse(localStorage.getItem(SET_KEY) ?? '{}') as Partial<AudioSettings>;
    return { master: clamp01(j.master, DEFAULTS.master), music: clamp01(j.music, DEFAULTS.music), sfx: clamp01(j.sfx, DEFAULTS.sfx), vibrate: j.vibrate ?? DEFAULTS.vibrate };
  } catch { return { ...DEFAULTS }; }
})();
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export const subscribeMuted = (l: () => void): (() => void) => { listeners.add(l); return () => listeners.delete(l); };
export const subscribeAudio = subscribeMuted;
export const isMuted = (): boolean => muted;
export const getAudioSettings = (): AudioSettings => settings;
export function setMuted(m: boolean): void {
  muted = m;
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* bỏ qua */ }
  applyVolumes(); emit();
}
export function setAudioSettings(p: Partial<AudioSettings>): void {
  settings = { ...settings, ...p };
  try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch { /* bỏ qua */ }
  applyVolumes(); emit();
}

// ───────────── Đồ thị âm thanh ─────────────
interface Graph { master: GainNode; sfx: GainNode; music: GainNode; duck: GainNode; lp: BiquadFilterNode }
let ctx: AudioContext | null = null;
let graph: Graph | null = null;

function ensureCtx(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try { (navigator as unknown as { audioSession?: { type: string } }).audioSession && ((navigator as unknown as { audioSession: { type: string } }).audioSession.type = 'playback'); } catch { /* bỏ qua */ }
    ctx = new AC();
    const master = ctx.createGain(), sfx = ctx.createGain(), music = ctx.createGain(), duck = ctx.createGain(), lp = ctx.createBiquadFilter();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 6; comp.attack.value = 0.005; comp.release.value = 0.2;
    lp.type = 'lowpass'; lp.frequency.value = 20000;
    music.connect(duck).connect(lp).connect(master);
    sfx.connect(master);
    master.connect(comp).connect(ctx.destination);
    graph = { master, sfx, music, duck, lp };
    applyVolumes();
  }
  if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
  return ctx;
}
function applyVolumes() {
  if (!ctx || !graph) return;
  const t = ctx.currentTime;
  graph.master.gain.setTargetAtTime(muted ? 0 : settings.master, t, 0.03);
  graph.sfx.gain.setTargetAtTime(settings.sfx, t, 0.03);
  graph.music.gain.setTargetAtTime(settings.music * 0.7, t, 0.05);
}

// ───────────── SFX ─────────────
const MAX_VOICES = 14;
let active = 0;
const lastAt = new Map<string, number>();
let noiseBuf: AudioBuffer | null = null;

export interface SfxOpts { pan?: number } // -1 (trái) … 1 (phải)
/** Pan từ vị trí x (0..width) của quái. */
export const panOf = (x: number, width: number): number => Math.max(-1, Math.min(1, (x / width) * 2 - 1)) * 0.8;

export function playSfx(name: Sfx, opts: SfxOpts = {}): void {
  const r = SFX[name];
  if (r && settings.vibrate && !muted) vibrate(r.vib);
  if (muted || !ctx || !graph || document.hidden) return; // chưa có cú chạm đầu tiên thì im lặng
  const c = ensureCtx();
  if (!c || !graph) return;
  const now = performance.now();
  if (now - (lastAt.get(name) ?? -1e9) < 50) return; // bỏ âm lặp trong 50ms
  if (active >= MAX_VOICES) return;
  lastAt.set(name, now);
  const out: AudioNode = opts.pan ? (() => { const p = c.createStereoPanner(); p.pan.value = opts.pan!; p.connect(graph!.sfx); return p; })() : graph.sfx;
  const pitch = 1 + (Math.random() * 0.1 - 0.05); // ±5%
  for (const v of r.v) voice(c, v, pitch, out);
  if (r.duck) duck(r.duck[0], r.duck[1]);
}

function vibrate(p?: number | number[]) {
  if (p && 'vibrate' in navigator) try { navigator.vibrate(p); } catch { /* bỏ qua */ }
}

function voice(c: AudioContext, v: Voice, pitch: number, out: AudioNode) {
  const t0 = c.currentTime + (v.at ?? 0), end = t0 + v.dur;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v.vol, t0 + (v.atk ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  let src: AudioScheduledSourceNode;
  if (v.n) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = c.createBufferSource(); s.buffer = noiseBuf; src = s;
  } else {
    const o = c.createOscillator();
    o.type = v.type ?? 'sine';
    o.frequency.setValueAtTime((v.f ?? 440) * pitch, t0);
    if (v.to) o.frequency.exponentialRampToValueAtTime(v.to * pitch, end);
    src = o;
  }
  let node: AudioNode = src;
  const f = v.filt ?? (v.n ? (['bandpass', v.f ?? 1000, 0.8] as [BiquadFilterType, number, number]) : undefined);
  if (f) {
    const bq = c.createBiquadFilter();
    bq.type = f[0]; bq.frequency.value = f[1] * (v.n ? pitch : 1); bq.Q.value = f[2] ?? 1;
    node.connect(bq); node = bq;
  }
  node.connect(g).connect(out);
  active++;
  src.onended = () => { active--; };
  src.start(t0);
  src.stop(end + 0.03);
}

// ───────────── Ducking / bịt tiếng / quảng cáo ─────────────
let duckTimer = 0;
function duck(level: number, sec: number) {
  if (!ctx || !graph) return;
  const t = ctx.currentTime;
  graph.duck.gain.cancelScheduledValues(t);
  graph.duck.gain.setTargetAtTime(level, t, 0.05);
  graph.duck.gain.setTargetAtTime(1, t + sec, 0.4);
  clearTimeout(duckTimer);
}
export function setAdPlaying(on: boolean): void {
  if (!ctx || !graph) return;
  graph.duck.gain.cancelScheduledValues(ctx.currentTime);
  graph.duck.gain.setTargetAtTime(on ? 0.0001 : 1, ctx.currentTime, 0.1);
}
function muffle(on: boolean) {
  if (!ctx || !graph) return;
  graph.lp.frequency.setTargetAtTime(on ? 700 : 20000, ctx.currentTime, 0.12);
}

// ───────────── Nhạc nền theo ngữ cảnh ─────────────
interface Ambient { root: number; third: number; cut: number; wave: OscillatorType; arp?: number[]; step?: number; pulse?: number; pulseVol?: number }
const AMBIENT: Record<MusicCtx, Ambient> = {
  'menu':       { root: 55, third: 1.2, cut: 500, wave: 'sawtooth', arp: [4, 7, 12, 7], step: 0.6 },
  'base-day':   { root: 98, third: 1.25, cut: 900, wave: 'triangle', arp: [0, 4, 7, 12, 7, 4], step: 0.9 },
  'base-night': { root: 49, third: 1.2, cut: 380, wave: 'sawtooth', pulse: 1.1, pulseVol: 0.35 },
  'map':        { root: 73.4, third: 1.2, cut: 700, wave: 'triangle', arp: [0, 7, 3, 10, 5, 12], step: 0.75 },
  'battle':     { root: 65.4, third: 1.2, cut: 1100, wave: 'sawtooth', pulse: 0.43, pulseVol: 0.6, arp: [0, 0, 3, 0, 7, 0, 5, 3], step: 0.215 },
  'boss':       { root: 41.2, third: 1.19, cut: 1400, wave: 'sawtooth', pulse: 0.3, pulseVol: 0.8, arp: [0, 1, 0, 3, 0, 1, 6, 5], step: 0.15 },
};
const FILES: Record<MusicCtx, string> = { 'menu': 'menu', 'base-day': 'base-day', 'base-night': 'base-night', 'map': 'map', 'battle': 'battle', 'boss': 'boss' };
const buffers = new Map<MusicCtx, AudioBuffer | null>(); // null = không có file → dùng ambient
const loading = new Map<MusicCtx, Promise<AudioBuffer | null>>();

function loadTrack(k: MusicCtx): Promise<AudioBuffer | null> {
  if (buffers.has(k)) return Promise.resolve(buffers.get(k)!);
  let p = loading.get(k);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}audio/${FILES[k]}.mp3`);
        if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) return null;
        const buf = await ensureCtx()!.decodeAudioData(await res.arrayBuffer());
        return buf;
      } catch { return null; }
    })().then((b) => { buffers.set(k, b); return b; });
    loading.set(k, p);
  }
  return p;
}

interface Playing { key: MusicCtx; gain: GainNode; stop: () => void }
let playing: Playing | null = null;
let baseCtx: MusicCtx = 'menu';
let overCtx: MusicCtx | null = null;
let musicPaused = 0; // >0 khi nhạc mở đầu đang phát
let token = 0;
const XFADE = 1.6;

/** Đặt ngữ cảnh nhạc. layer 'over' (chiến đấu/boss) đè lên 'base'; truyền null để bỏ đè. */
export function setMusicContext(k: MusicCtx | null, layer: 'base' | 'over' = 'base'): void {
  if (layer === 'base' && k) baseCtx = k; else if (layer === 'over') overCtx = k;
  syncMusic();
}

function syncMusic() {
  const want = musicPaused > 0 || document.hidden ? null : (overCtx ?? baseCtx);
  if (!ctx || !graph) return; // chờ mở khóa
  if ((playing?.key ?? null) === want) return;
  const my = ++token;
  const old = playing; playing = null;
  const fadeOut = (p: Playing) => { const t = ctx!.currentTime; p.gain.gain.cancelScheduledValues(t); p.gain.gain.setValueAtTime(p.gain.gain.value, t); p.gain.gain.linearRampToValueAtTime(0, t + XFADE); setTimeout(p.stop, XFADE * 1000 + 100); };
  if (old) fadeOut(old);
  if (!want) return;
  void loadTrack(want).then((buf) => {
    if (my !== token || !ctx || !graph) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + XFADE);
    gain.connect(graph.music);
    playing = { key: want, gain, stop: () => {} };
    const stop = buf ? playFile(buf, gain) : playAmbient(AMBIENT[want], gain);
    playing.stop = () => { stop(); gain.disconnect(); };
  });
}

function playFile(buf: AudioBuffer, dest: AudioNode): () => void {
  const s = ctx!.createBufferSource();
  s.buffer = buf; s.loop = true;
  s.connect(dest); s.start();
  return () => { try { s.stop(); } catch { /* đã dừng */ } };
}

/** Nhạc ambient dự phòng tạo bằng code. */
function playAmbient(a: Ambient, dest: AudioNode): () => void {
  const c = ctx!;
  const nodes: AudioScheduledSourceNode[] = [];
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = a.cut; lp.Q.value = 2; lp.connect(dest);
  const lfo = c.createOscillator(), lg = c.createGain();
  lfo.frequency.value = 0.12; lg.gain.value = a.cut * 0.5; lfo.connect(lg).connect(lp.frequency); lfo.start(); nodes.push(lfo);
  for (const [m, d, vol] of [[1, 0, 0.16], [1, 5, 0.12], [a.third, 0, 0.07], [1.5, -4, 0.06], [2, 3, 0.04]] as const) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = a.wave; o.frequency.value = a.root * m; o.detune.value = d; g.gain.value = vol;
    o.connect(g).connect(lp); o.start(); nodes.push(o);
  }
  let beat = 0, nextArp = c.currentTime + 0.2, nextPulse = c.currentTime + 0.2;
  const note = (f: number, t: number, dur: number, vol: number, type: OscillatorType) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  };
  const timer = setInterval(() => {
    const horizon = c.currentTime + 1.2;
    if (a.arp && a.step) while (nextArp < horizon) {
      note(a.root * 4 * 2 ** (a.arp[beat++ % a.arp.length]! / 12), nextArp, a.step * 1.6, 0.045, 'triangle');
      nextArp += a.step;
    }
    if (a.pulse) while (nextPulse < horizon) {
      note(a.root * 1.2, nextPulse, 0.22, 0.2 * (a.pulseVol ?? 0.5), 'sine');
      if (a.pulse < 0.6) note(a.root * 0.8, nextPulse + a.pulse / 2, 0.1, 0.1 * (a.pulseVol ?? 0.5), 'sine');
      nextPulse += a.pulse;
    }
  }, 400);
  return () => { clearInterval(timer); nodes.forEach((n) => { try { n.stop(); } catch { /* đã dừng */ } }); lp.disconnect(); };
}

// ───────────── Mở khóa, tab ẩn, bộ lắng nghe giao diện ─────────────
let armed = false;
/** Gọi một lần khi khởi động: chờ cú chạm đầu tiên rồi mới khởi tạo AudioContext. */
export function initAudioOnFirstGesture(): void {
  if (armed) return;
  armed = true;
  const unlock = () => {
    if (!ensureCtx()) return;
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    syncMusic();
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { syncMusic(); void ctx.suspend(); }
    else { void ctx.resume().then(syncMusic); }
  });
  initUiSfx();
}

// Âm mặc định theo loại phần tử khi không có data-sfx. Có thể đè bằng data-sfx="tên" hoặc "none".
const TEXT_RULES: [RegExp, Sfx][] = [
  [/^(✕|×|đóng|hủy|huỷ|bỏ qua|để sau|quay lại|thôi)/i, 'cancel'],
  [/^(xác nhận|đồng ý|ok|bắt đầu|tiếp tục|vào game)/i, 'confirm'],
];
function sfxFor(target: Element): Sfx | null {
  const tagged = target.closest('[data-sfx]');
  if (tagged) { const v = tagged.getAttribute('data-sfx'); return v && v !== 'none' && v in SFX ? (v as Sfx) : null; }
  const el = target.closest('button, [role="button"], a, input, select, label, summary, .tap');
  if (!el || (el as HTMLButtonElement).disabled) return null;
  if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) return 'toggle';
  if (el instanceof HTMLSelectElement) return 'toggle';
  if (el instanceof HTMLInputElement && el.type === 'range') return null;
  if (el.closest('.tabbar, .edge-tabs, [role="tablist"]') || el.getAttribute('role') === 'tab') return 'tab';
  const text = (el.textContent ?? '').replace(/^[^\p{L}✕×]+/u, '').trim();
  for (const [re, s] of TEXT_RULES) if (re.test(text)) return s;
  return 'click';
}

function initUiSfx() {
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const s = sfxFor(e.target);
    if (s) playSfx(s);
  }, true);
  // Mở/đóng cửa sổ + bịt tiếng nhạc khi có cửa sổ
  let overlays = 0, raf = 0;
  const count = () => document.querySelectorAll('.overlay, .modal').length;
  overlays = count();
  new MutationObserver(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const n = count();
      if (n > overlays) playSfx('open'); else if (n < overlays) playSfx('close');
      if ((n > 0) !== (overlays > 0)) muffle(n > 0);
      overlays = n;
    });
  }).observe(document.body, { childList: true, subtree: true });
}

/** Nhạc mở đầu tạo bằng code (drone + arpeggio La thứ + nhịp tim). Trả về hàm dừng (fade out). */
export function startIntroMusic(seconds = 19): () => void {
  const c = muted ? null : ensureCtx();
  if (!c || !graph) return () => {};
  musicPaused++; syncMusic();
  let ended = false;
  const resume = () => { if (!ended) { ended = true; musicPaused--; syncMusic(); } };
  setTimeout(resume, seconds * 1000);
  const t0 = c.currentTime + 0.05;
  const master = c.createGain();
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(0.5, t0 + 2);
  master.gain.setValueAtTime(0.5, t0 + seconds - 2);
  master.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  master.connect(graph.music);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(260, t0);
  lp.frequency.linearRampToValueAtTime(900, t0 + seconds * 0.8);
  lp.connect(master);
  const nodes: OscillatorNode[] = [];
  const osc = (type: OscillatorType, f: number, dest: AudioNode, vol: number, start: number, dur: number) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0 + start);
    g.gain.exponentialRampToValueAtTime(vol, t0 + start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
    o.connect(g).connect(dest);
    o.start(t0 + start); o.stop(t0 + start + dur + 0.05);
    nodes.push(o);
  };
  osc('sawtooth', 55, lp, 0.22, 0, seconds);
  osc('sawtooth', 55.4, lp, 0.18, 0, seconds);
  osc('sawtooth', 82.4, lp, 0.08, 4, seconds - 4);
  const arp = [220, 261.6, 329.6, 261.6, 220, 246.9, 293.7, 246.9]; // Am – Bdim
  for (let i = 0, t = 2; t < seconds - 1.5; i++, t += 0.5) osc('triangle', arp[i % arp.length], master, 0.07, t, 0.6);
  for (let t = 8; t < seconds - 1; t += 1) { osc('sine', 70, master, 0.5, t, 0.18); osc('sine', 62, master, 0.35, t + 0.22, 0.16); }
  osc('sawtooth', 440, lp, 0.1, seconds - 3.5, 3); // nốt kết
  return () => {
    resume();
    const n = c.currentTime;
    master.gain.cancelScheduledValues(n);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), n);
    master.gain.exponentialRampToValueAtTime(0.0001, n + 0.4);
    nodes.forEach((o) => { try { o.stop(n + 0.5); } catch { /* đã dừng */ } });
  };
}
