/** Quản lý âm thanh trung tâm (Web Audio): SFX theo công thức, nhạc nền theo ngữ cảnh, âm lượng, rung. */
export type Sfx =
  | 'click' | 'tab' | 'open' | 'close' | 'confirm' | 'cancel' | 'error' | 'toggle' | 'toast'
  | 'coin' | 'gem' | 'buy' | 'upgrade' | 'levelup' | 'equip'
  | 'slash' | 'shoot' | 'roar' | 'pickup' | 'gold' | 'plant' | 'chest' | 'newDay' | 'siren'
  // mở đầu / đăng nhập
  | 'type' | 'start' | 'login'
  // căn cứ
  | 'step' | 'place' | 'hit' | 'crit' | 'fenceHit' | 'fenceBreak' | 'repair' | 'harvest' | 'dawn'
  | 'mTower' | 'mSpikes' | 'mFlame'
  // bản đồ
  | 'select' | 'depart' | 'arrive' | 'fog' | 'zoom' | 'drag'
  // chiến đấu
  | 'battle' | 'knife' | 'club' | 'axe' | 'bow' | 'flare' | 'mHit' | 'mDie' | 'hurt' | 'spit' | 'boom' | 'win' | 'lose'
  | 'rWalker' | 'rRunner' | 'rBrute' | 'rSpitter' | 'rRiot' | 'rCrawler' | 'rBoss' | 'bossWarn'
  // cửa hàng / năng lượng / quảng cáo
  | 'noGems' | 'noCoins' | 'energyOk' | 'energyOut' | 'adStart' | 'adEnd'
  // âm môi trường (phát rời rạc)
  | 'bird' | 'cricket' | 'farRoar' | 'crackle' | 'gust';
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
interface Recipe { v: Voice[]; vib?: number | number[]; duck?: [number, number]; gap?: number; } // gap: ms tối thiểu giữa hai lần phát (mặc định 50)
const notes = (fs: number[], type: OscillatorType, dur: number, vol: number, every: number): Voice[] => fs.map((f, i) => ({ type, f, dur, vol, at: i * every })); // duck: [mức còn lại, giây]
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
  // ── mở đầu / đăng nhập ──
  type:    { v: [{ n: 1, f: 3200, dur: 0.025, vol: 0.12, filt: ['bandpass', 3200, 3] }, { type: 'square', f: 180, dur: 0.02, vol: 0.02 }], gap: 70 },
  start:   { v: [{ type: 'sine', f: 90, to: 38, dur: 0.5, vol: 0.4 }, { n: 1, f: 200, dur: 0.18, vol: 0.2, filt: ['lowpass', 400] }], vib: [60], duck: [0.5, 0.8] },
  login:   { v: [...notes([523, 659, 784, 1046], 'triangle', 0.2, 0.1, 0.08), { type: 'sine', f: 1568, dur: 0.4, vol: 0.05, at: 0.3 }], vib: [20, 30] },
  // ── căn cứ ──
  step:    { v: [{ n: 1, f: 380, dur: 0.05, vol: 0.09, filt: ['lowpass', 600] }], gap: 120 },
  place:   { v: [{ type: 'sine', f: 140, to: 70, dur: 0.15, vol: 0.22 }, { n: 1, f: 1500, dur: 0.07, vol: 0.12, at: 0.02 }, { type: 'triangle', f: 660, dur: 0.1, vol: 0.07, at: 0.1 }], vib: 20 },
  hit:     { v: [{ n: 1, f: 700, dur: 0.07, vol: 0.2 }, { type: 'square', f: 200, to: 80, dur: 0.07, vol: 0.07 }], gap: 70 },
  crit:    { v: [{ n: 1, f: 2200, dur: 0.12, vol: 0.28, filt: ['highpass', 1500] }, { type: 'sawtooth', f: 300, to: 60, dur: 0.18, vol: 0.12 }, { type: 'sine', f: 1760, dur: 0.2, vol: 0.07, at: 0.04 }], vib: 25, gap: 80 },
  fenceHit:{ v: [{ n: 1, f: 300, dur: 0.1, vol: 0.28, filt: ['lowpass', 700] }, { type: 'square', f: 110, to: 70, dur: 0.09, vol: 0.09 }], gap: 220 },
  fenceBreak:{ v: [{ n: 1, f: 500, dur: 0.5, vol: 0.4, filt: ['lowpass', 1200] }, { type: 'sawtooth', f: 130, to: 40, dur: 0.45, vol: 0.14 }], vib: [60, 30, 60], gap: 400 },
  repair:  { v: [{ type: 'square', f: 900, to: 600, dur: 0.05, vol: 0.07 }, { type: 'square', f: 900, to: 600, dur: 0.05, vol: 0.07, at: 0.12 }, { n: 1, f: 2500, dur: 0.05, vol: 0.1, at: 0.24, filt: ['highpass', 2000] }], vib: 15 },
  harvest: { v: [{ n: 1, f: 1200, dur: 0.1, vol: 0.2 }, { type: 'triangle', f: 600, dur: 0.08, vol: 0.1, at: 0.05 }, { type: 'triangle', f: 900, dur: 0.12, vol: 0.1, at: 0.12 }] },
  dawn:    { v: [{ type: 'sine', f: 784, dur: 1.4, vol: 0.14 }, { type: 'sine', f: 1568, dur: 1, vol: 0.05 }, { type: 'sine', f: 784, dur: 1.4, vol: 0.1, at: 0.7 }, { type: 'sine', f: 1175, dur: 1, vol: 0.05, at: 0.7 }], vib: 40 },
  mTower:  { v: [{ n: 1, f: 1400, dur: 0.12, vol: 0.3 }, { type: 'square', f: 420, to: 90, dur: 0.1, vol: 0.1 }], gap: 90 },
  mSpikes: { v: [{ n: 1, f: 4000, dur: 0.08, vol: 0.14, filt: ['highpass', 3000] }, { type: 'triangle', f: 1200, to: 500, dur: 0.1, vol: 0.07 }], gap: 120 },
  mFlame:  { v: [{ n: 1, f: 900, dur: 0.4, vol: 0.28, atk: 0.06, filt: ['bandpass', 900, 0.5] }, { type: 'sawtooth', f: 90, dur: 0.35, vol: 0.06 }], gap: 160 },
  // ── bản đồ ──
  select:  { v: [{ type: 'triangle', f: 700, to: 940, dur: 0.08, vol: 0.09 }, { type: 'sine', f: 1400, dur: 0.1, vol: 0.04, at: 0.04 }] },
  depart:  { v: [{ type: 'sawtooth', f: 160, to: 320, dur: 0.3, vol: 0.07, filt: ['lowpass', 900] }, ...notes([392, 523, 659], 'triangle', 0.14, 0.09, 0.1)], vib: 20 },
  arrive:  { v: notes([523, 659, 784], 'sine', 0.35, 0.1, 0.12).concat([{ type: 'triangle', f: 1046, dur: 0.5, vol: 0.07, at: 0.36 }]), vib: [20, 30] },
  fog:     { v: [{ n: 1, f: 1200, to: 4000, dur: 0.6, vol: 0.12, atk: 0.2 } as Voice, { type: 'sine', f: 880, to: 1760, dur: 0.5, vol: 0.05 }], gap: 300 },
  zoom:    { v: [{ type: 'sine', f: 500, to: 560, dur: 0.05, vol: 0.025 }], gap: 180 },
  drag:    { v: [{ n: 1, f: 900, dur: 0.05, vol: 0.03, filt: ['bandpass', 900, 1] }], gap: 260 },
  // ── chiến đấu ──
  battle:  { v: [{ type: 'sawtooth', f: 80, to: 160, dur: 0.5, vol: 0.12, filt: ['lowpass', 500] }, { n: 1, f: 500, to: 2000, dur: 0.35, vol: 0.12, atk: 0.15 }, { type: 'square', f: 196, dur: 0.3, vol: 0.06, at: 0.4 }], vib: [40, 30, 60], duck: [0.5, 1] },
  knife:   { v: [{ n: 1, f: 4200, dur: 0.09, vol: 0.2, filt: ['highpass', 3000] }, { type: 'sawtooth', f: 1400, to: 500, dur: 0.07, vol: 0.04 }] },
  club:    { v: [{ n: 1, f: 700, dur: 0.14, vol: 0.2, filt: ['lowpass', 900] }, { type: 'sine', f: 150, to: 60, dur: 0.14, vol: 0.2 }], vib: 12 },
  axe:     { v: [{ n: 1, f: 1800, dur: 0.16, vol: 0.25 }, { type: 'sawtooth', f: 260, to: 70, dur: 0.16, vol: 0.1 }], vib: 10 },
  bow:     { v: [{ type: 'triangle', f: 220, to: 110, dur: 0.1, vol: 0.14 }, { n: 1, f: 3500, to: 1200, dur: 0.18, vol: 0.1, at: 0.04, filt: ['highpass', 2500] }] },
  flare:   { v: [{ n: 1, f: 1000, dur: 0.1, vol: 0.3 }, { type: 'sine', f: 400, to: 1800, dur: 0.5, vol: 0.06, at: 0.05 }], vib: 10 },
  mHit:    { v: [{ type: 'sawtooth', f: 240, to: 110, dur: 0.1, vol: 0.09 }, { n: 1, f: 600, dur: 0.06, vol: 0.14 }], gap: 60 },
  mDie:    { v: [{ type: 'sawtooth', f: 200, to: 40, dur: 0.35, vol: 0.12, filt: ['lowpass', 700] }, { n: 1, f: 300, dur: 0.25, vol: 0.12 }], gap: 70 },
  hurt:    { v: [{ type: 'sawtooth', f: 160, to: 55, dur: 0.14, vol: 0.12 }, { n: 1, f: 500, dur: 0.08, vol: 0.14 }], vib: [30], gap: 80 },
  spit:    { v: [{ type: 'sine', f: 800, to: 260, dur: 0.14, vol: 0.07 }, { n: 1, f: 1800, dur: 0.1, vol: 0.08, filt: ['bandpass', 1800, 2] }] },
  boom:    { v: [{ type: 'sawtooth', f: 110, to: 22, dur: 0.55, vol: 0.2 }, { n: 1, f: 500, dur: 0.5, vol: 0.4, filt: ['lowpass', 1500] }], vib: [60, 30, 80], duck: [0.5, 0.8], gap: 150 },
  win:     { v: [...notes([392, 523, 659, 784, 1046], 'triangle', 0.3, 0.1, 0.11), { type: 'sine', f: 1568, dur: 0.7, vol: 0.07, at: 0.55 }], vib: [30, 30, 60], duck: [0.4, 1.6] },
  lose:    { v: [...notes([392, 330, 262, 196], 'sawtooth', 0.4, 0.07, 0.22).map((v): Voice => ({ ...v, filt: ['lowpass', 700] })), { type: 'sine', f: 55, dur: 1.2, vol: 0.2, at: 0.4 }], vib: [100, 50, 200], duck: [0.3, 2.2] },
  rWalker: { v: [{ type: 'sawtooth', f: 140, to: 70, dur: 0.55, vol: 0.1, filt: ['lowpass', 600] }, { n: 1, f: 300, dur: 0.4, vol: 0.1 }], gap: 300 },
  rRunner: { v: [{ type: 'sawtooth', f: 520, to: 260, dur: 0.3, vol: 0.09 }, { type: 'square', f: 700, to: 300, dur: 0.25, vol: 0.04 }], gap: 300 },
  rBrute:  { v: [{ type: 'sawtooth', f: 70, to: 38, dur: 0.8, vol: 0.18 }, { type: 'square', f: 52, to: 30, dur: 0.8, vol: 0.1 }, { n: 1, f: 250, dur: 0.6, vol: 0.14 }], vib: 40, gap: 400 },
  rSpitter:{ v: [{ type: 'sawtooth', f: 330, to: 180, dur: 0.4, vol: 0.08, filt: ['bandpass', 500, 4] }, { n: 1, f: 2200, dur: 0.3, vol: 0.06, filt: ['bandpass', 2200, 3] }], gap: 300 },
  rRiot:   { v: [{ type: 'square', f: 120, to: 90, dur: 0.4, vol: 0.09 }, { n: 1, f: 1500, dur: 0.15, vol: 0.12, filt: ['bandpass', 1500, 4] }], gap: 300 },
  rCrawler:{ v: [{ type: 'sawtooth', f: 90, to: 55, dur: 0.6, vol: 0.09, filt: ['lowpass', 400] }, { n: 1, f: 180, dur: 0.5, vol: 0.1, filt: ['lowpass', 350] }], gap: 300 },
  rBoss:   { v: [{ type: 'sawtooth', f: 60, to: 30, dur: 1.4, vol: 0.2 }, { type: 'square', f: 90, to: 38, dur: 1.4, vol: 0.12 }, { n: 1, f: 300, dur: 1.2, vol: 0.2 }, { type: 'sawtooth', f: 180, to: 400, dur: 0.6, vol: 0.06, at: 0.5 }], vib: [100, 50, 150], duck: [0.4, 2], gap: 800 },
  bossWarn:{ v: [0, 1, 2].map((i): Voice => ({ type: 'square', f: 880, to: 660, dur: 0.14, vol: 0.09, at: i * 0.18 })), vib: [80, 40, 80], gap: 600 },
  // ── cửa hàng / năng lượng / quảng cáo ──
  noGems:  { v: [{ type: 'triangle', f: 1568, to: 1100, dur: 0.15, vol: 0.09 }, { type: 'sawtooth', f: 170, to: 110, dur: 0.22, vol: 0.08, at: 0.12, filt: ['lowpass', 800] }], vib: [40, 30, 40] },
  noCoins: { v: [{ type: 'square', f: 1318, to: 900, dur: 0.12, vol: 0.07 }, { type: 'sawtooth', f: 160, to: 100, dur: 0.22, vol: 0.08, at: 0.1, filt: ['lowpass', 800] }], vib: [40, 30, 40] },
  energyOk:{ v: [{ type: 'sine', f: 400, to: 1200, dur: 0.25, vol: 0.1 }, { type: 'triangle', f: 1568, dur: 0.18, vol: 0.08, at: 0.2 }], vib: 15 },
  energyOut:{ v: [{ type: 'sawtooth', f: 300, to: 80, dur: 0.4, vol: 0.09, filt: ['lowpass', 700] }, { type: 'sine', f: 60, dur: 0.3, vol: 0.12, at: 0.15 }], vib: [50, 30, 50] },
  adStart: { v: [{ type: 'square', f: 440, dur: 0.08, vol: 0.06 }, { type: 'square', f: 660, dur: 0.14, vol: 0.06, at: 0.09 }] },
  adEnd:   { v: [{ type: 'square', f: 660, dur: 0.08, vol: 0.06 }, { type: 'square', f: 440, dur: 0.14, vol: 0.06, at: 0.09 }] },
  // ── âm môi trường ──
  bird:    { v: [{ type: 'sine', f: 2600, to: 3400, dur: 0.07, vol: 0.05 }, { type: 'sine', f: 3200, to: 2400, dur: 0.09, vol: 0.05, at: 0.09 }, { type: 'sine', f: 2800, to: 3600, dur: 0.07, vol: 0.04, at: 0.22 }] },
  cricket: { v: [0, 1, 2].map((i): Voice => ({ type: 'sine', f: 4300, dur: 0.05, vol: 0.025, at: i * 0.07 })), gap: 400 },
  farRoar: { v: [{ type: 'sawtooth', f: 95, to: 50, dur: 1.2, vol: 0.06, atk: 0.3, filt: ['lowpass', 350] }, { n: 1, f: 200, dur: 1, vol: 0.05, atk: 0.3, filt: ['lowpass', 300] }], gap: 3000 },
  crackle: { v: [{ n: 1, f: 3000, dur: 0.02, vol: 0.12, filt: ['highpass', 2000] }, { n: 1, f: 2000, dur: 0.015, vol: 0.09, at: 0.05, filt: ['highpass', 1500] }], gap: 150 },
  gust:    { v: [{ n: 1, f: 500, to: 900, dur: 2.2, vol: 0.06, atk: 0.9, filt: ['bandpass', 600, 0.7] }], gap: 2000 },
};

