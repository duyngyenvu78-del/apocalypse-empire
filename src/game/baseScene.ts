import { BALANCE, BUILDINGS, DEFAULT_SKIN, STRUCT_SKIN, hpScale, rewardScale } from '@/core/balance';
import type { Outfit } from '@/systems/gear';
import type { BuildingId, Enemy, GameState, WeaponDef } from '@/core/types';
import { MACHINES, machineDamage, machineRange } from '@/data/machines';
import type { MachineView } from '@/systems/machines';
import { seededRng, weightedPick } from '@/core/rng';
import { BASE_MONSTERS, type BaseMonsterKind } from '@/data/baseMonsters';
import { CYCLE_SEC, lightAt, upgradeLeftMs } from '@/systems/clock';
import { lookOf, getOutfit, type OutfitDef } from '@/data/characters';
import type { Appearance } from '@/systems/appearance';
import { drawCharacter, type Pose } from './characterRenderer';
import { baseOf, characterOf, DEFAULT_COSMETICS, type BasePalette, type CharacterPalette } from '@/data/cosmetics';
import { computePlayerHit } from '@/systems/combat';
import { panOf, playSfx, rateOf, weaponSfx, type Sfx } from '@/audio/audio';
import type { PlotStatus } from '@/systems/farming';
import * as L from './base-layout';

/** Ảnh nền tĩnh tùy chọn (public/assets/base/base-bg.webp). Thiếu file → null, giữ cảnh vẽ hiện tại. */
let bgBitmap: ImageBitmap | null = null;
let bgTried = false;
let bgVer = 0;
function loadBaseBg() {
  if (bgTried) return;
  bgTried = true;
  fetch(`${import.meta.env.BASE_URL}assets/base/base-bg.webp`)
    .then((r) => (r.ok && /image/.test(r.headers.get('content-type') ?? '') ? r.blob() : Promise.reject(new Error('no bg'))))
    .then((b) => createImageBitmap(b))
    .then((bm) => { bgBitmap = bm; bgVer++; })
    .catch(() => {});
}
const DEBUG_LAYOUT = typeof location !== 'undefined' && new URLSearchParams(location.search).get('debug') === 'layout';

/** Texture lặp nạp lười từ public/assets/textures/. Thiếu file → trả null, cảnh giữ nguyên hình vẽ cũ. */
const TEX_NAMES = ['paving', 'grass', 'dirt', 'wall', 'wood', 'steel'] as const;
type TexName = (typeof TEX_NAMES)[number];
const texImg = new Map<TexName, HTMLImageElement | null>();
let texVer = 0;
function texture(n: TexName): HTMLImageElement | null {
  if (!texImg.has(n)) {
    texImg.set(n, null);
    const im = new Image();
    im.onload = () => { if (im.naturalWidth > 0) { texImg.set(n, im); texVer++; } };
    im.src = `${import.meta.env.BASE_URL}assets/textures/${n}.jpg`;
  }
  return texImg.get(n) ?? null;
}
const patCache = new Map<string, CanvasPattern>();
/** Pattern lặp, co về `size` đơn vị thế giới. */
function pattern(c: CanvasRenderingContext2D, n: TexName, size: number): CanvasPattern | null {
  const im = texture(n);
  if (!im) return null;
  const key = `${n}|${size}`;
  let p = patCache.get(key);
  if (!p) { const np = c.createPattern(im, 'repeat'); if (!np) return null; p = np; p.setTransform(new DOMMatrix().scale(size / im.naturalWidth)); patCache.set(key, p); }
  return p;
}
/** Phủ texture lên hình chữ nhật bằng chế độ trộn (giữ màu/ánh sáng gốc, thêm vân bề mặt). */
function texRect(c: CanvasRenderingContext2D, n: TexName, size: number, x: number, y: number, w: number, h: number, alpha: number, mode: GlobalCompositeOperation = 'overlay') {
  const p = pattern(c, n, size);
  if (!p) return;
  c.save(); c.globalCompositeOperation = mode; c.globalAlpha = alpha; c.fillStyle = p; c.fillRect(x, y, w, h); c.restore();
}

type Mode = 'wander' | 'approach' | 'idle';

interface Zombie {
  kind: BaseMonsterKind;
  x: number; y: number; tx: number; ty: number;
  hp: number; maxHp: number; shownHp: number;
  mode: Mode; wait: number; claw: boolean; clawT: number;
  phase: number; dir: 1 | -1; flash: number; red: boolean; kx: number;
  dying: number; // >0: đang mờ dần
  /** Quái ban đêm: chỉ là hình minh họa của đàn quái mô phỏng ở stepClock (không tự chết). */
  night: boolean;
  /** Hướng tấn công của quái đêm: 0 trên, 1 phải, 2 dưới, 3 trái. */
  side: number;
  /** Thưởng hiện trên đầu (quái ban ngày). */
  reward: { kind: string; icon: string; amount: number } | null;
  /** Đã trả năng lượng cho con này. */
  paid: boolean;
}
interface Slash { x: number; y: number; ang: number; ttl: number; crit: boolean }
interface Tracer { x0: number; y0: number; x1: number; y1: number; ttl: number }
interface Beam { kind: 'bolt' | 'flame' | 'spikes'; x0: number; y0: number; x1: number; y1: number; r: number; ttl: number; max: number }
interface Fx { x: number; y: number; vx: number; vy: number; ttl: number; max: number; smoke: boolean; col: string }
interface Floater { x: number; y: number; text: string; color: string; size: number; ttl: number }

/** Vị trí 12 ô máy quanh rào (tỉ lệ trên cạnh rào); ô giữa mỗi cạnh lần lượt là 1, 4, 7, 10. */

const MIN_W = 360;
const MIN_H = 320;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Trộn hai màu #rrggbb (k = 0 → a, 1 → b). */
function mixHex(a: string, b: string, k: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * Math.max(0, Math.min(1, k))).toString(16).padStart(2, '0');
  return `#${c(0)}${c(1)}${c(2)}`;
}
/** Mức ánh hoàng hôn/bình minh: cao nhất khi độ sáng ở giữa. */
const glowAmt = (n: number): number => Math.max(0, 1 - Math.abs(n - 0.5) * 2) ** 1.5;

/** Cảnh căn cứ 2D: toàn bộ trạng thái + vẽ, không phụ thuộc React. Đơn vị thế giới ≥ 360×320. */
/** Cổng căn cứ mở ra ngoài rào: nhân vật có thể đi ra tới đây. */

export class BaseScene {
  W = MIN_W; H = MIN_H; scale = 1; dpr = 1;
  plots: PlotStatus[] = [];
  weapon!: WeaponDef;
  /** Đồ đang mặc (màu/phụ kiện trên nhân vật) và tốc độ chạy cộng thêm từ giày. */
  outfit: Outfit | null = null;
  /** Ngoại hình dùng chung (giới tính, tóc, trang bị) – cùng nguồn với Hồ sơ/Túi đồ. */
  hero: Appearance | null = null;
  /** Hiệu ứng Bộ đồ Sử thi (thuần thẩm mỹ): hào quang, dấu chân, hiệu ứng hạ gục. */
  ofx: OutfitDef['fx'] | null = null;
  private puffs: { x: number; y: number; vx: number; vy: number; ttl: number; max: number; rgb: string; shape: OutfitDef['fx']['shape'] }[] = [];
  private lastPuff = 0;
  moveBonus = 0;
  /** Máy móc + ngày được React đẩy vào mỗi lần render. */
  machines: MachineView[] = [];
  /** Các ô đã mở. */
  open: number[] = [];
  /** Công trình căn cứ (cấp + hàng đợi) và callback khi chạm vào một công trình. */
  buildings: GameState['buildings'] = { levels: {}, queue: null, struct: {} };
  onBuilding: ((id: BuildingId) => void) | null = null;
  day = 1;
  /** Quái đang sống mỗi hướng ban đêm; dự báo [trên, phải, dưới, trái] trước khi tối (null = không hiện). */
  nightBy: number[] = [0, 0, 0, 0];
  forecast: number[] | null = null;
  /** Đồng hồ ngày-đêm: mốc từ store (mỗi giây) + thời gian đã trôi kể từ đó, để trời đổi màu mượt. */
  private clockBase = 0; private clockAcc = 0;
  /** Số quái đang tấn công (mô phỏng ở store) và máu rào. */
  nightActive = 0; attacking = false;
  /** Máu từng cạnh rào [trên, phải, dưới, trái] và máu tối đa của một cạnh. */
  fenceSides: number[] = [1, 1, 1, 1]; sideMax = 1;
  /** Báo React khi nhân vật tới gần cạnh rào hỏng / luống cây chín (để hiện nút nhanh). */
  onNear: ((n: { side: number | null; plot: number | null }) => void) | null = null;
  onKill: ((r: { kind: string; amount: number }) => void) | null = null;
  onEngage: (() => boolean) | null = null;
  onNightHit: ((dmg: number, side: number) => void) | null = null;
  private sky: { stars: [number, number, number][] } = { stars: [] };
  private dark: HTMLCanvasElement | null = null;
  onSlot: ((slot: number) => void) | null = null;
  /** Ô đang chọn (hiện vòng tầm bắn) + callback để UI hiện thông tin máy. */
  selSlot: number | null = null;
  /** Mục tiêu người mới: nhấp nháy các ô đã mở còn trống. */
  guideSlot = false;
  onSelect: ((slot: number | null) => void) | null = null;
  private firedAt = new Map<string, number>();
  private sfxAt: Record<string, number> = {}; private lastStep = 0; private prevSides: number[] = [];
  private mcd = new Map<string, number>();
  private pending: Record<string, number> = {};
  private beams: Beam[] = [];
  private look: { charId: string; baseId: string; char: CharacterPalette; base: BasePalette } = {
    charId: DEFAULT_COSMETICS.character, baseId: DEFAULT_COSMETICS.base, char: characterOf(DEFAULT_COSMETICS.character), base: baseOf(DEFAULT_COSMETICS.base),
  };
  private zs: Zombie[] = [];
  private slashes: Slash[] = [];
  private tracers: Tracer[] = [];
  private floaters: Floater[] = [];
  private t = 0;
  private shake = 0;
  private sideShake = [0, 0, 0, 0];
  private skinKey = '';
  /** Cấp + skin Tường rào / Nhà ở (chỉ ảnh hưởng hình vẽ). */
  fenceLv = 1; houseLv = 1; private fenceSkin: string = DEFAULT_SKIN.fence; private houseSkin: string = DEFAULT_SKIN.house;
  private fx: Fx[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  private respawn = 0;
  private swing = 0;
  private cooldown = 0;
  private faceX: 1 | -1 = 1;
  /** Nhân vật chính: vị trí, đích đang chạy tới, việc phải làm khi tới, hoạt ảnh. */
  private px = 0; private py = 0; private pInit = false;
  private path: [number, number] | null = null;
  private chase: Zombie | null = null;
  private faceS = 1; private walk = 0; private moving = false; private work = 0; private stuck = 0;
  private kx = 0; private ky = 0;
  /** Vận tốc hiện tại (gia tốc/giảm tốc mượt), điểm trung gian né vật cản và dấu chỉ điểm đích. */
  private pvx = 0; private pvy = 0; private wps: [number, number][] = []; private replans = 0;
  private mark: { x: number; y: number; t0: number } | null = null;
  private obst: [number, number, number, number][] = [];
  private near: { side: number | null; plot: number | null } = { side: null, plot: null };
  private bg: HTMLCanvasElement | null = null;
  private fx0 = 0; private fx1 = 0; private fy0 = 0; private fy1 = 0; private hy = 0;

  private cssW = 0; private cssH = 0;
  /** Camera (đơn vị thế giới, góc trái-trên vùng nhìn) và bản vẽ nền đã dựng cho bgBitmap nào. */
  private camX = 0; private camY = 0; private bgSeen = 0; private mist: { x: number; y: number; s: number; v: number; a: number }[] = []; private embers: { x: number; y: number; vx: number; vy: number; ttl: number; max: number }[] = [];
  private texSeen = 0;
  private dust: { x: number; y: number; s: number; p: number }[] = [];

  /** Áp skin nhân vật/căn cứ đang mặc; chỉ vẽ lại nền khi skin căn cứ đổi. */
  setLook(charId: string, baseId: string, fenceSkin: string = DEFAULT_SKIN.fence, houseSkin: string = DEFAULT_SKIN.house, outfitId = '') {
    this.ofx = getOutfit(outfitId)?.fx ?? null;
    this.fenceSkin = fenceSkin; this.houseSkin = houseSkin;
    const key = `${baseId}|${fenceSkin}|${houseSkin}`;
    if (key !== this.skinKey) {
      this.skinKey = key;
      const f = STRUCT_SKIN[fenceSkin], h = STRUCT_SKIN[houseSkin], b = baseOf(baseId);
      this.look.baseId = ''; // buộc dựng lại nền
      this.look.base = {
        ...b,
        ...(f?.c[0] ? { fence: f.c[0], fenceTop: f.c[1], post: f.c[2] } : {}),
        ...(h?.c[0] ? { tent: h.c[0], tentDoor: h.c[1] } : {}),
      };
    }
    if (`${charId}|${outfitId}` !== this.look.charId) this.look.char = lookOf(charId, outfitId);
    this.look.charId = `${charId}|${outfitId}`;
    if (baseId !== this.look.baseId) {
      this.look.baseId = baseId;
      if (this.bg) this.buildBackground();
    }
  }

  private buildBackground() {
    // Lớp đệm theo hệ thế giới (độ phân giải theo màn hình, tối đa 2.5 px/đơn vị) → vẽ mỗi khung chỉ một drawImage.
    const res = Math.min(2.5, this.dpr * this.scale);
    this.bg = document.createElement('canvas');
    this.bg.width = Math.max(1, Math.round(this.W * res));
    this.bg.height = Math.max(1, Math.round(this.H * res));
    const c = this.bg.getContext('2d')!;
    if (bgBitmap) { c.drawImage(bgBitmap, 0, 0, this.bg.width, this.bg.height); this.bgSeen = bgVer; return; }
    c.setTransform(res, 0, 0, res, 0, 0);
    this.drawBackground(c);
  }

  resize(cssW: number, cssH: number, dpr: number) {
    loadBaseBg();
    this.dpr = Math.min(dpr, 2);
    dpr = this.dpr;
    // Thế giới cố định; phủ kín khung (cover, không mảng đen). Điện thoại phóng thêm, camera bám nhân vật.
    const phone = Math.min(cssW, cssH) <= L.CAMERA.phoneMaxShort;
    this.scale = Math.max(cssW / L.WORLD_W, cssH / L.WORLD_H) * (phone ? L.CAMERA.phoneZoom : 1);
    this.W = L.WORLD_W; this.H = L.WORLD_H;
    this.hy = this.H * L.HORIZON;
    this.fx0 = this.W * L.YARD.x0; this.fx1 = this.W * L.YARD.x1;
    this.fy0 = this.H * L.YARD.y0; this.fy1 = this.H * L.YARD.y1;
    this.cssW = cssW; this.cssH = cssH;
    const nr = (r: L.NRect): [number, number, number, number] => [r[0] * this.W, r[1] * this.H, r[2] * this.W, r[3] * this.H];
    this.obst = L.OBSTACLES.map(nr);
    if (!this.pInit) { this.pInit = true; this.px = L.SPAWN[0] * this.W; this.py = L.SPAWN[1] * this.H; }
    [this.px, this.py] = this.clampYard(this.px, this.py);
    this.camX = this.px - cssW / this.scale / 2; this.camY = this.py - cssH / this.scale / 2; this.clampCam();
    this.path = null; this.chase = null; this.wps = []; this.mark = null; this.pvx = this.pvy = 0;
    this.buildBackground();
    this.dark = document.createElement('canvas');
    this.dark.width = Math.max(1, Math.round(cssW * dpr)); this.dark.height = Math.max(1, Math.round(cssH * dpr));
    const sr = seededRng(11);
    this.sky.stars = Array.from({ length: 45 }, () => [sr() * this.W, sr() * this.hy * 0.85, sr()] as [number, number, number]);
    if (this.zs.length === 0 && !this.isNight) for (let i = 0; i < 2; i++) this.spawn();
    for (const z of this.zs) { z.x = Math.min(this.W - 10, z.x); z.y = Math.min(this.H - 6, Math.max(this.hy + 10, z.y)); }
  }

  private clampCam() {
    const vw = this.cssW / this.scale, vh = this.cssH / this.scale;
    this.camX = Math.max(0, Math.min(Math.max(0, this.W - vw), this.camX));
    this.camY = Math.max(0, Math.min(Math.max(0, this.H - vh), this.camY));
  }
  private followCam(dt: number) {
    const vw = this.cssW / this.scale, vh = this.cssH / this.scale, k = Math.min(1, dt * L.CAMERA.follow);
    this.camX += (this.px - vw / 2 - this.camX) * k; this.camY += (this.py - vh * 0.55 - this.camY) * k;
    this.clampCam();
  }

  /* ---------------- Logic ---------------- */

  /** Mốc thời gian chu kỳ (giây) do store báo; giữa hai lần báo tự chạy tiếp. */
  setClock(t: number) { this.clockBase = t; this.clockAcc = 0; }
  get cycleT(): number { return Math.min(this.clockBase + this.clockAcc, CYCLE_SEC - 0.01); }
  /** 0 ban ngày … 1 đêm sâu. */
  get nightAmt(): number { return Math.max(0, Math.min(1, 1 - (lightAt(this.cycleT) - 0.12) / 0.88)); }
  /** Sprite gradient tròn vẽ sẵn (64px), dùng lại cho mọi vầng sáng/lỗ sáng — không tạo gradient mỗi khung hình. */
  private sprite(key: string, make: () => [string, number]): HTMLCanvasElement {
    let c = this.sprites.get(key);
    if (c) return c;
    const [rgb, a] = make();
    c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(0.55, `rgba(${rgb},${a * 0.55})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.sprites.set(key, c);
    return c;
  }
  get isNight(): boolean { return this.cycleT >= BALANCE.cycle.daySec; }

  private spawn(night = false, nside = 0) {
    const kind = weightedPick(Math.random, BASE_MONSTERS, (m) => m.weight);
    const dm = BALANCE.dayMonsters;
    const rw = night ? null : weightedPick(Math.random, [...dm.rewards], (r) => r.weight);
    const side = night ? [2, 1, 3, 0][nside] : Math.floor(Math.random() * 4); // 0 trái, 1 phải, 2 trên, 3 dưới
    const x = side === 0 ? -10 : side === 1 ? this.W + 10 : rnd(20, this.W - 20);
    const y = side === 2 ? this.hy + 8 : side === 3 ? this.H + 4 : rnd(this.hy + 20, this.H - 10);
    const z: Zombie = {
      kind, x: Math.min(this.W + 10, Math.max(-10, x)), y: Math.min(this.H + 4, y), tx: 0, ty: 0,
      hp: Math.round(kind.hp * hpScale(this.day)), maxHp: Math.round(kind.hp * hpScale(this.day)), shownHp: Math.round(kind.hp * hpScale(this.day)), mode: 'wander', wait: 0, claw: false, clawT: 0,
      phase: Math.random() * 6, dir: 1, flash: 0, red: false, kx: 0, dying: 0,
      night, side: nside, paid: false,
      reward: rw ? { kind: rw.kind, icon: rw.icon, amount: rw.kind === 'gold' ? Math.round(rw.amount * rewardScale(this.day)) : rw.amount } : null,
    };
    if (night) { z.hp = z.maxHp = z.shownHp = 1e6; }
    this.pickTarget(z, night);
    if (night) this.aimAtSide(z);
    this.zs.push(z);
  }

  /** Quái đêm đi thẳng tới cạnh rào của hướng mình. */
  private aimAtSide(z: Zombie) {
    const { fx0, fx1, fy0, fy1 } = this, s = z.side;
    z.tx = s === 0 ? rnd(fx0, fx1) : s === 1 ? fx1 + 12 : s === 2 ? rnd(fx0, fx1) : fx0 - 12;
    z.ty = s === 0 ? fy0 - 10 : s === 1 ? rnd(fy0, fy1) : s === 2 ? fy1 + 12 : rnd(fy0, fy1);
    z.mode = 'approach';
  }

  private inFence(x: number, y: number, m: number) {
    return x > this.fx0 - m && x < this.fx1 + m && y > this.fy0 - m && y < this.fy1 + m;
  }

  private pickTarget(z: Zombie, forceApproach = false) {
    if (forceApproach || Math.random() < z.kind.approach) {
      const side = Math.floor(Math.random() * 4);
      const { fx0, fx1, fy0, fy1 } = this;
      z.tx = side === 2 ? fx0 - 12 : side === 3 ? fx1 + 12 : rnd(fx0, fx1);
      z.ty = side === 0 ? fy0 - 10 : side === 1 ? fy1 + 12 : rnd(fy0, fy1);
      z.mode = 'approach';
      return;
    }
    for (let i = 0; i < 12; i++) {
      z.tx = rnd(14, this.W - 14);
      z.ty = rnd(this.hy + 14, this.H - 8);
      if (!this.inFence(z.tx, z.ty, 12)) break;
    }
    z.mode = 'wander';
  }

  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.05);
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 30);
    for (let i = 0; i < 4; i++) {
      this.sideShake[i] = Math.max(0, this.sideShake[i] - dt * 8);
      if ((this.prevSides[i] ?? 0) > 0 && (this.fenceSides[i] ?? 1) <= 0) this.sound('fenceBreak', this.W / 2, 0.5);
      this.prevSides[i] = this.fenceSides[i] ?? 1;
    }
    this.swing = Math.max(0, this.swing - dt * 5);
    this.cooldown -= dt;
    this.clockAcc += dt;
    this.followCam(dt);
    this.updateDynamic(dt);
    const night = this.isNight;

    for (const z of this.zs) {
      // Sang đêm: quái ban ngày biến mất; sang ngày: quái ban đêm rút đi. (Không phát thưởng.)
      if (z.dying <= 0 && z.hp > 0 && z.night !== night) { z.hp = 0; z.dying = 0.6; }
      z.flash = Math.max(0, z.flash - dt * 6);
      z.shownHp += (z.hp - z.shownHp) * Math.min(1, dt * 8);
      z.x += z.kx * dt; z.kx *= Math.max(0, 1 - dt * 10);
      if (z.dying > 0) { z.dying -= dt; continue; }
      if (z.mode === 'idle') {
        z.wait -= dt;
        z.phase += dt * z.kind.gait * 0.2;
        if (z.claw) {
          z.clawT -= dt;
          if (z.clawT <= 0) { z.clawT = 0.7; const sd = z.night ? z.side : this.sideNear(z.x, z.y); this.sideShake[sd] = 2; this.impact(sd, z.x, z.y); this.sound('fenceHit', z.x, 0.25); }
        }
        if (z.night) { z.claw = true; z.wait = 9; continue; } // quái đêm bám rào đập liên tục
        if (z.wait <= 0) { z.claw = false; this.pickTarget(z, z.night); if (z.night) this.aimAtSide(z); }
        continue;
      }
      const dx = z.tx - z.x, dy = z.ty - z.y, d = Math.hypot(dx, dy);
      if (d < 2) {
        z.claw = z.mode === 'approach';
        z.mode = 'idle';
        z.wait = z.claw ? rnd(2, 5) : rnd(0.8, 2.5);
        if (z.night) z.claw = true;
        continue;
      }
      z.phase += dt * z.kind.gait;
      const lurch = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(z.phase * 2));
      const v = z.kind.speed * lurch * dt * (z.night ? BALANCE.night.speedMult : BALANCE.dayMonsters.speedMult);
      z.x += (dx / d) * Math.min(v, d);
      z.y += (dy / d) * Math.min(v, d);
      if (Math.abs(dx) > 1) z.dir = dx > 0 ? 1 : -1;
      this.pushOut(z);
    }
    this.zs = this.zs.filter((z) => z.hp > 0 || z.dying > 0);

    if (night) {
      // Khớp số quái vẽ với đàn quái đang tấn công (mô phỏng ở store, chạy cả khi ở tab khác).
      for (let side = 0; side < 4; side++) {
        const want = Math.min(BALANCE.night.maxVisualPerSide, this.nightBy[side] ?? 0);
        const mine = this.zs.filter((z) => z.night && z.side === side && z.hp > 0 && z.dying <= 0);
        if (mine.length < want) {
          this.respawn += dt;
          if (this.respawn > 0.2) { this.respawn = 0; this.spawn(true, side); }
        } else if (mine.length > want) {
          const gone = mine.reduce((a, b) => (this.distFence(a) <= this.distFence(b) ? a : b));
          gone.hp = 0; gone.dying = 0.6;
          this.floaters.push({ x: gone.x, y: gone.y - 30, text: '☠', color: '#e8ece6', size: 16, ttl: 0.9 });
        }
      }
    } else {
      const dm = BALANCE.dayMonsters;
      const alive = this.zs.filter((z) => z.hp > 0 && !z.night).length;
      const limit = dm.limitBase + Math.min(dm.maxExtra, Math.floor((this.day - 1) / dm.extraEveryDays));
      if (alive < limit) {
        this.respawn += dt;
        if (this.respawn > dm.respawnSec) { this.respawn = 0; this.spawn(); }
      }
    }

    this.updatePlayer(dt);
    this.updateOutfitFx(dt);
    for (const s of this.slashes) s.ttl -= dt;
    for (const f of this.fx) { f.ttl -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += (f.smoke ? -10 : 90) * dt; }
    this.fx = this.fx.filter((f) => f.ttl > 0);
    this.updateMachines(dt);
    for (const b of this.beams) b.ttl -= dt;
    this.beams = this.beams.filter((b) => b.ttl > 0);
    for (const s of this.tracers) s.ttl -= dt;
    for (const f of this.floaters) { f.ttl -= dt; f.y -= 34 * dt; }
    this.slashes = this.slashes.filter((s) => s.ttl > 0);
    this.tracers = this.tracers.filter((s) => s.ttl > 0);
    this.floaters = this.floaters.filter((f) => f.ttl > 0);
  }

  /** Tia lửa (kim loại) / mảnh gỗ + khói bốc lên tại điểm quái đập vào cạnh rào. */
  private impact(side: number, x: number, y: number) {
    if (this.fx.length > 70) return;
    const { fx0, fx1, fy0, fy1 } = this, cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const px = side === 1 ? fx1 : side === 3 ? fx0 : cl(x, fx0, fx1), py = side === 0 ? fy0 - 8 : side === 2 ? fy1 - 6 : cl(y, fy0, fy1) - 8;
    const wood = this.fenceMat().kind === 'wood', cols = wood ? ['#c9a46a', '#8a6a40'] : this.fenceMat().kind === 'tech' ? ['#8ff6ff', '#ffffff'] : ['#ffe27a', '#ffb347'];
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.283, v = rnd(18, 55);
      this.fx.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 25, ttl: rnd(0.25, 0.5), max: 0.5, smoke: false, col: cols[i & 1] });
    }
    this.fx.push({ x: px + rnd(-3, 3), y: py, vx: rnd(-4, 4), vy: -rnd(8, 16), ttl: 0.9, max: 0.9, smoke: true, col: '#9aa0a4' });
  }

  private distFence(z: Zombie): number {
    const dx = Math.max(this.fx0 - z.x, 0, z.x - this.fx1), dy = Math.max(this.fy0 - z.y, 0, z.y - this.fy1);
    return Math.hypot(dx, dy);
  }

  /** Ô 0-11: mỗi cạnh 3 ô (trên, phải, dưới, trái), từ trái sang phải / trên xuống dưới. */
  slotPos(i: number): [number, number] { const p = L.SLOTS[i] ?? L.SLOTS[0]!; return [p[0] * this.W, p[1] * this.H]; }

  /** 10 ô công trình cố định: 5 ô cột trái (spot 0-4), 5 ô cột phải (spot 5-9), nằm ngoài rào. */
  buildingPos(spot: number): [number, number] { const p = L.BUILDING_SPOTS[spot] ?? L.BUILDING_SPOTS[0]!; return [p[0] * this.W, p[1] * this.H]; }

  /** Vẽ công trình: chưa mở = ổ khóa mờ, mở = ô nét đứt, đã xây = đế màu + icon + cấp + hiệu ứng chuyển động riêng. */
  private drawBuildings(ctx: CanvasRenderingContext2D) {
    const t = this.t;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const b of BUILDINGS) {
      const [x, y] = this.buildingPos(b.spot);
      const lv = this.buildings.levels[b.id] ?? 0, q = this.buildings.queue?.id === b.id ? this.buildings.queue : null;
      const unlocked = this.day >= b.unlockDay || lv > 0;
      if (lv === 0 && !q) {
        ctx.fillStyle = unlocked ? '#5fa55a22' : '#0005'; ctx.fillRect(x - 13, y - 13, 26, 26);
        ctx.strokeStyle = unlocked ? '#8fd48a' : '#e8ece633'; ctx.lineWidth = 1.2; ctx.setLineDash(unlocked ? [3, 3] : []);
        ctx.strokeRect(x - 13, y - 13, 26, 26); ctx.setLineDash([]);
        ctx.globalAlpha = unlocked ? 0.75 : 0.5; ctx.font = '13px system-ui'; ctx.fillText(unlocked ? b.icon : '🔒', x, y + 1); ctx.globalAlpha = 1;
        if (!unlocked) { ctx.fillStyle = '#fffc'; ctx.font = '700 6px system-ui'; ctx.fillText(`N${b.unlockDay}`, x, y + 17); }
        continue;
      }
      // hiệu ứng riêng của từng công trình (chỉ khi đã xây)
      if (lv > 0) this.buildingFx(ctx, b.id, x, y, t, lv);
      ctx.fillStyle = b.color; ctx.strokeStyle = '#000a'; ctx.lineWidth = 1.5;
      ctx.fillRect(x - 13, y - 13, 26, 26); ctx.strokeRect(x - 13, y - 13, 26, 26);
      ctx.font = '16px system-ui'; ctx.globalAlpha = lv > 0 ? 1 : 0.5; ctx.fillText(b.icon, x, y + 1); ctx.globalAlpha = 1;
      if (lv > 0) {
        ctx.fillStyle = '#000b'; ctx.fillRect(x - 13, y + 6, 16, 8);
        ctx.fillStyle = '#fff'; ctx.font = '800 8px system-ui'; ctx.fillText(`L${lv}`, x - 5, y + 10.5);
      }
      if (q) {
        const p = Math.max(0, Math.min(1, 1 - upgradeLeftMs(q) / Math.max(1, q.upgradeEndTime - q.startedAt)));
        ctx.strokeStyle = '#ffe678'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
        ctx.font = '11px system-ui'; ctx.fillText('🔨', x + 11, y - 14 + Math.sin(t * 8) * 1.5);
        this.drawUpgradeChip(ctx, x, y - 22, upgradeLeftMs(q));
      }
    }
    // Rào & Nhà đang nâng cấp
    const sj = this.buildings.struct ?? {};
    if (sj.fence) this.drawUpgradeChip(ctx, (this.fx0 + this.fx1) / 2, this.fy0 - 6, upgradeLeftMs(sj.fence));
    if (sj.house) { const [hx, hy] = this.housePos(); this.drawUpgradeChip(ctx, hx, hy - 34, upgradeLeftMs(sj.house)); }
    ctx.textBaseline = 'alphabetic';
  }

  /** Thẻ nhỏ tối bán trong suốt + đồng hồ đếm ngược; mỗi ký tự vẽ trong ô cố định (số tabular, không nhảy khi đổi chữ số). */
  private drawUpgradeChip(ctx: CanvasRenderingContext2D, cx: number, cy: number, leftMs: number) {
    const s = Math.max(0, Math.ceil(leftMs / 1000));
    const txt = s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const cell = 5.2, colon = 3, w = [...txt].reduce((a, c) => a + (c === ':' ? colon : cell), 0), bw = w + 10, bh = 11;
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,14,0.62)'; ctx.beginPath(); ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 8px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let x = cx - w / 2;
    for (const c of txt) { const cw = c === ':' ? colon : cell; ctx.fillText(c, x + cw / 2, cy + 0.5); x += cw; }
    ctx.restore();
  }

  private buildingFx(ctx: CanvasRenderingContext2D, id: BuildingId, x: number, y: number, t: number, lv: number) {
    const wave = (ph: number) => (t * 0.8 + ph) % 1;
    ctx.save();
    switch (id) {
      case 'kitchen': // khói bay lên
        for (let i = 0; i < 3; i++) { const p = wave(i / 3); ctx.fillStyle = `rgba(220,220,220,${0.55 * (1 - p)})`; ctx.beginPath(); ctx.arc(x + Math.sin(p * 6 + i) * 4, y - 16 - p * 20, 3 + p * 4, 0, 6.3); ctx.fill(); }
        break;
      case 'clinic': // vòng xanh y tế
        ctx.strokeStyle = `rgba(90,230,130,${0.7 - 0.5 * wave(0)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 14 + wave(0) * 12, 0, 6.3); ctx.stroke();
        break;
      case 'armory': // tia lửa
        for (let i = 0; i < 4; i++) { const p = wave(i / 4); ctx.fillStyle = `rgba(255,${150 + i * 25},60,${1 - p})`; ctx.fillRect(x + 8 + Math.cos(i * 2) * p * 14, y - 4 - p * 16 + p * p * 14, 2, 2); }
        break;
      case 'generator': { // hồ quang điện
        ctx.strokeStyle = `rgba(255,235,90,${0.5 + 0.4 * Math.sin(t * 25)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 16, y - 16);
        for (let i = 1; i <= 4; i++) ctx.lineTo(x - 16 + i * 8 + Math.sin(t * 30 + i) * 3, y - 16 - 4 + (i % 2) * 8 + Math.cos(t * 28 + i) * 2);
        ctx.stroke(); break;
      }
      case 'purifier': // giọt nước rơi
        for (let i = 0; i < 3; i++) { const p = wave(i / 3); ctx.fillStyle = `rgba(110,200,255,${1 - p})`; ctx.beginPath(); ctx.arc(x - 6 + i * 6, y - 18 + p * 30, 2, 0, 6.3); ctx.fill(); }
        break;
      case 'watchtower': { // chùm sáng quét
        const a = t * 1.6; ctx.fillStyle = 'rgba(255,240,150,.18)'; ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.arc(x, y - 14, 36 + lv * 6, a - 0.25, a + 0.25); ctx.closePath(); ctx.fill(); break;
      }
      case 'greenhouse': // lá bay lên
        for (let i = 0; i < 3; i++) { const p = wave(i / 3); ctx.fillStyle = `rgba(110,220,100,${1 - p})`; ctx.fillRect(x - 8 + i * 8 + Math.sin(p * 5 + i) * 3, y - 14 - p * 18, 3, 3); }
        ctx.fillStyle = 'rgba(110,220,100,.15)'; ctx.fillRect(x - 15, y - 15, 30, 30); break;
      case 'radio': // sóng tín hiệu lan ra
        for (let i = 0; i < 2; i++) { const p = wave(i / 2); ctx.strokeStyle = `rgba(190,130,255,${0.8 * (1 - p)})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y - 6, 8 + p * 22, -2.2, -0.9); ctx.stroke(); }
        break;
      case 'housing': // cửa sổ sáng nhấp nháy
        ctx.fillStyle = `rgba(255,220,120,${0.45 + 0.25 * Math.sin(t * 3)})`; ctx.fillRect(x - 15, y - 15, 30, 30); break;
      case 'storage': // viền vàng lấp lánh theo cấp
        ctx.strokeStyle = `rgba(255,215,90,${0.35 + 0.35 * Math.sin(t * 3 + lv)})`; ctx.lineWidth = 2; ctx.strokeRect(x - 16, y - 16, 32, 32); break;
    }
    ctx.restore();
  }

  /** Lượng tiêu hao từ lần gọi trước (để ghi vào save). */
  takeUsage(): Record<string, number> {
    const u = this.pending; this.pending = {};
    return u;
  }

  private fired(id: string, sfx: Sfx, x = this.W / 2) {
    this.firedAt.set(id, this.t);
    this.sound(sfx, x, 0.1);
  }

  /** Phát âm có pan theo x, giới hạn tần suất theo từng loại âm. */
  private sound(sfx: Sfx, x: number, gap: number, rate = 1) {
    if (this.t - (this.sfxAt[sfx] ?? -9) < gap) return;
    this.sfxAt[sfx] = this.t;
    playSfx(sfx, { pan: panOf(x, this.W), rate });
  }

  private hurt(z: Zombie, dmg: number, color: string) {
    z.flash = 1; z.red = true;
    const cy = z.y - 14 * z.kind.size;
    this.floaters.push({ x: z.x + rnd(-6, 6), y: cy - 12, text: String(dmg), color, size: 12, ttl: 0.7 });
    this.burst(z.x, cy - 10, 'hit', 4);
    if (z.night) return; // quái đêm: sát thương máy móc tính ở stepClock, đây chỉ là hiệu ứng
    z.hp = Math.max(0, z.hp - dmg);
    if (z.hp <= 0) this.slain(z, cy);
  }

  /** Hiệu ứng Bộ đồ Sử thi: hạt bắn ra khi hạ gục/đánh trúng. */
  private burst(x: number, y: number, kind: 'kill' | 'hit', n: number) {
    const f = this.ofx;
    if (!f) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.3, v = rnd(25, 80);
      this.puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, ttl: rnd(0.4, 0.8), max: 0.8, rgb: kind === 'kill' ? f.kill : f.hit, shape: f.shape });
    }
  }

  private updateOutfitFx(dt: number) {
    if (!this.ofx && !this.puffs.length) return;
    if (this.ofx && this.moving && (this.lastPuff -= dt) <= 0) {
      this.lastPuff = 0.1;
      this.puffs.push({ x: this.px - this.faceX * 3 + rnd(-2, 2), y: this.py - 1, vx: rnd(-6, 6), vy: rnd(-12, -2), ttl: 0.7, max: 0.7, rgb: this.ofx.trail, shape: this.ofx.shape });
    }
    for (const p of this.puffs) { p.ttl -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; }
    this.puffs = this.puffs.filter((p) => p.ttl > 0);
  }

  private drawOutfitFx(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const f = this.ofx;
    if (f) {
      const r = 20 + Math.sin(this.t * 3) * 2, g = ctx.createRadialGradient(x, y - 10, 2, x, y - 10, r);
      g.addColorStop(0, `rgba(${f.aura},.38)`); g.addColorStop(1, `rgba(${f.aura},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 10, r, 0, 6.3); ctx.fill();
    }
    for (const p of this.puffs) {
      const a = Math.max(0, p.ttl / p.max), s = p.shape;
      ctx.fillStyle = ctx.strokeStyle = `rgba(${p.rgb},${a})`;
      if (s === 'ring') { ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(p.x, p.y, 2 + (1 - a) * 4, 0, 6.3); ctx.stroke(); }
      else if (s === 'flake') { ctx.fillRect(p.x - 1.5, p.y - 0.4, 3, 0.8); ctx.fillRect(p.x - 0.4, p.y - 1.5, 0.8, 3); }
      else if (s === 'spark') { ctx.fillRect(p.x - 1, p.y - 1, 2, 2); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, 1.6 * a + 0.6, 0, 6.3); ctx.fill(); }
    }
  }

  /** Hạ một con quái ban ngày: mờ dần + phát thưởng trên đầu nó. */
  private slain(z: Zombie, cy: number) {
    z.dying = 0.6;
    this.burst(z.x, cy - 8, 'kill', 14);
    this.sound('mDie', z.x, 0.08, rateOf(z.kind.id));
    this.floaters.push({ x: z.x, y: cy - 26, text: '☠', color: '#e8ece6', size: 16, ttl: 0.9 });
    if (z.reward) {
      this.floaters.push({ x: z.x, y: cy - 42, text: `+${z.reward.amount} ${z.reward.icon}`, color: '#ffe678', size: 14, ttl: 1.2 });
      this.onKill?.(z.reward);
    }
  }

  /** Máy tự nhắm & tấn công; một logic chung cho mọi loại (khác nhau ở cấu hình MACHINES). */
  private updateMachines(dt: number) {
    const night = this.isNight;
    const live = this.zs.filter((z) => z.hp > 0 && z.dying <= 0 && z.night === night);
    const anyPowered = this.machines.some((v) => v.powered);
    for (const v of this.machines) {
      const { m, status } = v;
      const d = MACHINES[m.kind];
      const left = (this.mcd.get(m.id) ?? 0) - dt;
      this.mcd.set(m.id, left);
      if (status !== 'ok' || left > 0) continue;
      const sup = d.supply;
      const [mx, my] = this.slotPos(m.slot);
      if (d.fx === 'power') {
        if (anyPowered && !night) { this.pending[m.id] = (this.pending[m.id] ?? 0) + 1; } // ban đêm tiêu hao tính ở stepClock
        this.mcd.set(m.id, d.interval);
        continue;
      }
      if (sup && m.supply - (night ? 0 : this.pending[m.id] ?? 0) < 1) continue;
      const range = machineRange(d, m.level);
      const inRange = live.filter((z) => Math.hypot(z.x - mx, z.y - 8 - my) <= range && z.hp > 0);
      if (!inRange.length) continue;
      const dmg = machineDamage(d, m.level);
      this.mcd.set(m.id, d.interval);
      if (sup && !night) this.pending[m.id] = (this.pending[m.id] ?? 0) + 1;
      if (d.fx === 'spikes') {
        for (const z of inRange) this.hurt(z, dmg, '#c9ced6');
        this.fired(m.id, 'mSpikes', mx);
        this.beams.push({ kind: 'spikes', x0: mx, y0: my, x1: mx, y1: my, r: range, ttl: 0.25, max: 0.25 });
        continue;
      }
      // Ưu tiên quái đang đập rào, sau đó quái gần nhất.
      const pool = inRange.some((z) => z.claw) ? inRange.filter((z) => z.claw) : inRange;
      const t = pool.reduce((a, b) => (Math.hypot(a.x - mx, a.y - my) <= Math.hypot(b.x - mx, b.y - my) ? a : b));
      const ty = t.y - 14 * t.kind.size;
      if (d.fx === 'flame') {
        for (const z of inRange) if (z === t || Math.hypot(z.x - t.x, z.y - t.y) < 24) this.hurt(z, dmg, '#ff9a3c');
      } else this.hurt(t, dmg, '#ffe9a0');
      this.fired(m.id, d.fx === 'flame' ? 'mFlame' : 'mTower', t.x);
      this.beams.push({ kind: d.fx === 'flame' ? 'flame' : 'bolt', x0: mx, y0: my - 6, x1: t.x, y1: ty, r: 0, ttl: d.fx === 'flame' ? 0.35 : 0.16, max: d.fx === 'flame' ? 0.35 : 0.16 });
    }
  }

  private pushOut(z: Zombie) {
    const m = 6;
    const { fx0, fx1, fy0, fy1 } = this;
    if (!this.inFence(z.x, z.y, m)) return;
    const l = z.x - (fx0 - m), r = fx1 + m - z.x, t = z.y - (fy0 - m), b = fy1 + m - z.y;
    const mn = Math.min(l, r, t, b);
    if (mn === l) z.x = fx0 - m; else if (mn === r) z.x = fx1 + m;
    else if (mn === t) z.y = fy0 - m; else z.y = fy1 + m;
  }

  /* ---------------- Nhân vật chính ---------------- */

  /** Hướng đi từ bàn phím (-1..1); (0,0) = thả phím. */
  setMove(x: number, y: number) { this.kx = x; this.ky = y; }

  /** Cúi làm việc (sửa rào / thu hoạch). */
  private workKind: 'repair' | 'harvest' = 'repair';
  startWork(kind: 'repair' | 'harvest' = 'repair') { this.workKind = kind; this.work = BALANCE.player.workSec; this.path = null; this.chase = null; this.wps = []; this.mark = null; this.moving = false; }

  /** Điểm cạnh rào `i` (0 trên, 1 phải, 2 dưới, 3 trái) gần (x, y) nhất. */
  private sidePoint(i: number, x: number, y: number): [number, number] {
    const { fx0, fx1, fy0, fy1 } = this, k = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    return i === 0 ? [k(x, fx0, fx1), fy0 - 6] : i === 2 ? [k(x, fx0, fx1), fy1 - 5] : i === 1 ? [fx1, k(y, fy0 - 6, fy1 - 5)] : [fx0, k(y, fy0 - 6, fy1 - 5)];
  }
  private distSide(i: number, x: number, y: number): number {
    const [qx, qy] = this.sidePoint(i, x, y);
    return Math.hypot(x - qx, y - qy);
  }
  private sideNear(x: number, y: number): number {
    let b = 0;
    for (let i = 1; i < 4; i++) if (this.distSide(i, x, y) < this.distSide(b, x, y)) b = i;
    return b;
  }
  private sideHurt(i: number): boolean { return this.sideMax - (this.fenceSides[i] ?? this.sideMax) >= 1; }

  /** Vị trí đứng được: trong sân, không đè lên lều/lửa trại. */
  private blocked(x: number, y: number): boolean {
    const r = BALANCE.player.radius, gate = Math.abs(x - L.GATE.x * this.W) < L.GATE.halfW * this.W;
    if (x < this.fx0 + 8 || x > this.fx1 - 8 || y < this.fy0 + 6 || y > this.fy1 + (gate ? L.GATE.out * this.H : -4)) return true;
    return this.obst.some(([a, b, c, d]) => x > a - r && x < c + r && y > b - r * 0.6 && y < d + r * 0.6);
  }
  /** Điểm đứng được gần (x, y) nhất. */
  private clampYard(x: number, y: number): [number, number] {
    x = Math.max(this.fx0 + 8, Math.min(this.fx1 - 8, x));
    y = Math.max(this.fy0 + 6, Math.min(this.fy1 + (Math.abs(x - L.GATE.x * this.W) < L.GATE.halfW * this.W ? L.GATE.out * this.H : -4), y));
    const r = BALANCE.player.radius;
    for (const [a, b, c, d] of this.obst) {
      if (!(x > a - r && x < c + r && y > b - r * 0.6 && y < d + r * 0.6)) continue;
      const dl = x - (a - r), dr = c + r - x, dt = y - (b - r * 0.6), db = d + r * 0.6 - y, m = Math.min(dl, dr, dt, db);
      if (m === dl) x = a - r; else if (m === dr) x = c + r; else if (m === dt) y = b - r * 0.6; else y = d + r * 0.6;
    }
    return [x, y];
  }

  /** Ô luống cây `i` (góc trái-trên + cạnh), dùng chung cho vẽ và bấm. */
  private plotRect(i: number): [number, number, number] {
    const { fx0, fx1, fy0, fy1 } = this, w = fx1 - fx0, h = fy1 - fy0, { cols, topFrac, maxSize, gap } = L.FARM, rows = Math.max(1, Math.ceil(this.plots.length / cols));
    const areaTop = fy0 + h * topFrac, areaH = fy1 - 8 - areaTop;
    const size = Math.min(maxSize, areaH / rows - gap, w / cols - 8);
    const gx = fx0 + w / 2 - (cols * (size + gap)) / 2;
    return [gx + (i % cols) * (size + gap) + 2, areaTop + Math.floor(i / cols) * (size + gap), size];
  }

  private updatePlayer(dt: number) {
    const P = BALANCE.player;
    this.work = Math.max(0, this.work - dt);
    let vx = 0, vy = 0;
    let arrive = 1;
    if (this.kx || this.ky) {
      this.path = null; this.chase = null; this.wps = []; this.mark = null;
      const l = Math.hypot(this.kx, this.ky); vx = this.kx / l; vy = this.ky / l;
    } else {
      const z = this.chase;
      if (z && (z.hp <= 0 || z.dying > 0)) this.chase = null;
      else if (z) {
        if (Math.hypot(z.x - this.px, z.y - this.py) <= P.meleeReach) {
          this.path = null; this.wps = []; this.faceX = z.x < this.px ? -1 : 1;
          if (this.cooldown <= 0) { this.chase = null; this.attack(z); }
        } else { this.path = this.clampYard(z.x, z.y); this.wps = []; }
      }
      if (this.path && !this.work) {
        let tgt = this.wps[0] ?? this.path;
        if (this.wps.length && Math.hypot(tgt[0] - this.px, tgt[1] - this.py) < 4) { this.wps.shift(); tgt = this.wps[0] ?? this.path; }
        const dx = tgt[0] - this.px, dy = tgt[1] - this.py, d = Math.hypot(dx, dy);
        if (!this.wps.length && d < 2) { this.path = null; this.chase = null; this.mark = null; } // tới đích
        else { vx = dx / d; vy = dy / d; if (!this.wps.length) arrive = Math.max(0.25, Math.min(1, d / 18)); }
      }
    }
    this.faceS += (this.faceX - this.faceS) * Math.min(1, dt * 14);
    this.moving = false;
    // Gia tốc / giảm tốc mượt: tiến tới vận tốc mong muốn, thả phím thì trượt dừng dần.
    const maxV = P.speed * (1 + this.moveBonus), working = this.work > 0, want = !working && (vx || vy);
    const k = 1 - Math.exp(-dt * (want ? 10 : 14));
    this.pvx += ((want ? vx * maxV * arrive : 0) - this.pvx) * k;
    this.pvy += ((want ? vy * maxV * arrive : 0) - this.pvy) * k;
    const spd = Math.hypot(this.pvx, this.pvy);
    if (spd > 3) {
      const sx = this.pvx * dt, sy = this.pvy * dt, step = spd * dt;
      let mx = this.px, my = this.py;
      // Trượt dọc vật cản: thử từng trục, nếu kẹt một trục thì giữ chuyển động theo trục còn lại.
      if (!this.blocked(this.px + sx, this.py)) mx = this.px + sx; else this.pvx *= 0.2;
      if (!this.blocked(mx, this.py + sy)) my = this.py + sy; else this.pvy *= 0.2;
      const moved = Math.hypot(mx - this.px, my - this.py);
      this.px = mx; this.py = my;
      if (moved > step * 0.3) { this.moving = true; this.stuck = 0; }
      else if (this.path && (this.stuck += dt) > 0.3) { // kẹt vật cản: lập lại lộ trình né, thất bại nhiều lần thì bỏ
        this.stuck = 0;
        if (this.replans++ < 2 && !this.chase) this.wps = this.planRoute(this.path[0], this.path[1]); else { this.path = null; this.chase = null; this.wps = []; this.mark = null; }
      }
      if (Math.abs(this.pvx) > 8) this.faceX = this.pvx > 0 ? 1 : -1;
      this.walk += dt * 11 * Math.min(1, spd / maxV + 0.2);
      const st = Math.floor(this.walk / Math.PI);
      if (st !== this.lastStep) { this.lastStep = st; if (this.moving) this.sound('step', this.px, 0.15); }
    }
    // Gần cạnh rào hỏng / luống cây chín → hiện nút nhanh.
    let side: number | null = null, plot: number | null = null, bs: number = P.interactRange, bp: number = P.interactRange;
    for (let i = 0; i < 4; i++) { const d = this.distSide(i, this.px, this.py); if (this.sideHurt(i) && d <= bs) { bs = d; side = i; } }
    this.plots.forEach((st, i) => {
      if (st !== 'ready') return;
      const [x, y, sz] = this.plotRect(i), d = Math.hypot(x + sz / 2 - this.px, y + sz / 2 - this.py);
      if (d <= bp) { bp = d; plot = i; }
    });
    if (side !== this.near.side || plot !== this.near.plot) { this.near = { side, plot }; this.onNear?.(this.near); }
  }

  /** Bấm vào cảnh (toạ độ CSS px trong canvas). Ưu tiên: ô máy/công trình > luống chín > quái > cạnh rào hỏng > mặt đất. */
  pointerDown(cssX: number, cssY: number): boolean {
    const x = cssX / this.scale + this.camX, y = cssY / this.scale + this.camY;
    for (const v of this.machines) {
      const [sx, sy] = this.slotPos(v.m.slot);
      if (Math.hypot(x - sx, y - sy) <= 16) { this.select(v.m.slot); return true; }
    }
    for (let i = 0; i < BALANCE.machines.slotsMax; i++) {
      const [sx, sy] = this.slotPos(i);
      if (Math.hypot(x - sx, y - sy) <= 16 && !this.machines.some((v) => v.m.slot === i)) { this.select(i); this.onSlot?.(i); return true; }
    }
    for (const b of BUILDINGS) {
      const [bx, by] = this.buildingPos(b.spot);
      if (Math.hypot(x - bx, y - by) <= 18) { this.onBuilding?.(b.id); return true; }
    }
    this.select(null);
    for (let i = 0; i < this.plots.length; i++) {
      const [px, py, sz] = this.plotRect(i);
      if (this.plots[i] === 'ready' && x >= px - 4 && x <= px + sz + 4 && y >= py - 4 && y <= py + sz + 4) { this.goTo(px + sz / 2, py + sz / 2); return true; }
    }
    let best: Zombie | null = null;
    for (const z of this.zs) {
      if (z.hp <= 0 || z.dying > 0) continue;
      const s = z.kind.size, pad = 8;
      if (Math.abs(x - z.x) <= 12 * s + pad && y >= z.y - 34 * s - pad && y <= z.y + 4 + pad && (!best || z.y > best.y)) best = z;
    }
    if (best) {
      this.work = 0;
      if (this.weapon.type === 'gun') { this.faceX = best.x < this.px ? -1 : 1; if (this.cooldown <= 0) this.attack(best); }
      else { this.chase = best; this.path = this.clampYard(best.x, best.y); }
      return true;
    }
    let bi = -1, bd = 14;
    for (let i = 0; i < 4; i++) { const d = this.distSide(i, x, y); if (this.sideHurt(i) && d <= bd) { bd = d; bi = i; } }
    if (bi >= 0) { const [qx, qy] = this.sidePoint(bi, x, y); this.goTo(qx, qy); return true; }
    this.goTo(x, y);
    return false;
  }

  private goTo(x: number, y: number) {
    if (this.work > 0) return;
    this.chase = null;
    this.path = this.clampYard(x, y);
    this.wps = this.planRoute(this.path[0], this.path[1]);
    this.mark = { x: this.path[0], y: this.path[1], t0: this.t };
    this.stuck = 0; this.replans = 0;
  }

  /** Đoạn thẳng a→b không cắt vật cản (lấy mẫu mỗi ~4px). */
  private clear(ax: number, ay: number, bx: number, by: number): boolean {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
    for (let i = 1; i <= n; i++) if (this.blocked(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n)) return false;
    return true;
  }
  /** Lộ trình né vật cản: đi thẳng nếu thông, không thì vòng qua 1–2 góc vật cản gần nhất. Trả về các điểm trung gian. */
  private planRoute(tx: number, ty: number): [number, number][] {
    const fx = this.px, fy = this.py;
    if (this.clear(fx, fy, tx, ty)) return [];
    const m = BALANCE.player.radius + 4, cs: [number, number][] = [];
    for (const [a, b, c, d] of this.obst) for (const [x, y] of [[a - m, b - m], [c + m, b - m], [a - m, d + m], [c + m, d + m]] as [number, number][]) if (!this.blocked(x, y)) cs.push([x, y]);
    const len = (x0: number, y0: number, x1: number, y1: number) => Math.hypot(x1 - x0, y1 - y0);
    let best: [number, number][] | null = null, bl = Infinity;
    for (const c of cs) if (this.clear(fx, fy, c[0], c[1]) && this.clear(c[0], c[1], tx, ty)) { const l = len(fx, fy, c[0], c[1]) + len(c[0], c[1], tx, ty); if (l < bl) { bl = l; best = [c]; } }
    if (!best) for (const c of cs) { if (!this.clear(fx, fy, c[0], c[1])) continue; for (const e of cs) { if (e === c || !this.clear(c[0], c[1], e[0], e[1]) || !this.clear(e[0], e[1], tx, ty)) continue; const l = len(fx, fy, c[0], c[1]) + len(c[0], c[1], e[0], e[1]) + len(e[0], e[1], tx, ty); if (l < bl) { bl = l; best = [c, e]; } } }
    return best ?? [];
  }

  /** Đánh một con quái (tốn năng lượng với quái ban ngày lần đầu). */
  private attack(z: Zombie) {
    if (!z.night && !z.paid) {
      if (!(this.onEngage?.() ?? true)) return; // hết năng lượng
      z.paid = true;
    }
    this.cooldown = 0.15;
    this.hit(z);
  }

  private select(slot: number | null) {
    this.selSlot = slot;
    this.onSelect?.(slot);
  }

  private hit(z: Zombie) {
    const fake = { defense: 0, dodge: 0.05, hp: z.hp, maxHp: z.maxHp } as Enemy;
    const h = computePlayerHit(this.weapon, fake, 999, Math.random);
    const [px, py] = this.playerPos();
    this.faceX = z.x < px ? -1 : 1;
    this.swing = 1;
    const cy = z.y - 14 * z.kind.size;
    if (h.miss) {
      this.floaters.push({ x: z.x, y: cy - 10, text: 'Trượt', color: '#bbb', size: 13, ttl: 0.8 });
      return;
    }
    if (this.weapon.type === 'gun') this.tracers.push({ x0: px + this.faceX * 12, y0: py - 18, x1: z.x, y1: cy, ttl: 0.09 });
    else this.slashes.push({ x: z.x, y: cy, ang: rnd(-0.8, 0.8) + (this.faceX < 0 ? Math.PI : 0), ttl: 0.18, crit: h.crit });
    if (z.night) this.onNightHit?.(h.damage, z.side);
    else z.hp = Math.max(0, z.hp - h.damage);
    z.flash = 1; z.red = false;
    this.sound(weaponSfx(this.weapon.id), px, 0.08);
    this.sound(h.crit ? 'crit' : 'mHit', z.x, 0.08, h.crit ? 1 : rateOf(z.kind.id));
    z.kx = (z.x < px ? -1 : 1) * 40;
    this.shake = Math.max(this.shake, h.crit ? 7 : 3.5);
    this.floaters.push({
      x: z.x + rnd(-6, 6), y: cy - 14, text: String(h.damage), color: h.crit ? '#ffd23c' : '#fff',
      size: h.crit ? 22 : 15, ttl: 0.9,
    });
    if (z.hp <= 0) this.slain(z, cy + 2);
  }

  private playerPos(): [number, number] { return [this.px, this.py]; }

  /* ---------------- Vẽ ---------------- */

  draw(ctx: CanvasRenderingContext2D) {
    // Canvas luôn đúng cssW×cssH×dpr (dpr ≤ 2); k = điểm ảnh canvas trên mỗi đơn vị thế giới.
    const cw = Math.max(1, Math.round(this.cssW * this.dpr)), ch = Math.max(1, Math.round(this.cssH * this.dpr));
    if (ctx.canvas.width !== cw || ctx.canvas.height !== ch) { ctx.canvas.width = cw; ctx.canvas.height = ch; }
    const k = cw / this.cssW * this.scale, ox = -this.camX * k, oy = -this.camY * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (texVer !== this.texSeen || bgVer !== this.bgSeen) { this.texSeen = texVer; this.buildBackground(); }
    if (!bgBitmap) { ctx.setTransform(k, 0, 0, k, ox, oy); this.drawSky(ctx); } // ảnh nền tĩnh đã gồm cả trời
    ctx.setTransform(k, 0, 0, k, ox, oy);
    if (this.bg) ctx.drawImage(this.bg, 0, 0, this.W, this.H);
    const sh = this.shake;
    ctx.setTransform(k, 0, 0, k, ox + (sh ? rnd(-sh, sh) * k : 0), oy + (sh ? rnd(-sh, sh) * k : 0));

    this.drawSunShadow(ctx);
    this.drawYard(ctx);
    this.drawFarm(ctx);
    this.drawBuildings(ctx);
    this.drawMist(ctx);

    // Vẽ theo độ sâu: mọi vật đứng trên mặt đất sắp theo y (chân vật).
    const { fx0, fx1, fy0, fy1 } = this, items: { y: number; fn: () => void }[] = [];
    for (const z of this.zs) items.push({ y: z.y, fn: () => this.drawZombie(ctx, z) });
    for (const d of L.DECOR) items.push({ y: d.p[1] * this.H, fn: () => this.drawDecor(ctx, d.kind, d.p[0] * this.W, d.p[1] * this.H) });
    items.push({ y: this.py, fn: () => { this.drawOutfitFx(ctx, this.px, this.py); this.drawPlayer(ctx, this.px, this.py); } });
    const [[, tb], [, fb]] = [this.obst[0], this.obst[1]];
    items.push({ y: tb + 7, fn: () => this.drawHouse(ctx) });
    items.push({ y: fb + 5, fn: () => this.drawCamp(ctx) });
    items.push({ y: fy0 - 1, fn: () => this.drawSideFront(ctx, 0) });
    items.push({ y: fy1, fn: () => this.drawSideFront(ctx, 2) });
    for (let y = fy0 + 16; y < fy1; y += 16) { items.push({ y, fn: () => this.drawPost(ctx, 3, fx0, y) }); items.push({ y, fn: () => this.drawPost(ctx, 1, fx1, y) }); }
    this.drawMark(ctx);
    items.sort((a, b) => a.y - b.y).forEach((i) => i.fn());
    this.drawSlots(ctx);
    this.drawRange(ctx);
    this.drawBeams(ctx);
    this.drawFx(ctx);
    this.drawSearchlight(ctx);
    this.drawEmbers(ctx);
    this.drawAmbient(ctx);
    this.drawAtmosphere(ctx);
    this.drawNightShade(ctx, k);
    this.drawLights(ctx);
    this.drawForecast(ctx);
    this.drawFenceBars(ctx);

    for (const s of this.slashes) {
      const p = s.ttl / 0.18;
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(s.ang);
      ctx.strokeStyle = s.crit ? '#ffd23c' : '#fff';
      ctx.lineWidth = (s.crit ? 4 : 2.5) * p; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.quadraticCurveTo(0, -8 * (1 - p) - 3, 16, 0); ctx.stroke();
      ctx.restore();
    }
    for (const s of this.tracers) {
      ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2; ctx.globalAlpha = s.ttl / 0.09;
      ctx.beginPath(); ctx.moveTo(s.x0, s.y0); ctx.lineTo(s.x1, s.y1); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x1, s.y1, 4, 0, 6.3); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const f of this.floaters) {
      ctx.globalAlpha = Math.min(1, f.ttl * 2);
      ctx.font = `900 ${f.size}px system-ui, sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    this.drawDuskWarning(ctx);
    if (DEBUG_LAYOUT) L.debugLayout(ctx, this.plots.map((_, i) => this.plotRect(i)));
  }

  /** Vẽ chung cho mọi loại máy: ô + đế màu + icon + cấp + cảnh báo trạng thái. */
  private drawSlots(ctx: CanvasRenderingContext2D) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < BALANCE.machines.slotsMax; i++) {
      const [x, y] = this.slotPos(i);
      const v = this.machines.find((q) => q.m.slot === i);
      if (!v && !this.open.includes(i)) {
        ctx.fillStyle = '#0006'; ctx.fillRect(x - 10, y - 10, 20, 20);
        ctx.strokeStyle = this.selSlot === i ? '#ffe678' : '#e8ece644'; ctx.lineWidth = this.selSlot === i ? 2 : 1;
        ctx.strokeRect(x - 10, y - 10, 20, 20);
        ctx.font = '11px system-ui'; ctx.globalAlpha = 0.7; ctx.fillText('🔒', x, y + 1); ctx.globalAlpha = 1;
        continue;
      }
      if (!v) {
        // Ô đã mở, còn trống: viền xanh + nền sáng để không bị nhầm với ô khóa.
        ctx.fillStyle = '#5fa55a33'; ctx.fillRect(x - 11, y - 11, 22, 22);
        ctx.strokeStyle = '#8fd48a'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
        ctx.strokeRect(x - 11, y - 11, 22, 22); ctx.setLineDash([]);
        if (this.guideSlot) {
          ctx.strokeStyle = `rgba(255,230,120,${0.35 + 0.45 * Math.abs(Math.sin(this.t * 3))})`; ctx.lineWidth = 2.5;
          ctx.strokeRect(x - 15, y - 15, 30, 30);
        }
        if (this.selSlot === i) { ctx.strokeStyle = '#ffe678'; ctx.lineWidth = 2; ctx.strokeRect(x - 14, y - 14, 28, 28); }
        ctx.fillStyle = '#b8f0b2'; ctx.font = '700 14px system-ui'; ctx.fillText('+', x, y + 1);
        continue;
      }
      const d = MACHINES[v.m.kind];
      if (this.selSlot === i) { ctx.strokeStyle = '#ffe678'; ctx.lineWidth = 2; ctx.strokeRect(x - 14, y - 14, 28, 28); }
      const off = v.status !== 'ok';
      ctx.fillStyle = off ? '#444' : d.color; ctx.strokeStyle = '#000a'; ctx.lineWidth = 1.5;
      ctx.fillRect(x - 12, y - 12, 24, 24); ctx.strokeRect(x - 12, y - 12, 24, 24);
      if (d.fx === 'power' && !off) {
        ctx.strokeStyle = `rgba(255,230,80,${0.4 + 0.3 * Math.sin(this.t * 6)})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 17, 0, 6.3); ctx.stroke();
      }
      ctx.globalAlpha = off ? 0.6 : 1;
      ctx.font = '15px system-ui'; ctx.fillText(d.icon, x, y + 1);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000b'; ctx.fillRect(x - 12, y + 7, 14, 8);
      ctx.fillStyle = '#fff'; ctx.font = '800 8px system-ui'; ctx.fillText(`L${v.m.level}`, x - 5, y + 11.5);
      const firing = this.t - (this.firedAt.get(v.m.id) ?? -9) < 0.5;
      const icon = v.status === 'upgrading' ? '⏳' : v.status === 'nopower' ? '🔌' : v.status === 'empty' ? '🚫' : firing ? '💥' : d.fx === 'power' ? '⚡' : '✅';
      ctx.font = '11px system-ui'; ctx.fillText(icon, x + 11, y - 13);
      if (off) { /* trạng thái hiện bằng icon ở trên */ }
      else if (d.supply) {
        const p = Math.max(0, Math.min(1, (v.m.supply - (this.pending[v.m.id] ?? 0)) / d.supply.cap));
        ctx.fillStyle = '#000a'; ctx.fillRect(x - 12, y - 16, 24, 3);
        ctx.fillStyle = p < 0.2 ? '#d4483b' : '#e0b23c'; ctx.fillRect(x - 12, y - 16, 24 * p, 3);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  private drawRange(ctx: CanvasRenderingContext2D) {
    if (this.selSlot === null || !this.open.includes(this.selSlot)) return;
    const [x, y] = this.slotPos(this.selSlot);
    const v = this.machines.find((q) => q.m.slot === this.selSlot);
    const d = v ? MACHINES[v.m.kind] : MACHINES.tower;
    const r = v ? machineRange(d, v.m.level) : d.range;
    if (r <= 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(255,230,120,.08)'; ctx.strokeStyle = 'rgba(255,230,120,.8)'; ctx.lineWidth = 1.5;
    if (!v) ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(x, y - 8, r, 0, 6.3); ctx.fill(); ctx.stroke();
    if (v) { ctx.setLineDash([]); ctx.font = '700 10px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#000b'; ctx.fillRect(x - 11, y - 32, 22, 12); ctx.fillStyle = '#ffe678'; ctx.fillText(`L${v.m.level}`, x, y - 22); }
    ctx.restore();
  }

  private drawBeams(ctx: CanvasRenderingContext2D) {
    for (const b of this.beams) {
      const p = b.ttl / b.max;
      if (b.kind === 'bolt') {
        ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2; ctx.globalAlpha = p;
        const k = Math.min(1, (1 - p) * 2.2), bx = b.x0 + (b.x1 - b.x0) * k, by = b.y0 + (b.y1 - b.y0) * k;
        ctx.globalAlpha = p * 0.5;
        ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(bx, by); ctx.stroke();
        ctx.globalAlpha = 1; ctx.fillStyle = '#fff6c0';
        ctx.beginPath(); ctx.arc(bx, by, 2.8, 0, 6.3); ctx.fill();
        if (p > 0.55) { ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.arc(b.x0, b.y0, 5 * (p - 0.4), 0, 6.3); ctx.fill(); }
        if (k >= 1) { ctx.globalAlpha = p; ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(b.x1, b.y1, 5, 0, 6.3); ctx.fill(); }
      } else if (b.kind === 'flame') {
        for (let k = 0; k < 7; k++) {
          const f = (k + 1) / 7;
          ctx.globalAlpha = p * (1 - f * 0.4);
          ctx.fillStyle = k % 2 ? '#ffd23c' : '#ff6a1c';
          ctx.beginPath(); ctx.arc(b.x0 + (b.x1 - b.x0) * f + rnd(-2, 2), b.y0 + (b.y1 - b.y0) * f + rnd(-2, 2), 2 + f * 6, 0, 6.3); ctx.fill();
        }
      } else {
        ctx.globalAlpha = p; ctx.strokeStyle = '#dfe3ea'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x0, b.y0, b.r * (1.2 - p * 0.4), 0, 6.3); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawBackground(c: CanvasRenderingContext2D) {
    // Phần nền tĩnh (không có trời — trời vẽ mỗi khung hình ở drawSky): đất, sân lát gạch, bóng đổ mềm.
    const { W, H, hy, fx0, fx1, fy0, fy1 } = this, B = this.look.base;
    let g: CanvasGradient;
    const r = seededRng(7);
    // đường chân trời: bóng cây/nhà đổ nát
    c.fillStyle = '#141a18';
    for (let x = 0; x < W; x += 22 + r() * 26) { const h = 8 + r() * 22; c.fillRect(x, hy - h, 10 + r() * 12, h); }
    g = c.createLinearGradient(0, hy, 0, H);
    g.addColorStop(0, B.ground0); g.addColorStop(1, B.ground1);
    c.fillStyle = g; c.fillRect(0, hy, W, H - hy);
    for (let i = 0; i < 110; i++) { // sỏi nhỏ thay cho cỏ
      c.fillStyle = r() < 0.6 ? 'rgba(0,0,0,.18)' : 'rgba(190,190,170,.10)';
      c.fillRect(r() * W, hy + 6 + r() * (H - hy - 6), 1.5 + r() * 2, 1 + r());
    }
    // cỏ/đất ngoài sân bằng texture lặp (sau lớp sỏi, trước sân)
    texRect(c, 'grass', 48, 0, hy, W, H - hy, 0.55);
    // sân lát gạch bê tông (xếp so le)
    const base = mixHex(B.ground0, '#a3a6a4', 0.5), sw = 32, sh = 16;
    c.save(); c.beginPath(); c.rect(fx0, fy0, fx1 - fx0, fy1 - fy0); c.clip();
    for (let row = 0, y = fy0; y < fy1; y += sh, row++) {
      for (let x = fx0 - (row % 2 ? sw / 2 : 0); x < fx1; x += sw) {
        c.fillStyle = mixHex(base, r() < 0.5 ? '#d2d5d3' : '#6c706f', r() * 0.22); c.fillRect(x, y, sw, sh);
        c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(x, y, sw, 1);
        c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x, y + sh - 1, sw, 1); c.fillRect(x + sw - 1, y, 1, sh);
      }
    }
    c.fillStyle = B.yard; c.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    texRect(c, 'paving', 64, fx0, fy0, fx1 - fx0, fy1 - fy0, 0.6);
    c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 0.8; c.beginPath();
    for (let i = 0; i < 7; i++) { let x = fx0 + r() * (fx1 - fx0), y = fy0 + r() * (fy1 - fy0); c.moveTo(x, y); for (let k = 0; k < 3; k++) { x += rnd(-6, 6); y += rnd(2, 7); c.lineTo(x, y); } }
    c.stroke();
    // bóng rào đổ mềm vào mép sân
    const edge = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const eg = c.createLinearGradient(x0, y0, x1, y1); eg.addColorStop(0, 'rgba(0,0,0,.38)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = eg; c.fillRect(rx, ry, rw, rh);
    };
    edge(0, fy0, 0, fy0 + 14, fx0, fy0, fx1 - fx0, 14); edge(0, fy1, 0, fy1 - 10, fx0, fy1 - 10, fx1 - fx0, 10);
    edge(fx0, 0, fx0 + 12, 0, fx0, fy0, 12, fy1 - fy0); edge(fx1, 0, fx1 - 12, 0, fx1 - 12, fy0, 12, fy1 - fy0);
    // giả ambient occlusion: tối nhẹ ở chân tường/rào bên trong sân
    const ao = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const ag = c.createLinearGradient(x0, y0, x1, y1); ag.addColorStop(0, 'rgba(0,0,0,.30)'); ag.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ag; c.fillRect(rx, ry, rw, rh);
    };
    ao(0, fy0, 0, fy0 + 22, fx0, fy0, fx1 - fx0, 22); ao(0, fy1, 0, fy1 - 16, fx0, fy1 - 16, fx1 - fx0, 16);
    ao(fx0, 0, fx0 + 20, 0, fx0, fy0, 20, fy1 - fy0); ao(fx1, 0, fx1 - 20, 0, fx1 - 20, fy0, 20, fy1 - fy0);
    c.restore();
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2; c.strokeRect(fx0 - 1, fy0 - 1, fx1 - fx0 + 2, fy1 - fy0 + 2);
    // đường lát gạch từ cổng lên cửa nhà + đường đất trước cổng
    {
      const gx = (fx0 + fx1) / 2, [hx, hyy] = this.housePos(), pr = seededRng(23);
      c.save(); c.beginPath(); c.rect(fx0, fy0, fx1 - fx0, fy1 - fy0); c.clip();
      const N = 22;
      for (let i = 0; i <= N; i++) {
        const k = i / N, px = gx + (hx - gx) * (k * k * (3 - 2 * k)), py = fy1 - 2 + (hyy + 4 - (fy1 - 2)) * k, w = 12 - k * 3;
        c.fillStyle = mixHex('#8a6a56', '#b59a86', pr() * 0.6); c.fillRect(px - w / 2, py - 2, w, 4);
        c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(px - w / 2, py + 1.5, w, 0.8);
        c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(px - w / 2, py - 2, w, 0.7);
      }
      c.restore();
      const dg = c.createLinearGradient(0, fy1, 0, H); dg.addColorStop(0, mixHex(B.ground1, '#7a5f44', 0.55)); dg.addColorStop(1, mixHex(B.ground1, '#6a523a', 0.25));
      c.fillStyle = dg; c.beginPath(); c.moveTo(gx - 17, fy1 + 1); c.lineTo(gx + 17, fy1 + 1); c.lineTo(gx + 30, H); c.lineTo(gx - 30, H); c.closePath(); c.fill();
      c.save(); c.clip(); texRect(c, 'dirt', 40, gx - 30, fy1, 60, H - fy1, 0.7); c.restore();
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1;
      for (const o of [-6, 6]) { c.beginPath(); c.moveTo(gx + o, fy1 + 2); c.lineTo(gx + o * 1.6, H); c.stroke(); } // vệt bánh xe
    }
    // cảnh quan ngoài rào: cỏ khô, đá cuội, cột đèn & rào chắn cũ
    {
      const lr = seededRng(31), out = (x: number, y: number) => !(x > fx0 - 8 && x < fx1 + 8 && y > fy0 - 18 && y < fy1 + 8) && !(Math.abs(x - (fx0 + fx1) / 2) < 32 && y > fy1);
      for (let i = 0, n = 0; i < 400 && n < 70; i++) {
        const x = lr() * W, y = hy + 8 + lr() * (H - hy - 10); if (!out(x, y)) continue; n++;
        c.strokeStyle = mixHex(B.ground0, lr() < 0.5 ? '#6f8a4a' : '#8a8450', 0.55); c.lineWidth = 1;
        c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(x + k * 1.6, y); c.lineTo(x + k * 2.6, y - 3 - lr() * 3); } c.stroke();
      }
      for (let i = 0, n = 0; i < 300 && n < 34; i++) {
        const x = lr() * W, y = hy + 8 + lr() * (H - hy - 10); if (!out(x, y)) continue; n++;
        const rr = 1.5 + lr() * 2.4;
        c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + 0.8, y + 1, rr, rr * 0.5, 0, 0, 6.3); c.fill();
        c.fillStyle = mixHex('#8d8f8a', '#5c5f5a', lr()); c.beginPath(); c.ellipse(x, y, rr, rr * 0.6, 0, 0, 6.3); c.fill();
        c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x - rr * 0.4, y - rr * 0.4, rr * 0.6, 0.8);
      }
      for (const x of [fx0 - 34, fx1 + 34, W * 0.06, W * 0.94]) { // cột đèn cũ
        const y = fy0 + (fy1 - fy0) * (x < W / 2 ? 0.1 : 0.62) + 24;
        c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x + 2, y + 1, 5, 1.8, 0, 0, 6.3); c.fill();
        c.fillStyle = '#3a3f44'; c.fillRect(x - 1, y - 30, 2.2, 30); c.fillRect(x - 1, y - 30, 8, 1.8);
        c.fillStyle = '#8a8f94'; c.fillRect(x + 4, y - 28.5, 4, 2.2);
      }
      for (const [x0, y0] of [[W * 0.03, hy + (H - hy) * 0.5], [W * 0.88, hy + (H - hy) * 0.28]]) { // rào chắn gỗ gãy
        for (let k = 0; k < 4; k++) {
          const px = x0 + k * 7, tilt = (lr() - 0.5) * 3;
          c.fillStyle = '#5a4630'; c.fillRect(px, y0 - 7 + tilt, 2, 8); c.fillStyle = '#7a6040'; c.fillRect(px, y0 - 7 + tilt, 2, 1);
        }
        c.fillStyle = '#6a5238'; c.fillRect(x0 - 1, y0 - 5, 26, 1.3);
      }
    }
    // bóng nhà (nắng chiếu từ trái-trên) + vết cháy quanh lửa trại
    const fw = fx1 - fx0, fh = fy1 - fy0, tx = fx0 + fw / 2 - fw * 0.2, ty = fy0 + fh * 0.3, cx = fx0 + fw / 2, cy = fy0 + fh * 0.52;
    const blob = (x: number, y: number, rx: number, ry: number, a: number) => {
      c.save(); c.translate(x, y); c.scale(1, ry / rx);
      const bg = c.createRadialGradient(0, 0, 1, 0, 0, rx); bg.addColorStop(0, `rgba(0,0,0,${a})`); bg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = bg; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
    };
    blob(tx + 8, ty + 1, 34, 12, 0.5); blob(cx, cy + 1, 24, 10, 0.55);
  }

  /** Bóng đổ mềm của rào/nhà theo vị trí mặt trời (chỉ ban ngày): dài và lệch hướng lúc sáng/chiều, ngắn lúc trưa. */
  private drawSunShadow(ctx: CanvasRenderingContext2D) {
    const C = BALANCE.cycle, p = this.cycleT / C.daySec;
    if (p < 0 || p > 1) return;
    const day = Math.sin(Math.PI * p) ** 0.6; // 0 lúc bình minh/hoàng hôn → 1 giữa trưa
    const lean = (0.5 - p) * 2, len = 6 + (1 - day) * 16, a = 0.22 * Math.min(1, day * 1.6);
    if (a < 0.01) return;
    const { fx0, fx1, fy0, fy1 } = this, [hx, hyy] = this.housePos();
    ctx.save();
    const g = ctx.createLinearGradient(0, fy0, 0, fy0 + len); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(fx0, fy0, fx1 - fx0, len);
    const sx = lean > 0 ? fx0 : fx1 - len, gx = ctx.createLinearGradient(lean > 0 ? fx0 : fx1, 0, lean > 0 ? fx0 + len : fx1 - len, 0);
    gx.addColorStop(0, `rgba(0,0,0,${a * Math.abs(lean)})`); gx.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gx; ctx.fillRect(sx, fy0, len, fy1 - fy0);
    // bóng nhà đổ ngược hướng nắng
    ctx.translate(hx + lean * -len * 1.4, hyy + 2); ctx.scale(1, 0.28);
    const rg = ctx.createRadialGradient(0, 0, 2, 0, 0, 30 + len); rg.addColorStop(0, `rgba(0,0,0,${a * 1.6})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(-60, -60, 120, 120);
    ctx.restore();
  }

  /** Sương mỏng trôi (đậm hơn lúc rạng sáng/chiều/đêm) + hạt bụi lơ lửng trong nắng. */
  private drawAtmosphere(ctx: CanvasRenderingContext2D) {
    const { W, H, hy } = this, n = this.nightAmt, fog = 0.1 + 0.16 * n + 0.12 * glowAmt(1 - n);
    const fs = this.sprite('fog', () => ['205,215,225', 0.5]);
    ctx.save();
    ctx.globalAlpha = fog;
    for (let i = 0; i < 3; i++) {
      const w = W * 0.9, x = ((this.t * (4 + i * 2.5) + i * W * 0.45) % (W + w)) - w, y = hy + (H - hy) * (0.3 + i * 0.28);
      ctx.drawImage(fs, x, y - 40, w, 80);
    }
    if (this.dust.length === 0) { const r = seededRng(5); this.dust = Array.from({ length: 28 }, () => ({ x: r() * W, y: hy + r() * (H - hy), s: 0.6 + r() * 0.9, p: r() * 6.3 })); }
    const vis = (1 - n) * 0.45 + 0.1;
    ctx.fillStyle = '#fff6dc';
    for (const d of this.dust) {
      const x = (d.x + this.t * 3 * d.s + Math.sin(this.t * 0.7 + d.p) * 6 + W) % W, y = hy + ((d.y - hy + this.t * 1.2 * d.s + Math.cos(this.t * 0.5 + d.p) * 4) % (H - hy));
      ctx.globalAlpha = vis * (0.5 + 0.5 * Math.sin(this.t * 1.5 + d.p));
      ctx.fillRect(x, y, 1.2, 1.2);
    }
    ctx.restore();
  }

  /** Trời đổi màu theo đồng hồ: sáng → hoàng hôn → đêm sao → bình minh; mặt trời/trăng đi vòng cung. */
  private drawSky(ctx: CanvasRenderingContext2D) {
    const { W, hy } = this, C = BALANCE.cycle, t = this.cycleT, light = lightAt(t);
    const n = (light - 0.12) / 0.88; // 0 đêm … 1 ngày
    const B = this.look.base;
    const top = mixHex(mixHex('#04070f', mixHex(B.sky0, '#4a86c8', 0.7), n), '#7a3d4f', 0.35 * glowAmt(n));
    const bot = mixHex(mixHex('#0b1830', mixHex(B.sky1, '#bfd9ea', 0.75), n), '#ff9a54', 0.55 * glowAmt(n));
    const g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, hy);
    const sa = Math.max(0, Math.min(1, (0.55 - n) * 2.2));
    if (sa > 0) {
      ctx.fillStyle = '#fff';
      for (const [x, y, p] of this.sky.stars) { ctx.globalAlpha = sa * (0.35 + 0.65 * Math.abs(Math.sin(this.t * 1.3 + p * 20))); ctx.fillRect(x, y, 1.3, 1.3); }
      ctx.globalAlpha = 1;
    }
    const orb = (p: number, col: string, glow: string, r: number) => {
      if (p < -0.03 || p > 1.03) return;
      const x = W * (0.06 + 0.88 * p), y = hy * 0.92 - Math.sin(Math.PI * Math.max(0, Math.min(1, p))) * hy * 0.72;
      const rg = ctx.createRadialGradient(x, y, 2, x, y, r * 4.5);
      rg.addColorStop(0, glow); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.fillRect(x - r * 4.5, y - r * 4.5, r * 9, r * 9);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill();
    };
    orb(t / C.daySec, '#ffe38a', 'rgba(255,214,120,.55)', 10);
    orb((t - C.daySec) / C.nightSec, '#f4ecc8', 'rgba(220,230,255,.4)', 8.5);
  }

  /** Sáng: nắng ấm nhẹ; chiều: phủ cam hoàng hôn (đậm nhất lúc giao ngày-đêm). Đêm do drawNightShade lo. */
  private drawAmbient(ctx: CanvasRenderingContext2D) {
    const n = this.nightAmt;
    const day = Math.max(0, 1 - n * 2.2), warm = Math.max(0, Math.min(1, glowAmt(1 - n) * 1.25));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const w = ctx.canvas.width, h = ctx.canvas.height;
    if (day > 0.02) { ctx.fillStyle = `rgba(255,236,190,${0.07 * day})`; ctx.globalCompositeOperation = 'soft-light'; ctx.fillRect(0, 0, w, h); }
    if (warm > 0.02) {
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(255,150,80,${0.38 * warm})`; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,120,40,${0.3 * warm})`; ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  /** Ban đêm: phủ lớp tối, đục vùng sáng quanh lửa trại (và đèn máy móc). */
  private drawNightShade(ctx: CanvasRenderingContext2D, k: number) {
    const dk = this.dark;
    const a = (1 - (lightAt(this.cycleT) - 0.12) / 0.88) * BALANCE.cycle.nightDarkness;
    if (!dk || a < 0.02) return;
    const d = dk.getContext('2d')!, { fx0, fx1, fy0, fy1 } = this;
    d.globalCompositeOperation = 'source-over';
    d.setTransform(1, 0, 0, 1, 0, 0); d.clearRect(0, 0, dk.width, dk.height);
    d.fillStyle = `rgba(5,9,26,${a})`; d.fillRect(0, 0, dk.width, dk.height);
    d.setTransform(k, 0, 0, k, -this.camX * k, -this.camY * k);
    d.globalCompositeOperation = 'destination-out';
    const hs = this.sprite('hole', () => ['0,0,0', 1] as [string, number]);
    const hole = (x: number, y: number, r: number, s: number) => { d.globalAlpha = s; d.drawImage(hs, x - r, y - r, r * 2, r * 2); d.globalAlpha = 1; };
    hole((fx0 + fx1) / 2, fy0 + (fy1 - fy0) * 0.52 - 6, 120 + Math.sin(this.t * 9) * 4, 0.95);
    for (const v of this.machines) if (v.status === 'ok') { const [x, y] = this.slotPos(v.m.slot); hole(x, y, 26, 0.5); }
    d.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(dk, 0, 0); ctx.restore();
  }

  /** Mũi tên ở các cạnh rào sẽ bị tấn công + số quái (ước tính trước khi tối, thực tế khi đang đêm). */
  private drawForecast(ctx: CanvasRenderingContext2D) {
    const f = this.isNight ? this.nightBy : this.forecast;
    if (!f) return;
    const { fx0, fx1, fy0, fy1 } = this, cx = (fx0 + fx1) / 2, cy = (fy0 + fy1) / 2;
    const pos: [number, number, number][] = [[cx, fy0 - 20, Math.PI / 2], [fx1 + 26, cy, Math.PI], [cx, fy1 + 20, -Math.PI / 2], [fx0 - 26, cy, 0]];
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      if (!(f[i] > 0)) continue;
      const [x, y, ang] = pos[i];
      const bob = Math.sin(this.t * 6) * 3;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(ang);
      ctx.translate(bob, 0);
      ctx.fillStyle = '#ff4b3be0'; ctx.strokeStyle = '#000b'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-12, -9); ctx.lineTo(2, -9); ctx.lineTo(2, -15); ctx.lineTo(16, 0); ctx.lineTo(2, 15); ctx.lineTo(2, 9); ctx.lineTo(-12, 9); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.font = '900 13px system-ui'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
      const ty = i === 0 ? y - 20 : i === 2 ? y + 20 : y - 22;
      ctx.strokeText(`🧟${f[i]}`, x, ty); ctx.fillStyle = '#fff'; ctx.fillText(`🧟${f[i]}`, x, ty);
    }
    ctx.restore();
  }

  /** "Đêm đang đến!" nhấp nháy trong vài giây cuối buổi sáng. */
  private drawDuskWarning(ctx: CanvasRenderingContext2D) {
    const left = BALANCE.cycle.daySec - this.cycleT;
    if (left <= 0 || left > BALANCE.cycle.duskWarnSec) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.font = '900 22px system-ui, sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(this.t * 8);
    ctx.strokeText('🚨 Đêm đang đến!', this.W / 2, this.hy + 26);
    ctx.fillStyle = '#ff6b5c'; ctx.fillText('🚨 Đêm đang đến!', this.W / 2, this.hy + 26);
    ctx.restore();
  }

  /** Thanh máu riêng từng cạnh rào (viên thuốc mảnh): chỉ hiện khi cạnh hỏng hoặc đang bị tấn công. */
  private drawFenceBars(ctx: CanvasRenderingContext2D) {
    const { fx0, fx1, fy0, fy1 } = this, w = fx1 - fx0, h = fy1 - fy0;
    const pill = (x: number, y: number, bw: number, bh: number) => {
      const r = Math.min(bw, bh) / 2;
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + bw, y, x + bw, y + bh, r); ctx.arcTo(x + bw, y + bh, x, y + bh, r); ctx.arcTo(x, y + bh, x, y, r); ctx.arcTo(x, y, x + bw, y, r); ctx.closePath();
    };
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < 4; i++) {
      const hp = this.fenceSides[i] ?? this.sideMax, p = Math.max(0, Math.min(1, hp / this.sideMax));
      const hit = this.attacking && (this.nightBy[i] ?? 0) > 0;
      if (p >= 0.999 && !hit) continue;
      const horiz = i === 0 || i === 2, L = horiz ? 50 : 38, T = 4;
      const x = horiz ? fx0 + w * 0.3 - L / 2 : i === 3 ? fx0 + 12 : fx1 - 16;
      const y = i === 0 ? fy0 - 26 : i === 2 ? fy1 + 8 : fy0 + h * 0.5 - L / 2;
      const bw = horiz ? L : T, bh = horiz ? T : L, col = p < 0.25 ? '#e0544a' : p < 0.55 ? '#e8b83c' : '#7bd06f';
      ctx.fillStyle = 'rgba(8,10,12,.62)'; pill(x - 1, y - 1, bw + 2, bh + 2); ctx.fill();
      ctx.save(); pill(x, y, bw, bh); ctx.clip();
      ctx.fillStyle = col;
      if (horiz) ctx.fillRect(x, y, bw * p, bh); else ctx.fillRect(x, y + bh * (1 - p), bw, bh * p);
      ctx.fillStyle = 'rgba(255,255,255,.28)'; if (horiz) ctx.fillRect(x, y, bw * p, 1); else ctx.fillRect(x, y + bh * (1 - p), 1, bh * p);
      if (hit) { ctx.fillStyle = `rgba(255,80,60,${0.15 + 0.2 * Math.sin(this.t * 9)})`; ctx.fillRect(x, y, bw, bh); }
      ctx.restore();
      ctx.font = '800 7px system-ui'; ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.fillStyle = '#e8ece6';
      const label = `${Math.round(hp)}`;
      if (horiz) { ctx.textAlign = 'center'; ctx.strokeText(label, x + bw / 2, y - 3); ctx.fillText(label, x + bw / 2, y - 3); }
      else { ctx.textAlign = i === 3 ? 'left' : 'right'; const lx = i === 3 ? x + 7 : x - 3; ctx.strokeText(label, lx, y + bh / 2 + 2); ctx.fillText(label, lx, y + bh / 2 + 2); }
    }
    ctx.restore();
  }

  /** Tia lửa / mảnh vụn / khói khi rào bị đánh. */
  private drawFx(ctx: CanvasRenderingContext2D) {
    for (const f of this.fx) {
      const k = f.ttl / f.max;
      if (f.smoke) { ctx.globalAlpha = 0.35 * k; ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, 2 + (1 - k) * 4, 0, 6.3); ctx.fill(); }
      else { ctx.globalAlpha = Math.min(1, k * 1.6); ctx.fillStyle = f.col; ctx.fillRect(f.x - 0.8, f.y - 0.8, 1.8, 1.8); }
    }
    ctx.globalAlpha = 1;
  }

  /** Màu thanh rào của cạnh `i`: càng hỏng càng ngả đỏ. */
  private sideColor(i: number, base: string): string {
    const p = Math.max(0, Math.min(1, (this.fenceSides[i] ?? this.sideMax) / this.sideMax));
    return p >= 0.999 ? base : mixHex(base, '#8a2f24', (1 - p) * 0.75);
  }

  /** Vật liệu rào theo skin + cấp: kind (thân), post (loại trụ), wire (dây thép gai), tier 1-10. */
  private fenceMat(): { kind: 'wood' | 'steel' | 'concrete' | 'tech'; post: 'wood' | 'steel' | 'concrete'; wire: boolean; tier: number } {
    const tier = Math.max(1, Math.min(10, this.fenceLv | 0 || 1)), id = this.fenceSkin;
    const kind = id === 'fence_steel' ? 'steel' : id === 'fence_concrete' ? 'concrete' : id === 'fence_tech' ? 'tech' : 'wood';
    return { kind, post: kind === 'concrete' ? 'concrete' : kind === 'wood' ? (tier >= 6 ? 'steel' : 'wood') : 'steel', wire: tier >= 4 || (kind !== 'wood' && tier >= 2), tier };
  }

  /** Một cạnh rào: ray + thân (ván gỗ / lưới thép / tấm bê tông / lưới điện) + dây thép gai. Dày và chắc hơn theo cấp. */
  private rails(ctx: CanvasRenderingContext2D, i: number) {
    const { fx0, fx1, fy0, fy1 } = this, B = this.look.base, m = this.fenceMat(), horiz = i === 0 || i === 2;
    const lit = mixHex(B.fence, '#dfe3e6', m.tier * 0.015);
    const body = this.sideColor(i, lit), top = this.sideColor(i, B.fenceTop);
    // tọa độ dọc theo cạnh: a→b ; mép sau (cao) và mép trước (thấp)
    const a = horiz ? fx0 : fy0 - 11, b = horiz ? fx1 : fy1 - 4;
    const hi = i === 0 ? fy0 - 12 : i === 2 ? fy1 - 12 : i === 1 ? fx1 - 2 : fx0 - 2;
    const lo = i === 0 ? fy0 - 3 : i === 2 ? fy1 - 3 : i === 1 ? fx1 + 2 : fx0 + 2;
    const rect = (u: number, v: number, du: number, dv: number) => (horiz ? ctx.fillRect(u, v, du, dv) : ctx.fillRect(v, u, dv, du));
    const line = (u0: number, v0: number, u1: number, v1: number) => { if (horiz) { ctx.moveTo(u0, v0); ctx.lineTo(u1, v1); } else { ctx.moveTo(v0, u0); ctx.lineTo(v1, u1); } };
    const th = lo - hi;
    ctx.lineCap = 'butt';
    if (m.kind === 'concrete') {
      ctx.fillStyle = body; rect(a, hi, b - a, th);
      ctx.fillStyle = top; rect(a, hi, b - a, 2);
      ctx.fillStyle = 'rgba(0,0,0,.28)'; rect(a, lo - 1.5, b - a, 1.5);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.8; ctx.beginPath();
      for (let u = a + 20; u < b; u += 20) line(u, hi + 2, u, lo);
      ctx.stroke();
      if (m.tier >= 5) { ctx.fillStyle = this.sideColor(i, '#e0b23c'); rect(a, hi + 4, b - a, 1); } // vạch cảnh báo quân sự
    } else if (m.kind === 'wood') {
      ctx.fillStyle = this.sideColor(i, B.post); rect(a, hi + 2, b - a, th - 2); // nền tối giữa các ván
      ctx.fillStyle = body;
      const pw = Math.max(2.4, 4 - m.tier * 0.12);
      for (let u = a; u < b; u += pw + 1) rect(u, hi + (((u * 7) | 0) % 3 === 0 ? 1 : 0), pw, th);
      ctx.fillStyle = top; rect(a, hi, b - a, 1.5);
      if (m.tier >= 3) { ctx.fillStyle = this.sideColor(i, '#5a636b'); rect(a, hi + 3, b - a, 1.2); rect(a, lo - 3, b - a, 1.2); } // đai sắt gia cố
    } else {
      // steel / tech: hai ray + lưới chéo
      ctx.strokeStyle = this.sideColor(i, B.post); ctx.lineWidth = 0.8; ctx.beginPath();
      const step = Math.max(4, 8 - m.tier * 0.35);
      for (let u = a; u < b; u += step) { line(u, hi + 2, u + step / 2, lo - 1); line(u + step / 2, hi + 2, u, lo - 1); }
      ctx.stroke();
      ctx.fillStyle = body; rect(a, lo - 2.2, b - a, 2.2); rect(a, hi + 1, b - a, 1.6 + m.tier * 0.12);
      ctx.fillStyle = top; rect(a, hi, b - a, 1);
      if (m.kind === 'tech') { ctx.fillStyle = `rgba(120,250,255,${0.45 + 0.25 * Math.sin(this.t * 5 + i)})`; rect(a, hi + th / 2 - 0.5, b - a, 1); }
    }
    {
      const tn: TexName = m.kind === 'concrete' ? 'wall' : m.kind === 'wood' ? 'wood' : 'steel';
      if (horiz) texRect(ctx, tn, 32, a, hi, b - a, th, 0.5); else texRect(ctx, tn, 32, hi, a, th, b - a, 0.5);
    }
    if (m.wire) { // dây thép gai cuộn trên đỉnh
      const wv = hi - 2.5;
      ctx.strokeStyle = '#aeb4ba'; ctx.lineWidth = 0.9; ctx.beginPath();
      for (let u = a; u < b; u += 3) line(u, wv + ((u / 3) % 2 ? 1.6 : -1.6), u + 3, wv + ((u / 3) % 2 ? -1.6 : 1.6));
      ctx.stroke();
      if (m.tier >= 7) { // cuộn thứ hai phía trên: rào cấp cao
        ctx.strokeStyle = '#c3c9ce'; ctx.beginPath();
        for (let u = a; u < b; u += 3) line(u, wv - 4 + ((u / 3) % 2 ? -1.6 : 1.6), u + 3, wv - 4 + ((u / 3) % 2 ? 1.6 : -1.6));
        ctx.stroke();
      }
      ctx.strokeStyle = '#6a7078'; ctx.lineWidth = 0.7; ctx.beginPath();
      for (let u = a + 4; u < b; u += m.tier >= 4 ? 7 : 9) { line(u - 1.5, wv - 2.4, u + 1.5, wv + 2.4); line(u + 1.5, wv - 2.4, u - 1.5, wv + 2.4); }
      ctx.stroke();
    }
  }

  private drawPost(ctx: CanvasRenderingContext2D, side: number, x: number, y: number) {
    const B = this.look.base, m = this.fenceMat(), sk = this.sideShake[side] ? rnd(-this.sideShake[side], this.sideShake[side]) * 0.4 : 0;
    const col = this.sideColor(side, B.post), px = x + sk;
    if (m.post === 'concrete') {
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(px - 2.5, y - 1, 6, 2); // bóng chân
      ctx.fillStyle = this.sideColor(side, mixHex(B.fence, '#b9bcb4', 0.5)); ctx.fillRect(px - 2.5, y - 17, 5, 18);
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(px - 2.5, y - 17, 5, 2);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px + 1, y - 15, 1.5, 16);
    } else if (m.post === 'steel') {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px - 2, y - 1, 5, 2);
      ctx.fillStyle = col; ctx.fillRect(px - 1.5, y - 17, 3, 19);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(px - 1.5, y - 17, 1, 19);
      ctx.fillStyle = m.kind === 'tech' ? '#8ff6ff' : B.fenceTop; ctx.fillRect(px - 2, y - 18, 4, 2);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px - 2, y - 1, 5, 2);
      ctx.fillStyle = col; ctx.fillRect(px - 2 + 0, y - 16, 4, 18);
      ctx.fillStyle = B.fenceTop; ctx.fillRect(px - 2, y - 16, 4, 2);
    }
  }

  /** Cạnh trên/dưới: ray + cột, vẽ như một vật theo độ sâu. */
  private drawSideFront(ctx: CanvasRenderingContext2D, side: 0 | 2) {
    const { fx0, fx1, fy0, fy1 } = this, sk = this.sideShake[side] ? rnd(-this.sideShake[side], this.sideShake[side]) * 0.4 : 0;
    ctx.save(); ctx.translate(sk, 0);
    this.rails(ctx, side);
    ctx.restore();
    for (let x = fx0; x <= fx1 + 1; x += 16) this.drawPost(ctx, side, x, side === 0 ? fy0 : fy1);
    if (side === 2) this.drawGate(ctx);
    this.drawCorner(ctx, side === 0 ? fy0 : fy1);
  }

  /** Trụ bê tông to ở bốn góc rào (vẽ cùng cạnh trên/dưới), cao thêm theo cấp rào, có đèn pha. */
  private drawCorner(ctx: CanvasRenderingContext2D, y: number) {
    const { fx0, fx1 } = this, B = this.look.base, tier = this.fenceMat().tier, h = 22 + tier * 0.8, n = this.nightAmt;
    for (const x of [fx0 + 1, fx1 - 1]) {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x - 5, y - 1, 11, 3);
      ctx.fillStyle = mixHex(B.fence, '#a9aca6', 0.55); ctx.fillRect(x - 4, y - h, 8, h + 1);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x - 4, y - h, 2, h + 1);
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(x + 2, y - h, 2, h + 1);
      ctx.fillStyle = '#3a3f44'; ctx.fillRect(x - 5, y - h - 2, 10, 3); // mũ trụ
      ctx.fillStyle = mixHex('#7a7f84', '#fff3c4', n); ctx.fillRect(x - 2, y - h - 5, 4, 3); // đèn pha
      if (tier >= 5) { ctx.fillStyle = '#e0b23c'; for (let k = 0; k < 3; k++) ctx.fillRect(x - 4, y - h + 5 + k * 6, 8, 1.5); }
    }
  }

  /** Hạt động: sương trôi, tàn lửa bay lên từ lửa trại. Ít hạt hơn trên điện thoại. */
  private updateDynamic(dt: number) {
    const phone = Math.min(this.cssW, this.cssH) <= L.CAMERA.phoneMaxShort;
    if (this.mist.length === 0) for (let i = 0; i < (phone ? 4 : 7); i++) this.mist.push({ x: Math.random() * this.W, y: this.H * (0.42 + Math.random() * 0.5), s: 90 + Math.random() * 90, v: 3 + Math.random() * 5, a: 0.05 + Math.random() * 0.06 });
    for (const m of this.mist) { m.x += m.v * dt; if (m.x - m.s > this.W) m.x = -m.s; }
    const [cx, cy] = [L.CAMP[0] * this.W, L.CAMP[1] * this.H];
    if (this.embers.length < (phone ? 10 : 22) && Math.random() < dt * 14) this.embers.push({ x: cx + rnd(-6, 6), y: cy - 6, vx: rnd(-6, 6), vy: -rnd(14, 30), ttl: 0, max: rnd(1.6, 3) });
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i]!; e.ttl += dt; e.x += (e.vx + Math.sin(e.ttl * 3 + i) * 6) * dt; e.y += e.vy * dt;
      if (e.ttl >= e.max) this.embers.splice(i, 1);
    }
  }
  private drawMist(ctx: CanvasRenderingContext2D) {
    const sp = this.sprite('mist', () => ['190,200,210', 1]);
    const n = 1 - this.nightAmt * 0.5;
    for (const m of this.mist) { ctx.globalAlpha = m.a * n; ctx.drawImage(sp, m.x - m.s, m.y - m.s * 0.28, m.s * 2, m.s * 0.56); }
    ctx.globalAlpha = 1;
  }
  private drawEmbers(ctx: CanvasRenderingContext2D) {
    const sp = this.sprite('ember', () => ['255,140,50', 1]);
    ctx.globalCompositeOperation = 'lighter';
    for (const e of this.embers) { ctx.globalAlpha = Math.sin((e.ttl / e.max) * Math.PI) * 0.9; ctx.drawImage(sp, e.x - 2.5, e.y - 2.5, 5, 5); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  /** Tia đèn quét từ góc rào: nón sáng mờ xoay qua lại (đậm hơn ban đêm). */
  private drawSearchlight(ctx: CanvasRenderingContext2D) {
    const a = 0.05 + this.nightAmt * 0.16, ang = Math.PI * 0.32 + Math.sin(this.t * 0.45) * 0.55, len = this.W * 0.5;
    ctx.save(); ctx.translate(L.SEARCHLIGHT[0] * this.W, L.SEARCHLIGHT[1] * this.H); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, `rgba(255,244,210,${a * 2})`); g.addColorStop(1, 'rgba(255,244,210,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, -len * 0.16); ctx.lineTo(len, len * 0.16); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  /** Đồ trang trí đơn giản (thùng, hộp, lốp, đá vụn, cột đèn) tại các điểm của base-layout. */
  private drawDecor(ctx: CanvasRenderingContext2D, kind: L.DecorKind, x: number, y: number) {
    ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(x, y + 1, 9, 3, 0, 0, 6.3); ctx.fill();
    if (kind === 'barrel') { ctx.fillStyle = '#6b3b2a'; ctx.fillRect(x - 5, y - 11, 10, 12); ctx.fillStyle = '#2a1a14'; ctx.fillRect(x - 5, y - 8, 10, 1.5); ctx.fillRect(x - 5, y - 3, 10, 1.5); }
    else if (kind === 'crate') { ctx.fillStyle = '#7a5a34'; ctx.fillRect(x - 7, y - 10, 14, 11); ctx.strokeStyle = '#3b2a16'; ctx.lineWidth = 1; ctx.strokeRect(x - 7, y - 10, 14, 11); ctx.beginPath(); ctx.moveTo(x - 7, y - 10); ctx.lineTo(x + 7, y + 1); ctx.stroke(); }
    else if (kind === 'tire') { ctx.strokeStyle = '#15151a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y - 4, 7, 5, 0, 0, 6.3); ctx.stroke(); }
    else if (kind === 'rubble') { ctx.fillStyle = '#4a4a46'; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 4, y - 7); ctx.lineTo(x + 1, y - 3); ctx.lineTo(x + 5, y - 9); ctx.lineTo(x + 10, y); ctx.closePath(); ctx.fill(); }
    else { ctx.fillStyle = '#2c2c30'; ctx.fillRect(x - 1, y - 24, 2, 25); ctx.fillStyle = '#ffd98a'; ctx.globalAlpha = 0.6 + Math.sin(this.t * 3 + x) * 0.2; ctx.fillRect(x - 3, y - 27, 6, 3); ctx.globalAlpha = 1; }
  }

  /** Cổng ra vào ở giữa cạnh dưới: hai cánh sắt, hai trụ bê tông, đèn; mở hé ban ngày, đóng ban đêm. */
  private drawGate(ctx: CanvasRenderingContext2D) {
    const { fx0, fx1, fy1, t } = this, B = this.look.base, m = this.fenceMat(), cx = (fx0 + fx1) / 2, gw = 34, h = 22 + m.tier * 0.4, n = this.nightAmt, y = fy1;
    const open = this.isNight ? 0 : 0.28; // hé cổng ban ngày
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(cx - gw / 2, y - 4, gw, 5); // cửa tối phía sau
    ctx.fillStyle = mixHex(B.ground1, '#7a7468', 0.5); ctx.fillRect(cx - gw / 2, y - 1, gw, 3); // ngưỡng cổng
    const leaf = (x0: number, dir: number) => {
      const w = gw / 2 * (1 - open);
      ctx.fillStyle = this.sideColor(2, '#4a535b'); ctx.fillRect(dir > 0 ? x0 : x0 - w, y - h + 4, w, h - 6);
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 0.8; ctx.beginPath();
      for (let u = 0; u <= w; u += 4) { const x = dir > 0 ? x0 + u : x0 - u; ctx.moveTo(x, y - h + 4); ctx.lineTo(x, y - 2); }
      ctx.moveTo(dir > 0 ? x0 : x0 - w, y - h * 0.5); ctx.lineTo(dir > 0 ? x0 + w : x0, y - h * 0.5); ctx.stroke();
      ctx.fillStyle = '#c9a23a'; ctx.fillRect(dir > 0 ? x0 + w - 3 : x0 - w + 1, y - h * 0.5 - 1, 2, 3);
    };
    leaf(cx - gw / 2, 1); leaf(cx + gw / 2, -1);
    for (const x of [cx - gw / 2 - 4, cx + gw / 2 + 4]) { // trụ cổng
      ctx.fillStyle = mixHex(B.fence, '#b0b3ad', 0.55); ctx.fillRect(x - 4, y - h - 4, 8, h + 5);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x - 4, y - h - 4, 2, h + 5);
      ctx.fillStyle = '#3a3f44'; ctx.fillRect(x - 5, y - h - 6, 10, 3);
      ctx.fillStyle = mixHex('#8a8f94', '#fff0b0', n); ctx.fillRect(x - 1.5, y - h - 10, 3, 4);
    }
    ctx.fillStyle = '#2a2f34'; ctx.fillRect(cx - gw / 2 - 4, y - h - 8, gw + 8, 2.5); // xà ngang
    ctx.fillStyle = Math.sin(t * 3) > 0 || n < 0.1 ? '#8a8f94' : '#ffb24a'; ctx.fillRect(cx - 4, y - h - 10, 8, 2.5);
  }

  /** Nền sân + ray hai cạnh trái/phải (cạnh trên/dưới & các cột vẽ theo độ sâu). */
  private drawYard(ctx: CanvasRenderingContext2D) {
    for (const side of [1, 3]) {
      const sk = this.sideShake[side] ? rnd(-this.sideShake[side], this.sideShake[side]) * 0.4 : 0;
      ctx.save(); ctx.translate(sk, 0); this.rails(ctx, side); ctx.restore();
    }
  }

  /** Vị trí nhà (chân tường trước, giữa). */
  private housePos(): [number, number] {
    const { fx0, fx1, fy0, fy1 } = this, w = fx1 - fx0, h = fy1 - fy0;
    return [fx0 + w / 2 - w * 0.2, fy0 + h * 0.3];
  }

  /** Nhà ở vẽ theo cấp (1-10) + skin: 1-2 tầng, hiên/ban công + lan can, bậc thềm, bồn nước, pin mặt trời, đèn tường sáng ban đêm. */
  private drawHouse(ctx: CanvasRenderingContext2D) {
    const B = this.look.base, [tx, ty] = this.housePos(), tier = Math.max(1, Math.min(10, this.houseLv | 0 || 1)), id = this.houseSkin, n = this.nightAmt;
    const R = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const glass = (x: number, y: number, w: number, h: number) => {
      R(x - 1, y - 1, w + 2, h + 2, '#1a1f26'); R(x, y, w, h, mixHex('#46667c', '#ffd98a', n));
      R(x, y, w, 1.2, 'rgba(255,255,255,.28)'); R(x + w / 2 - 0.4, y, 0.8, h, 'rgba(0,0,0,.4)');
    };
    const rail = (x0: number, x1: number, y: number, c: string) => { // lan can nhỏ
      R(x0, y - 4, x1 - x0, 0.9, c);
      for (let x = x0; x <= x1; x += 3.2) R(x, y - 4, 0.8, 4, c);
    };
    const steps = (x: number, w: number, cnt: number, c: string) => { // bậc thềm
      for (let i = 0; i < cnt; i++) { R(x - i * 1.5, ty + i * 1.8, w + i * 3, 1.8, mixHex(c, '#000000', i * 0.1)); R(x - i * 1.5, ty + i * 1.8, w + i * 3, 0.6, 'rgba(255,255,255,.18)'); }
    };
    const lamp = (x: number, y: number) => { // đèn tường
      R(x - 1, y, 2, 3, '#2d3338'); R(x - 1.5, y + 3, 3, 2, mixHex('#8a8f94', '#fff0b0', n));
    };
    const tank = (x: number, y: number) => { // bồn nước trên nóc
      R(x - 1, y + 5, 1, 4, '#3a3f44'); R(x + 5, y + 5, 1, 4, '#3a3f44');
      R(x - 3, y, 12, 6, '#5d8fb0'); R(x - 3, y, 12, 1.6, 'rgba(255,255,255,.35)'); R(x - 3, y + 4.4, 12, 1.6, 'rgba(0,0,0,.25)');
      R(x, y - 1.5, 6, 1.5, '#3a3f44');
    };
    const panels = (x: number, y: number, cols: number, rows: number, c: string) => { // pin mặt trời
      const pw = 7;
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const px = x + k * (pw + 1), py = y + r * 5;
        R(px, py, pw, 4, c); R(px, py, pw, 1.2, 'rgba(140,185,255,.4)');
        ctx.strokeStyle = 'rgba(200,225,255,.45)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(px + pw / 2, py); ctx.lineTo(px + pw / 2, py + 4); ctx.stroke();
      }
    };
    const door = (x: number, h: number) => {
      R(x - 5, ty - h - 0.5, 10, h + 0.5, '#20262c'); R(x - 4, ty - h + 0.5, 8, h - 0.5, mixHex('#6b747d', '#aeb6bd', tier / 20));
      R(x - 4, ty - h * 0.6, 8, 0.8, 'rgba(0,0,0,.3)'); R(x + 2, ty - h * 0.5, 1.2, 1.2, '#d9dde1');
    };
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(tx, ty + 1.5, 30 + tier * 0.5, 4, 0, 0, 6.3); ctx.fill();

    const cottage = id === 'house_tent', villa = id === 'house_villa', box = id === 'house_container', bunk = id === 'house_bunker';
    const floors = box ? (tier >= 4 ? 2 : 1) : bunk ? (tier >= 5 ? 2 : 1) : (tier >= 3 ? 2 : 1);
    const hw = 23 + (tier >= 7 ? 3 : 0), H1 = 12, H2 = 11;
    const wall = cottage ? (tier >= 7 ? '#9aa0a4' : tier >= 4 ? '#a4553f' : '#8a6a46') : B.tent, wallD = mixHex(wall, '#000000', 0.3), wallL = mixHex(wall, '#ffffff', 0.14);
    const roof = cottage ? (tier >= 7 ? '#4c545c' : tier >= 4 ? '#7a3a30' : '#6a3b2c') : villa ? '#2a303a' : box ? mixHex(wall, '#000000', 0.25) : '#4c545c';
    const top = ty - H1 - (floors === 2 ? H2 : 0);
    steps(tx - 5, 10, tier >= 6 ? 3 : 2, bunk ? '#6a727a' : '#9a9a92');
    // tầng 1
    R(tx - hw, ty - H1, hw * 2, H1, wall); R(tx - hw, ty - H1, hw * 2, 1.4, wallL); R(tx - hw, ty - 1.5, hw * 2, 1.5, wallD);
    if (box) for (let x = tx - hw + 3; x < tx + hw; x += 3.6) R(x, ty - H1 + 1, 0.8, H1 - 2, 'rgba(0,0,0,.22)'); // gân tôn container
    if (bunk) { for (const rx of [tx - hw + 2, tx + hw - 3]) for (let y = ty - H1 + 2; y < ty - 2; y += 4) R(rx, y, 1, 1, '#aab2ba'); R(tx - hw, ty - H1 / 2, hw * 2, 0.8, 'rgba(0,0,0,.28)'); }
    if (villa) { R(tx - hw, ty - 3, hw * 2, 3, mixHex(wall, '#8a8a7a', 0.5)); } // chân tường đá
    if (tier >= 4) { R(tx - hw, ty - H1, 2.5, H1, wallD); R(tx + hw - 2.5, ty - H1, 2.5, H1, wallD); }
    // cửa sổ tầng 1 + cửa chính
    glass(tx - 16, ty - 10, 8, 5); glass(tx + 9, ty - 10, 8, 5);
    if (tier >= 5 && !villa) { for (const wx of [tx - 16, tx + 9]) for (let k = 0; k < 3; k++) R(wx, ty - 9 + k * 1.6, 8, 0.6, '#2d3338'); } // song sắt
    door(tx, H1 - 0.5);
    // tầng 2: lùi vào, có ban công + lan can
    if (floors === 2) {
      const y2 = ty - H1, w2 = hw - 2;
      R(tx - hw - 2, y2 - 1.5, hw * 2 + 4, 2.2, mixHex(wall, '#000000', 0.45)); // sàn nhô / mái hiên tầng 1
      R(tx - w2, y2 - H2, w2 * 2, H2 - 1.5, box ? mixHex(wall, '#ffffff', 0.06) : mixHex(wall, '#ffffff', 0.04));
      if (box) for (let x = tx - w2 + 3; x < tx + w2; x += 3.6) R(x, y2 - H2 + 1, 0.8, H2 - 4, 'rgba(0,0,0,.22)');
      R(tx - w2, y2 - H2, w2 * 2, 1.2, wallL);
      glass(tx - 12, y2 - 9, 9, 5); glass(tx + 3, y2 - 9, 9, 5);
      if (villa) R(tx - w2, y2 - H2 + 1, w2 * 2, 2, 'rgba(130,180,255,.25)'); // kính mặt dựng
      rail(tx - w2 - 2, tx + w2 + 2, y2 - 1.2, villa ? '#d8dde0' : '#2d3338'); // lan can ban công
      if (tier >= 6) { R(tx + w2 - 1, y2 - 1.5, 1.5, H1 - 2, wallD); } // cầu thang ngoài (xà)
    } else {
      R(tx - hw - 2, ty - H1 - 2, hw * 2 + 4, 2.6, mixHex(wall, '#000000', 0.45)); // mái hiên
    }
    // mái
    const ry = top - (floors === 2 ? 2 : 3);
    ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(tx - hw - 3, top); ctx.lineTo(tx - hw + 3, ry - 8); ctx.lineTo(tx + hw - 3, ry - 8); ctx.lineTo(tx + hw + 3, top); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(tx - hw - 3, top - 1.5, hw * 2 + 6, 1.5);
    const solar = villa || tier >= 8 || (!box && tier >= 7);
    if (solar) panels(tx - 22, ry - 7, tier >= 6 ? 4 : 3, 1, villa ? '#3c6fd0' : '#2a4a7a'); else { ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 0.6; ctx.beginPath(); for (let i = -5; i <= 5; i++) { ctx.moveTo(tx + i * 3.4, ry - 7); ctx.lineTo(tx + i * 4.2, top - 1); } ctx.stroke(); }
    // mái ngói/tôn: hàng ngói xếp so le (nhà thường/villa) hoặc gân tôn (container/hầm)
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 0.6; ctx.beginPath();
    for (let r = 0, yy = ry - 6; yy < top - 1; yy += 2.4, r++) { ctx.moveTo(tx - hw - 2 + (yy - ry) * 0.2, yy); ctx.lineTo(tx + hw + 2 - (yy - ry) * 0.2, yy); if (!box && !bunk) for (let xx = tx - hw + (r % 2) * 2; xx < tx + hw; xx += 4) { ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 2.4); } }
    ctx.stroke();
    if (!bunk) { // ống khói gạch + khói bay
      const cxh = tx + hw - 7, cyh = ry - 8;
      R(cxh, cyh - 8, 5, 9, '#6b4a3c'); R(cxh - 1, cyh - 10, 7, 2.4, '#4a3329'); R(cxh, cyh - 8, 1.4, 9, 'rgba(255,255,255,.15)');
      for (let k = 0; k < 4; k++) {
        const ph = (this.t * 0.35 + k / 4) % 1;
        ctx.globalAlpha = (1 - ph) * 0.45; ctx.fillStyle = mixHex('#d6d6d0', '#5a5f66', n);
        ctx.beginPath(); ctx.arc(cxh + 2.5 + Math.sin(ph * 6 + k) * 2 + ph * 7, cyh - 12 - ph * 26, 2 + ph * 4, 0, 6.3); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (cottage) tank(tx - 3, ry - 14); else if (tier >= 3) tank(tx + (solar ? 15 : 8), ry - 15);
    if ((tier >= 2 || cottage) && !solar) panels(tx - 20, ry - 7, 1 + (tier >= 5 ? 1 : 0), 1, '#2a4a7a'); // pin nhỏ cấp thấp
    if (tier >= 6) { ctx.strokeStyle = '#8a929a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(tx - 20, ry - 8); ctx.lineTo(tx - 20, ry - 20); ctx.stroke(); R(tx - 21, ry - 21, 2, 2, Math.sin(this.t * 4) > 0 ? '#ff5a4a' : '#6a2a26'); }
    if (bunk && tier >= 9) { R(tx + 18, ry - 12, 8, 4, '#3a424a'); R(tx + 22, ry - 14, 5, 1.5, '#20262c'); R(tx + 25, ry - 14, 6, 1, '#20262c'); } // ụ súng
    // đèn tường (sáng ban đêm)
    lamp(tx - hw - 1, ty - H1 + 2); lamp(tx + hw, ty - H1 + 2);
    if (floors === 2 && tier >= 6) { lamp(tx - hw + 1, ty - H1 - 9); lamp(tx + hw - 2, ty - H1 - 9); }
  }

  /** Vầng sáng ấm ban đêm vẽ bằng sprite gradient dựng sẵn: lửa trại, cửa sổ nhà, đèn pha ở bốn góc rào. */
  private drawLights(ctx: CanvasRenderingContext2D) {
    const n = this.nightAmt;
    if (n < 0.04) return;
    const { fx0, fx1, fy0, fy1, t } = this, B = this.look.base, sp = this.sprite(`glow:${B.glow}`, () => [B.glow, 1]);
    const [tx, ty] = this.housePos(), cx = (fx0 + fx1) / 2, cy = fy0 + (fy1 - fy0) * 0.52;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const L = (x: number, y: number, r: number, a: number) => { ctx.globalAlpha = Math.min(1, a * n); ctx.drawImage(sp, x - r, y - r, r * 2, r * 2); };
    L(cx, cy - 5, 78 + Math.sin(t * 9) * 4, 0.5);
    L(tx - 12, ty - 6, 20, 0.5); L(tx + 12, ty - 6, 20, 0.5); L(tx, ty + 4, 26, 0.3);
    L(tx - 24, ty - 8, 16, 0.4); L(tx + 24, ty - 8, 16, 0.4); if (this.houseLv >= 4) { L(tx - 14, ty - 19, 14, 0.35); L(tx + 14, ty - 19, 14, 0.35); }
    for (const v of this.machines) { // ánh chớp nòng + tia lửa ụ phòng thủ
      if (v.status !== 'ok' || this.t - (this.firedAt.get(v.m.id) ?? -9) > 0.35) continue;
      const [x, y] = this.slotPos(v.m.slot), k = 1 - (this.t - (this.firedAt.get(v.m.id) ?? -9)) / 0.35;
      L(x, y - 4, 30 + k * 14, 0.9 * k);
      ctx.globalAlpha = n * k; ctx.fillStyle = '#ffe9a0';
      for (let q = 0; q < 5; q++) { const a = q * 1.9 + this.t * 20, d = (1 - k) * 16 + 3; ctx.fillRect(x + Math.cos(a) * d, y - 4 + Math.sin(a) * d * 0.7, 1.6, 1.6); }
    }
    for (const [x, y] of [[fx0 + 2, fy0 - 6], [fx1 - 2, fy0 - 6], [fx0 + 2, fy1 - 4], [fx1 - 2, fy1 - 4]]) { L(x, y + 6, 46, 0.32); ctx.globalAlpha = n; ctx.fillStyle = '#fff3c4'; ctx.fillRect(x - 1.5, y - 17, 3, 2); }
    ctx.restore();
  }

  private drawCamp(ctx: CanvasRenderingContext2D) {
    const { fx0, fx1, fy0, fy1, t } = this, w = fx1 - fx0, h = fy1 - fy0, B = this.look.base;
    const fx = fx0 + w / 2, fy = fy0 + h * 0.52, r = 40 + Math.sin(t * 9) * 3;
    ctx.globalAlpha = 0.5; ctx.drawImage(this.sprite(`glow:${B.glow}`, () => [B.glow, 1]), fx - r, fy - 6 - r, r * 2, r * 2); ctx.globalAlpha = 1;
    ctx.strokeStyle = '#4a3320'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx - 9, fy + 1); ctx.lineTo(fx + 9, fy - 3); ctx.moveTo(fx - 9, fy - 3); ctx.lineTo(fx + 9, fy + 1); ctx.stroke();
    const fl = (r: number, hh: number, col: string, ph: number) => {
      const j = Math.sin(t * 11 + ph) * 1.6, hj = hh + Math.sin(t * 14 + ph * 2) * 3;
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx - r, fy - 1);
      ctx.quadraticCurveTo(fx - r + j, fy - hj * 0.6, fx + j, fy - hj);
      ctx.quadraticCurveTo(fx + r + j, fy - hj * 0.6, fx + r, fy - 1); ctx.closePath(); ctx.fill();
    };
    fl(8, 20, B.fire[0], 0); fl(5.5, 15, B.fire[1], 1.7); fl(3, 9, B.fire[2], 3.1);
  }

  /** Luống cây (nằm trên mặt đất, vẽ trước mọi vật thể). */
  private drawFarm(ctx: CanvasRenderingContext2D) {
    const t = this.t;
    this.plots.forEach((st, i) => {
      const [x, y, size] = this.plotRect(i);
      ctx.fillStyle = '#3a2a18'; ctx.fillRect(x, y, size, size);
      ctx.strokeStyle = '#5b4a2c'; ctx.lineWidth = 1; ctx.strokeRect(x, y, size, size);
      ctx.strokeStyle = '#2a1e10'; ctx.beginPath();
      for (let r = 1; r < 3; r++) { ctx.moveTo(x + 2, y + (size * r) / 3); ctx.lineTo(x + size - 2, y + (size * r) / 3); }
      ctx.stroke();
      const mx = x + size / 2, my = y + size / 2;
      if (st === 'growing') {
        ctx.strokeStyle = '#5fa55a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mx, my + 5); ctx.lineTo(mx, my - 3); ctx.moveTo(mx, my); ctx.lineTo(mx - 4, my - 4); ctx.moveTo(mx, my - 1); ctx.lineTo(mx + 4, my - 5); ctx.stroke();
      } else if (st === 'ready') {
        ctx.fillStyle = `rgba(224,178,60,${0.25 + 0.2 * Math.sin(t * 4 + i)})`; ctx.fillRect(x, y, size, size);
        ctx.fillStyle = '#e0b23c'; ctx.beginPath(); ctx.arc(mx, my, size * 0.22, 0, 6.3); ctx.fill();
        ctx.fillStyle = '#5fa55a'; ctx.fillRect(mx - 1, my - size * 0.38, 2, size * 0.18);
      }
    });
  }

  /** Vòng chỉ điểm đích đến + đường chấm từ nhân vật tới đích. */
  private drawMark(ctx: CanvasRenderingContext2D) {
    const m = this.mark;
    if (!m || !this.path) return;
    const a = (this.t - m.t0) % 1, pulse = 0.5 + 0.5 * Math.sin((this.t - m.t0) * 8);
    ctx.save();
    ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(255,236,160,.45)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(this.px, this.py);
    for (const [x, y] of this.wps) ctx.lineTo(x, y);
    ctx.lineTo(m.x, m.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(255,226,120,${0.55 + 0.35 * pulse})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(m.x, m.y, 9, 4.5, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = `rgba(255,226,120,${0.5 * (1 - a)})`; ctx.beginPath(); ctx.ellipse(m.x, m.y, 9 + a * 10, 4.5 + a * 5, 0, 0, 7); ctx.stroke();
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number) {
    if (!this.hero) return;
    const sw = this.swing > 0, wk = this.work > 0;
    const pose: Pose = wk ? this.workKind : sw ? 'attack' : this.moving ? 'walk' : 'idle';
    const prog = wk ? 1 - this.work / BALANCE.player.workSec : 1 - this.swing;
    drawCharacter(ctx, this.hero, x, y + 1, 36, { pose, t: this.t, phase: this.walk, prog, dir: this.faceS >= 0 ? 1 : -1, view: 'side', night: this.nightAmt > 0.5 });
  }

  private drawZombie(ctx: CanvasRenderingContext2D, z: Zombie) {
    const { palette: p, size: s } = z.kind;
    const f = z.flash > 0;
    const c = (col: string) => (f ? (z.red ? '#ff3030' : '#fff') : col);
    const sw = Math.sin(z.phase * 2);
    ctx.save();
    ctx.translate(z.x, z.y);
    if (z.dying > 0) { ctx.globalAlpha = Math.max(0, z.dying / 0.6); ctx.rotate(0.6 * (1 - z.dying / 0.6) * z.dir); }
    ctx.scale(s * z.dir, s);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 1, 9, 3, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = c(p.dark);
    ctx.fillRect(-4 + sw * 2.5, -9, 3.5, 9); ctx.fillRect(0.5 - sw * 2.5, -9, 3.5, 9);
    ctx.fillStyle = c(p.cloth); ctx.fillRect(-5.5, -22, 11, 13);
    // tay vươn ra phía trước
    const clawing = z.claw ? Math.sin(z.phase * 6 + z.clawT * 8) * 2 : 0;
    ctx.fillStyle = c(p.skin);
    ctx.fillRect(3, -20 + sw * 0.8 + clawing, 11, 3); ctx.fillRect(2, -16 - sw * 0.8 - clawing, 11, 3);
    ctx.beginPath(); ctx.arc(1.5, -27, 5.6, 0, 6.3); ctx.fill();
    if (!f) { ctx.fillStyle = p.eye; ctx.fillRect(2.5, -29, 2.2, 2.2); ctx.fillStyle = p.dark; ctx.fillRect(1, -24.5, 4, 1.2); }
    ctx.restore();
    if (z.hp > 0 && z.reward) {
      ctx.font = '12px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(z.reward.icon, z.x, z.y - 44 * s + Math.sin(this.t * 3 + z.phase) * 1.5);
    }
    if (z.hp > 0 && !z.night && z.shownHp < z.maxHp - 0.5) {
      const bw = 22 * Math.max(0.8, s), bx = z.x - bw / 2, by = z.y - 38 * s;
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = '#d4483b'; ctx.fillRect(bx, by, bw * Math.max(0, z.shownHp / z.maxHp), 3);
    }
  }
}