/** Âm vũ khí theo mẫu (id dạng "knife_3" → "knife"). */
const WEAPON_SFX: Record<string, Sfx> = { knife: 'knife', club: 'club', sword: 'slash', axe: 'axe', gun: 'shoot', bow: 'bow', flare: 'flare' };
export const weaponSfx = (id: string): Sfx => WEAPON_SFX[id.split('_')[0] ?? ''] ?? 'slash';
/** Âm gầm + cao độ (rate) theo loài quái: dùng chung cho gầm, trúng đòn, chết. */
const SPECIES: Record<string, { roar: Sfx; rate: number }> = {
  walker: { roar: 'rWalker', rate: 1 }, runner: { roar: 'rRunner', rate: 1.25 }, toxic: { roar: 'rSpitter', rate: 0.9 },
  spitter: { roar: 'rSpitter', rate: 1.1 }, riot: { roar: 'rRiot', rate: 0.85 }, crawler: { roar: 'rCrawler', rate: 0.8 },
  brute: { roar: 'rBrute', rate: 0.65 }, boss: { roar: 'rBoss', rate: 0.5 },
};
export const roarOf = (sp: string): Sfx => (SPECIES[sp] ?? SPECIES.walker!).roar;
export const rateOf = (sp: string): number => (SPECIES[sp] ?? SPECIES.walker!).rate;

// ───────────── Cài đặt (lưu localStorage) ─────────────
export interface AudioSettings { master: number; music: number; sfx: number; vibrate: boolean; musicOn: boolean }
const MUTE_KEY = 'apocalypse-empire:muted';
const SET_KEY = 'apocalypse-empire:audio';
const DEFAULTS: AudioSettings = { master: 0.8, music: 0.6, sfx: 0.5, vibrate: true, musicOn: true };
const clamp01 = (n: unknown, d: number) => (typeof n === 'number' && isFinite(n) ? Math.min(1, Math.max(0, n)) : d);
let settings: AudioSettings = (() => {
  try {
    const j = JSON.parse(localStorage.getItem(SET_KEY) ?? '{}') as Partial<AudioSettings>;
    return { master: clamp01(j.master, DEFAULTS.master), music: clamp01(j.music, DEFAULTS.music), sfx: clamp01(j.sfx, DEFAULTS.sfx), vibrate: j.vibrate ?? DEFAULTS.vibrate, musicOn: j.musicOn ?? true };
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
  applyVolumes(); syncMusic(); emit();
}

// ───────────── Đồ thị âm thanh ─────────────
interface Graph { master: GainNode; sfx: GainNode; music: GainNode; gen: GainNode; duck: GainNode; lp: BiquadFilterNode }
let ctx: AudioContext | null = null;
let graph: Graph | null = null;

function ensureCtx(): AudioContext | null {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    try { (navigator as unknown as { audioSession?: { type: string } }).audioSession && ((navigator as unknown as { audioSession: { type: string } }).audioSession.type = 'playback'); } catch { /* bỏ qua */ }
    ctx = new AC();
    const master = ctx.createGain(), sfx = ctx.createGain(), music = ctx.createGain(), duck = ctx.createGain(), lp = ctx.createBiquadFilter();
    const gen = ctx.createGain(), hp = ctx.createBiquadFilter(), glp = ctx.createBiquadFilter(), gc = ctx.createDynamicsCompressor(), lim = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 130; glp.type = 'lowpass'; glp.frequency.value = 5000;
    gc.threshold.value = -20; gc.knee.value = 12; gc.ratio.value = 10; gc.attack.value = 0.01; gc.release.value = 0.25; lim.gain.value = 0.8;
    gen.connect(hp).connect(glp).connect(gc).connect(lim).connect(duck);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 6; comp.attack.value = 0.005; comp.release.value = 0.2;
    lp.type = 'lowpass'; lp.frequency.value = 20000;
    music.connect(duck).connect(lp).connect(master);
    sfx.connect(master);
    master.connect(comp).connect(ctx.destination);
    graph = { master, sfx, music, gen, duck, lp };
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
  graph.music.gain.setTargetAtTime(settings.musicOn ? settings.music * 0.7 : 0, t, 0.05);
  graph.gen.gain.setTargetAtTime(settings.musicOn && settings.music > 0 ? 0.04 + 0.04 * settings.music : 0, t, 0.05); // 0.04–0.08
}

// ───────────── SFX ─────────────
const MAX_VOICES = 14;
let active = 0;
const lastAt = new Map<string, number>();
let noiseBuf: AudioBuffer | null = null;

export interface SfxOpts { pan?: number; rate?: number } // pan: -1 (trái) … 1 (phải); rate: nhân cao độ
/** Pan từ vị trí x (0..width) của quái. */
export const panOf = (x: number, width: number): number => Math.max(-1, Math.min(1, (x / width) * 2 - 1)) * 0.8;

export function playSfx(name: Sfx, opts: SfxOpts = {}): void {
  const r = SFX[name];
  if (r && settings.vibrate && !muted) vibrate(r.vib);
  if (muted || !ctx || !graph || document.hidden) return; // chưa có cú chạm đầu tiên thì im lặng
  const c = ensureCtx();
  if (!c || !graph) return;
  const now = performance.now();
  if (now - (lastAt.get(name) ?? -1e9) < (r.gap ?? 50)) return; // bỏ âm lặp quá sát
  if (active >= MAX_VOICES) return;
  lastAt.set(name, now);
  const out: AudioNode = opts.pan ? (() => { const p = c.createStereoPanner(); p.pan.value = opts.pan!; p.connect(graph!.sfx); return p; })() : graph.sfx;
  const pitch = (1 + (Math.random() * 0.1 - 0.05)) * (opts.rate ?? 1); // ±5%
  for (const v of r.v) voice(c, v, pitch, out);
  if (r.duck) duck(r.duck[0], r.duck[1]);
}

function vibrate(p?: number | number[]) {
  if (p && 'vibrate' in navigator) try { navigator.vibrate(p); } catch { /* bỏ qua */ }
}

function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function voice(c: AudioContext, v: Voice, pitch: number, out: AudioNode) {
  const t0 = c.currentTime + (v.at ?? 0), end = t0 + v.dur;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v.vol, t0 + (v.atk ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  let src: AudioScheduledSourceNode;
  if (v.n) {
    const s = c.createBufferSource(); s.buffer = noise(c); src = s;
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
let adOn = false;
export function setAdPlaying(on: boolean): void {
  if (adOn !== on) { adOn = on; if (ctx) playSfx(on ? 'adStart' : 'adEnd'); }
  if (!ctx || !graph) return;
  graph.duck.gain.cancelScheduledValues(ctx.currentTime);
  graph.duck.gain.setTargetAtTime(on ? 0.0001 : 1, ctx.currentTime, 0.1);
}
function muffle(on: boolean) {
  if (!ctx || !graph) return;
  graph.lp.frequency.setTargetAtTime(on ? 700 : 20000, ctx.currentTime, 0.12);
}

// ───────────── Nhạc nền theo ngữ cảnh ─────────────
// Bộ phát nhạc theo thang âm: chỉ sine/triangle mềm, lên lịch theo audioContext.currentTime (đồng hồ âm thanh), tự dọn node.
const FILES: Record<MusicCtx, string> = { 'menu': 'menu', 'base-day': 'base-day', 'base-night': 'base-night', 'map': 'map', 'battle': 'battle', 'boss': 'boss' };
const buffers = new Map<MusicCtx, AudioBuffer | null>(); // null = không có file → dùng nhạc tạo bằng code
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

const MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], PENT = [0, 2, 4, 7, 9], MPENT = [0, 3, 5, 7, 10];
const hz = (root: number, semi: number) => root * 2 ** (semi / 12);
const MAX_GEN = 12; // số oscillator nhạc nền đồng thời tối đa
let genActive = 0;
const rnd = Math.random;
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;

interface GenApi {
  n(type: 'sine' | 'triangle', f: number, t: number, dur: number, vol: number, atk?: number, rel?: number): void;
  bell(f: number, t: number, vol: number): void;
  thump(f: number, t: number, vol: number): void;
}
interface GenDef {
  bpm: number; root: number; scale: readonly number[]; lvl: number;
  prog: number[][];                       // hợp âm (bán cung so với root), đổi theo vòng lặp
  pad: { type: 'sine' | 'triangle'; vol: number; oct?: number; rise?: boolean };
  step(i: number, t: number, a: GenApi, x: { chord: number[]; phase: number; sd: number }): void; // mỗi nốt móc đơn
}
const GEN: Record<MusicCtx, GenDef> = {
  // Mở đầu: pad u ám La thứ, chuông thưa, ~60 bpm
  'menu': {
    bpm: 60, root: 220, scale: MINOR, lvl: 1,
    prog: [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -2, 2]], pad: { type: 'sine', vol: 0.3 },
    step: (i, t, a, x) => { if (i % 4 === 0 && rnd() < 0.3) a.bell(hz(440, pick(MINOR)), t, 0.25); void x; },
  },
  // Căn cứ ban ngày: Dorian, nốt gảy mềm, ~70 bpm
  'base-day': {
    bpm: 70, root: 146.8, scale: DORIAN, lvl: 1,
    prog: [[0, 3, 7], [5, 9, 12], [0, 3, 7], [-2, 2, 5]], pad: { type: 'triangle', vol: 0.22 },
    step: (i, t, a) => { if (rnd() < 0.5) a.n('triangle', hz(293.6, pick(DORIAN) + (rnd() < 0.3 ? 12 : 0)), t, 0.8, 0.3, 0.012, 0.75); void i; },
  },
  // Căn cứ ban đêm: nhị thứ kéo dài, tim đập chậm (>=150Hz), chuông cao thưa
  'base-night': {
    bpm: 52, root: 220, scale: MINOR, lvl: 1,
    prog: [[0, 1, 7], [-7, -6, 0], [0, 1, 7], [-5, -4, 2]], pad: { type: 'triangle', vol: 0.3 },
    step: (i, t, a, x) => {
      if (i % 2 === 0) { a.thump(190, t, 0.7); a.thump(170, t + x.sd * 0.55, 0.45); }
      if (i % 8 === 4 && rnd() < 0.4) a.bell(hz(880, pick([0, 1, 7, 12])), t, 0.2);
    },
  },
  // Bản đồ: khám phá, rải nốt, quãng năm, trống nhẹ, ~88 bpm
  'map': {
    bpm: 88, root: 146.8, scale: PENT, lvl: 1,
    prog: [[0, 7], [-5, 2], [0, 7], [-2, 5]], pad: { type: 'triangle', vol: 0.2 },
    step: (i, t, a) => {
      if (i % 2 === 0 && rnd() < 0.65) { const s = pick(PENT) + pick([0, 0, 12]); a.n('triangle', hz(293.6, s), t, 0.6, 0.3, 0.012, 0.55); if (rnd() < 0.3) a.n('triangle', hz(293.6, s + 7), t + 0.03, 0.5, 0.15, 0.012, 0.45); }
      if (i % 4 === 0) a.thump(160, t, 0.3);
    },
  },
  // Chiến đấu: dồn dập ~125, bass triangle (>=110Hz) có nhịp, nốt ngắn
  'battle': {
    bpm: 125, root: 110, scale: MINOR, lvl: 1.1,
    prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]], pad: { type: 'triangle', vol: 0.12, oct: 2 },
    step: (i, t, a, x) => {
      const b = [0, 0, 12, 0, 3, 0, 7, 5][i % 8]!;
      a.n('triangle', hz(110, b), t, x.sd * 0.85, 0.55, 0.01, 0.06);
      if (i % 2 === 0) a.thump(170, t, 0.55);
      if (rnd() < 0.45) a.n('triangle', hz(440, pick(MPENT)), t, 0.12, 0.25, 0.01, 0.08);
    },
  },
  // Boss: nặng nề, drone + tritone dâng dần, biên độ lớn hơn nhưng vẫn qua bộ giới hạn
  'boss': {
    bpm: 96, root: 130.8, scale: MINOR, lvl: 1.5,
    prog: [[0, 6], [0, 6], [-2, 4], [0, 6], [1, 7], [0, 6]], pad: { type: 'triangle', vol: 0.4, rise: true },
    step: (i, t, a, x) => {
      if (i % 4 === 0) a.n('triangle', 130.8, t, x.sd * 3.5, 0.45, 0.02, 0.5);
      if (i % 2 === 0) a.thump(160, t, 0.7);
      if (i % 8 === 6 && rnd() < 0.5) a.n('sine', hz(130.8 * 2, pick([0, 1, 6, 7])), t, 0.9, 0.2, 0.02, 0.8);
    },
  },
};

/** Gọi `fn` đúng thời điểm audio `t` (không dùng setTimeout): dao động im lặng kết thúc ở t. */
function atAudio(c: AudioContext, t: number, fn: () => void) {
  const o = c.createOscillator(), z = c.createGain();
  z.gain.value = 0; o.connect(z).connect(c.destination);
  o.onended = () => { o.disconnect(); z.disconnect(); fn(); };
  o.start(); o.stop(Math.max(t, c.currentTime + 0.01));
}

function playGen(def: GenDef, dest: AudioNode): () => void {
  const c = ctx!;
  let stopped = false;
  const n: GenApi['n'] = (type, f, t, dur, vol, atk = 0.02, rel = 0.03) => {
    if (genActive >= MAX_GEN) return;
    const o = c.createOscillator(), g = c.createGain(), v = vol * def.lvl;
    o.type = type; o.frequency.value = f;
    const a = Math.min(atk, dur / 2), r = Math.min(rel, dur - a);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + dur - r);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.02);
    genActive++;
    o.onended = () => { genActive--; o.disconnect(); g.disconnect(); };
  };
  const api: GenApi = {
    n,
    bell: (f, t, vol) => { n('sine', f, t, 3, vol, 0.015, 2.8); n('sine', f * 2.76, t, 1.4, vol * 0.25, 0.015, 1.3); },
    thump: (f, t, vol) => {
      if (genActive >= MAX_GEN) return;
      const o = c.createOscillator(), g = c.createGain(), v = vol * def.lvl;
      o.type = 'sine'; o.frequency.setValueAtTime(f * 1.25, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.linearRampToValueAtTime(0, t + 0.2);
      o.connect(g).connect(dest); o.start(t); o.stop(t + 0.22);
      genActive++;
      o.onended = () => { genActive--; o.disconnect(); g.disconnect(); };
    },
  };
  const sd = 60 / def.bpm / 2;
  const loopSec = 60 + Math.floor(rnd() * 30); // vòng lặp 60–90 giây
  const chordLen = loopSec / def.prog.length;
  const perChord = Math.max(1, Math.round(chordLen / sd));
  let next = c.currentTime + 0.15, i = 0, chord = def.prog[0]!;
  const pump = () => {
    if (stopped) return;
    const horizon = c.currentTime + 2;
    while (next < horizon) {
      const phase = ((i * sd) % loopSec) / loopSec;
      if (i % perChord === 0) {
        chord = def.prog[Math.floor(i / perChord) % def.prog.length]!;
        const len = perChord * sd + 1.6, oct = def.pad.oct ?? 1;
        chord.forEach((s, k) => {
          const rise = def.pad.rise && k === 1 ? 0.35 + 1.1 * phase : 1; // tritone dâng dần
          n(def.pad.type, hz(def.root * oct, s), next, len, def.pad.vol * rise, 1.6, 1.5);
        });
      }
      def.step(i, next, api, { chord, phase, sd });
      next += sd; i++;
    }
    const o = c.createOscillator(), z = c.createGain();
    z.gain.value = 0; o.connect(z).connect(c.destination);
    o.onended = () => { o.disconnect(); z.disconnect(); pump(); };
    o.start(); o.stop(c.currentTime + 0.5);
  };
  pump();
  return () => { stopped = true; };
}

// ───────────── Âm môi trường: chỉ các âm rời rạc ngẫu nhiên (không nhiễu nền) ─────────────
type EnvKey = 'dark' | 'day' | 'night' | 'wild';
/** ev: [âm, giây tối thiểu, giây tối đa giữa hai lần]. */
const ENV: Record<EnvKey, [Sfx, number, number][]> = {
  dark: [['gust', 6, 12]],
  day: [['bird', 3, 8]],
  night: [['cricket', 1.5, 4], ['crackle', 1, 3], ['farRoar', 12, 24]],
  wild: [['gust', 7, 14], ['bird', 8, 18]],
};
const ENV_OF: Record<MusicCtx, EnvKey | null> = { 'menu': 'dark', 'base-day': 'day', 'base-night': 'night', 'map': 'wild', 'battle': null, 'boss': null };
let env: { key: EnvKey; stop: () => void } | null = null;

function syncEnv(key: EnvKey | null) {
  if ((env?.key ?? null) === key) return;
  env?.stop(); env = null;
  if (!key || !ctx || !graph) return;
  const timers = new Set<number>();
  const arm = ([sfx, a, b]: [Sfx, number, number]) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!document.hidden && !adOn) playSfx(sfx, { pan: Math.random() * 1.6 - 0.8 });
      arm([sfx, a, b]);
    }, (a + Math.random() * (b - a)) * 1000);
    timers.add(id);
  };
  ENV[key].forEach(arm);
  env = { key, stop: () => timers.forEach(clearTimeout) };
}

interface Playing { key: MusicCtx; gain: GainNode; stop: () => void }
let playing: Playing | null = null;
let baseCtx: MusicCtx = 'menu';
let overCtx: MusicCtx | null = null;
let musicPaused = 0; // >0 khi nhạc mở đầu đang phát
let token = 0;
const XFADE = 1.8;

/** Đặt ngữ cảnh nhạc. layer 'over' (chiến đấu/boss) đè lên 'base'; truyền null để bỏ đè. */
export function setMusicContext(k: MusicCtx | null, layer: 'base' | 'over' = 'base'): void {
  if (layer === 'base' && k) baseCtx = k; else if (layer === 'over') overCtx = k;
  syncMusic();
}

function syncMusic() {
  const want = musicPaused > 0 || document.hidden || !settings.musicOn ? null : (overCtx ?? baseCtx);
  if (!ctx || !graph) return; // chờ mở khóa
  syncEnv(want ? ENV_OF[want] : null);
  if ((playing?.key ?? null) === want) return;
  const my = ++token;
  const c = ctx, old = playing; playing = null;
  if (old) {
    const t = c.currentTime;
    old.gain.gain.cancelScheduledValues(t); old.gain.gain.setValueAtTime(old.gain.gain.value, t); old.gain.gain.linearRampToValueAtTime(0, t + XFADE);
    atAudio(c, t + XFADE + 0.1, old.stop);
  }
  if (!want) return;
  void loadTrack(want).then((buf) => {
    if (my !== token || !ctx || !graph) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + XFADE);
    gain.connect(buf ? graph.music : graph.gen);
    playing = { key: want, gain, stop: () => {} };
    const stop = buf ? playFile(buf, gain) : playGen(GEN[want], gain);
    playing.stop = () => { stop(); gain.disconnect(); };
  });
}

function playFile(buf: AudioBuffer, dest: AudioNode): () => void {
  const s = ctx!.createBufferSource();
  s.buffer = buf; s.loop = true;
  s.connect(dest); s.start();
  return () => { try { s.stop(); } catch { /* đã dừng */ } };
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
  osc('triangle', 110, lp, 0.22, 0, seconds);
  osc('triangle', 110.5, lp, 0.18, 0, seconds);
  osc('triangle', 164.8, lp, 0.08, 4, seconds - 4);
  const arp = [220, 261.6, 329.6, 261.6, 220, 246.9, 293.7, 246.9]; // Am – Bdim
  for (let i = 0, t = 2; t < seconds - 1.5; i++, t += 0.5) osc('triangle', arp[i % arp.length], master, 0.07, t, 0.6);
  for (let t = 8; t < seconds - 1; t += 1) { osc('sine', 160, master, 0.5, t, 0.18); osc('sine', 150, master, 0.35, t + 0.22, 0.16); }
  osc('triangle', 440, lp, 0.1, seconds - 3.5, 3); // nốt kết
  return () => {
    resume();
    const n = c.currentTime;
    master.gain.cancelScheduledValues(n);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), n);
    master.gain.exponentialRampToValueAtTime(0.0001, n + 0.4);
    nodes.forEach((o) => { try { o.stop(n + 0.5); } catch { /* đã dừng */ } });
  };
}
