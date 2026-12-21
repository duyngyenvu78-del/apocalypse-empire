import type { Appearance } from '@/systems/appearance';
import { kitOf, type KitCtx } from './characterKits';

/**
 * CharacterRenderer — MỘT bộ vẽ nhân vật duy nhất cho mọi màn (Căn cứ, Bản đồ, Công trình, Raid, Túi đồ, Hồ sơ,
 * Cửa hàng, Chọn nhân vật, avatar). Một bộ xương (đầu ≈ 1/7 chiều cao) vẽ theo LỚP:
 *   bóng → tóc sau → tay xa → chân xa → thân + trang phục + giáp → chân gần → đầu (mặt, tóc/mũ) → tay gần + vũ khí.
 * Mỗi khung được cache vào canvas offscreen theo (nhân vật, bộ đồ, trang bị, hướng, tư thế, khung đã lượng tử hoá, cỡ).
 * Nếu có ảnh/atlas trong public/assets/characters/ thì dùng ảnh (xem loadAtlas), không thì vẽ bằng code.
 */
export type Pose = 'idle' | 'walk' | 'attack' | 'repair' | 'harvest' | 'hurt';
export interface DrawOpts {
  pose?: Pose;
  /** Thời gian (giây) — cho thở/chớp mắt/trọng lượng khi đứng. */
  t?: number;
  /** Pha chu kỳ đi (rad). */
  phase?: number;
  /** Tiến độ 0..1 của đòn đánh / việc đang làm / cú đau. */
  prog?: number;
  /** Hướng nhìn khi nhìn ngang: 1 = phải, -1 = trái. */
  dir?: 1 | -1;
  /** 'side' = nhìn ngang (cảnh game), 'front' = nhìn chính diện (chân dung). */
  view?: 'side' | 'front';
  /** Góc ngắm màn hình (rad): tay cầm vũ khí chỉ về hướng đó. */
  aim?: number;
  /** Giơ vũ khí sẵn sàng (trong trận). */
  ready?: boolean;
  night?: boolean;
  /** 'portrait' = khung tight (chân dung lớn / avatar); mặc định khung rộng cho đòn đánh. */
  mode?: 'mini' | 'portrait';
}

export const mixHex = (a: string, b: string, t: number): string => {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const c = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(c(a, i) * (1 - t) + c(b, i) * t).toString(16).padStart(2, '0')).join('');
};
const dark = (c: string, t: number) => mixHex(c, '#000000', t);
const light = (c: string, t: number) => mixHex(c, '#ffffff', t);
const TAU = Math.PI * 2, clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const eio = (x: number) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const eout = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ============================== Khung vẽ / cache ============================== */
const BOX = { mini: { x0: -78, x1: 78, y0: -150, y1: 10 }, portrait: { x0: -58, x1: 58, y0: -124, y1: 8 } } as const;
export const BUST = { x0: -27, x1: 27, y0: -106, y1: -52 };
export const PORTRAIT_BOX = BOX.portrait;
const STEPS = 24, ASTEPS = 16;

interface Sprite { c: HTMLCanvasElement; k: number; box: { x0: number; x1: number; y0: number; y1: number }; px: number }
const cache = new Map<string, Sprite>();
let cachePx = 0;
const CACHE_LIMIT = 18_000_000;

const keyOf = (A: Appearance): string =>
  [A.gender, A.hairStyle, A.charId, A.outfitId, A.pal.skin, A.pal.hair, A.pal.body, A.pal.legs, A.pal.accent, A.gear.helmet, A.gear.armor, A.gear.boots, A.gear.accessory,
    A.gear.main?.type, A.gear.main?.color, A.gear.side?.type, A.gear.side?.color].join('|');

interface Frame { pose: Pose; f: number; dir: 1 | -1; fr: number; night: boolean; ready: boolean; aim: number | null }
function frameOf(o: DrawOpts): Frame {
  const pose = o.pose ?? 'idle', view = o.view ?? 'side';
  let f = 0;
  if (pose === 'idle') f = Math.floor((((o.t ?? 0) / 3.8) % 1 + 1) % 1 * STEPS);
  else if (pose === 'walk') f = Math.floor((((o.phase ?? 0) / TAU) % 1 + 1) % 1 * STEPS);
  else f = Math.min(STEPS - 1, Math.floor(clamp01(o.prog ?? 0) * STEPS));
  const aim = o.aim == null ? null : Math.round((((o.aim % TAU) + TAU) % TAU) / TAU * ASTEPS * 2);
  return { pose, f, dir: view === 'front' ? 1 : (o.dir ?? 1), fr: view === 'front' ? 1 : 0, night: !!o.night, ready: !!o.ready, aim };
}

function getSprite(A: Appearance, pxH: number, o: DrawOpts): Sprite {
  const fr = frameOf(o), mode = o.mode ?? 'mini', box = BOX[mode];
  const key = `${keyOf(A)}#${mode}#${pxH}#${fr.pose}${fr.f}${fr.dir}${fr.fr}${fr.night ? 'n' : ''}${fr.ready ? 'r' : ''}${fr.aim ?? ''}`;
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const k = pxH / 100, w = Math.ceil((box.x1 - box.x0) * k), h = Math.ceil((box.y1 - box.y0) * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.scale(k, k); g.translate(-box.x0, -box.y0);
  paint(g, A, fr, o);
  const sp: Sprite = { c, k, box, px: w * h };
  cache.set(key, sp); cachePx += sp.px;
  for (const [kk, v] of cache) { if (cachePx <= CACHE_LIMIT) break; cache.delete(kk); cachePx -= v.px; }
  return sp;
}

/** Số điểm ảnh/đơn vị tối đa (devicePixelRatio ≤ 2 do nơi gọi đặt canvas; ở đây chặn cỡ sprite). */
const clampPx = (v: number) => Math.max(24, Math.min(560, Math.ceil(v / 8) * 8));

/**
 * Vẽ nhân vật có CHÂN tại (x,y), cao `height` (đơn vị của ctx hiện tại). Dùng trong mọi canvas của game.
 */
export function drawCharacter(ctx: CanvasRenderingContext2D, A: Appearance, x: number, y: number, height: number, o: DrawOpts = {}) {
  const m = ctx.getTransform(), scale = Math.hypot(m.a, m.b) || 1;
  const sp = getSprite(A, clampPx(height * scale), o);
  const u = height / (sp.k * 100);
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sp.c, x + sp.box.x0 * height / 100, y + sp.box.y0 * height / 100, sp.c.width * u, sp.c.height * u);
  ctx.restore();
}

/** Vẽ vào canvas đích một vùng (đơn vị hình nhân) — cho chân dung lớn và avatar. */
export function drawCharacterRegion(ctx: CanvasRenderingContext2D, A: Appearance, region: { x0: number; x1: number; y0: number; y1: number },
  dx: number, dy: number, dw: number, dh: number, o: DrawOpts = {}) {
  const pxPerUnit = dw / (region.x1 - region.x0);
  const sp = getSprite(A, clampPx(pxPerUnit * 100), { ...o, mode: 'portrait', view: o.view ?? 'front' });
  const k = sp.k;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sp.c, (region.x0 - sp.box.x0) * k, (region.y0 - sp.box.y0) * k, (region.x1 - region.x0) * k, (region.y1 - region.y0) * k, dx, dy, dw, dh);
  ctx.restore();
}

/* ============================== Ảnh / atlas tuỳ chọn ============================== */
/**
 * public/assets/characters/<charId>.json  = { frameW, frameH, poses: { idle:{row,frames}, walk:{row,frames}, ... } } (nhìn phải, cột = khung)
 * public/assets/characters/<charId>.png   = atlas (hoặc ảnh đơn nếu không có json). Không có file → vẽ bằng code.
 * Atlas thay phần thân/trang phục; ảnh đơn dùng cho chân dung chính diện.
 */
interface Atlas { img: HTMLImageElement; meta: { frameW: number; frameH: number; poses: Record<string, { row: number; frames: number }> } | null }
const atlases = new Map<string, Atlas | 'loading' | null>();
const ASSET = () => `${import.meta.env.BASE_URL}assets/characters/`;
export function loadAtlas(id: string): Atlas | null {
  const hit = atlases.get(id);
  if (hit === 'loading' || hit === null) return null;
  if (hit) return hit;
  atlases.set(id, 'loading');
  const img = new Image();
  img.onload = () => {
    fetch(`${ASSET()}${id}.json`).then((r) => (r.ok && /json/i.test(r.headers.get('content-type') ?? '') ? r.json() : null)).catch(() => null)
      .then((meta) => { atlases.set(id, { img, meta }); cache.clear(); cachePx = 0; });
  };
  img.onerror = () => atlases.set(id, null);
  img.src = `${ASSET()}${id}.png`;
  return null;
}
function paintAtlas(g: CanvasRenderingContext2D, A: Appearance, fr: Frame): boolean {
  const at = loadAtlas(A.charId);
  if (!at) return false;
  const { img, meta } = at;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (meta) {
    const p = meta.poses[fr.pose] ?? meta.poses.idle;
    if (!p) return false;
    sw = meta.frameW; sh = meta.frameH; sx = (fr.f % p.frames) * sw; sy = p.row * sh;
  } else if (fr.fr !== 1) return false;
  const hgt = 100, wid = hgt * sw / sh;
  g.save(); g.scale(fr.dir, 1);
  g.drawImage(img, sx, sy, sw, sh, -wid / 2, -hgt, wid, hgt);
  g.restore();
  return true;
}

/* ============================== Hình học cơ thể ============================== */
interface Limb { a: number; b: number }                // góc (rad) trong khung thân/hông, dương = ra trước
interface Rig {
  lean: number; tilt: number; crouch: number; dx: number; chest: number; lift: number;
  arms: [Limb, Limb]; legs: [Limb, Limb];             // [xa, gần]; arms: a = vai, b = khuỷu; legs: a = hông, b = gối
  expr: 'calm' | 'effort' | 'hurt'; blink: boolean; shake: number;
}

function solve(fr: Frame, A: Appearance): Rig {
  const p = fr.f / STEPS, pose = fr.pose;
  const r: Rig = { lean: 0, tilt: 0, crouch: 0, dx: 0, chest: 0, lift: 0, arms: [{ a: 0.1, b: 0.25 }, { a: 0.12, b: 0.25 }], legs: [{ a: 0, b: 0.05 }, { a: 0, b: 0.05 }], expr: 'calm', blink: false, shake: 0 };
  const idleBase = () => {
    const br = Math.sin(p * TAU), sh = Math.sin(p * TAU * 2 + 0.7);
    r.chest = br; r.lift = br * 0.5; r.dx = Math.sin(p * TAU) * 1.1 + sh * 0.2;
    r.lean = 0.015 + br * 0.008; r.tilt = Math.sin(p * TAU + 1.3) * 0.03;
    r.legs = [{ a: -0.03 + 0.05 * Math.sin(p * TAU), b: 0.1 + 0.08 * Math.max(0, Math.sin(p * TAU)) }, { a: 0.04 - 0.04 * Math.sin(p * TAU), b: 0.05 }];
    r.arms = [{ a: 0.08 + 0.05 * br + sh * 0.02, b: 0.22 }, { a: 0.1 - 0.05 * br + sh * 0.02, b: 0.24 }];
    r.blink = fr.f === 11;
  };
  if (pose === 'idle') idleBase();
  else if (pose === 'walk') {
    const ph = p * TAU, leg = (q: number): Limb => ({ a: 0.62 * Math.sin(q), b: 0.1 + 0.8 * Math.pow(Math.max(0, Math.cos(q) + 0.05), 1.15) });
    r.legs = [leg(ph + Math.PI), leg(ph)];
    const sw = Math.sin(ph);
    r.arms = [{ a: 0.5 * sw, b: 0.25 + 0.4 * Math.max(0, sw) }, { a: -0.5 * sw, b: 0.25 + 0.4 * Math.max(0, -sw) }];
    r.lean = 0.08 + 0.015 * Math.cos(ph * 2); r.tilt = -0.025 * Math.sin(ph * 2); r.chest = 0.3 * Math.cos(ph * 2); r.dx = 0.4 * Math.sin(ph);
  } else if (pose === 'attack') {
    const t = p, w = eio(t / 0.28), h = eout((t - 0.28) / 0.22), b = eio((t - 0.5) / 0.5);
    if (A.gear.main?.type === 'gun') {
      const raise = eio(t / 0.15) * (1 - eio((t - 0.65) / 0.35)), kick = Math.max(0, 1 - t / 0.2);
      r.arms[1] = { a: 0.12 + 1.33 * raise - 0.22 * kick, b: 0.15 }; r.arms[0] = { a: 1.25 * raise + 0.1, b: 0.5 };
      r.lean = 0.05 * raise - 0.07 * kick; r.legs = [{ a: -0.2 * raise, b: 0.15 }, { a: 0.18 * raise, b: 0.2 }]; r.crouch = 0.06 * raise;
    } else {
      let a = lerp(0.15, -2.0, w); a = lerp(a, 1.55, h); a = lerp(a, 0.15, b);
      let e = lerp(0.3, 1.25, w); e = lerp(e, 0.25, h); e = lerp(e, 0.3, b);
      r.arms[1] = { a, b: e }; r.arms[0] = { a: 0.35 * w - 0.5 * h * (1 - b), b: 0.6 };
      let l = lerp(0, -0.28, w); l = lerp(l, 0.32, h); l = lerp(l, 0, b); r.lean = l;
      r.tilt = -0.1 * w * (1 - h) + 0.08 * h * (1 - b);
      r.legs = [{ a: -0.35 * h * (1 - b) - 0.1, b: 0.25 }, { a: 0.4 * h * (1 - b) + 0.1 * w, b: 0.35 * h + 0.1 }];
      r.crouch = 0.12 * w + 0.1 * h * (1 - b);
    }
    r.expr = 'effort'; r.chest = 0.6;
  } else if (pose === 'repair' || pose === 'harvest') {
    const env = Math.sin(Math.PI * clamp01(p)), reps = pose === 'repair' ? 5 : 3, w = Math.sin(p * TAU * reps);
    const e = eio(env * 1.6);
    r.crouch = (pose === 'repair' ? 0.5 : 0.7) * e; r.lean = (pose === 'repair' ? 0.32 : 0.62) * e; r.tilt = 0.15 * e;
    r.legs = [{ a: 0.55 * r.crouch + 0.08, b: 1.5 * r.crouch }, { a: 0.9 * r.crouch - 0.05, b: 1.7 * r.crouch }];
    if (pose === 'repair') { r.arms[1] = { a: 0.55 + 0.55 * w * e + 0.4 * (1 - e), b: 1.0 + 0.5 * w * e }; r.arms[0] = { a: 0.7 * e, b: 0.9 * e + 0.2 }; }
    else { const dig = 0.5 + 0.55 * Math.sin(p * TAU * reps + 1); r.arms[1] = { a: dig * e + 0.1 * (1 - e), b: 0.35 * e + 0.2 }; r.arms[0] = { a: (0.9 - dig * 0.4) * e, b: 0.3 + 0.2 * e }; }
    r.expr = 'effort'; r.chest = Math.sin(p * TAU * 2);
  } else if (pose === 'hurt') {
    const f = Math.pow(1 - clamp01(p * 1.15), 2), sh = Math.sin(p * 40) * f;
    r.lean = -0.34 * f; r.tilt = -0.28 * f; r.dx = -3 * f + sh; r.crouch = 0.18 * f; r.expr = 'hurt'; r.shake = sh;
    r.arms = [{ a: -0.6 * f + 0.1, b: 0.7 * f + 0.2 }, { a: -0.9 * f + 0.1, b: 0.9 * f + 0.2 }];
    r.legs = [{ a: 0.2 * f, b: 0.4 * f }, { a: -0.25 * f, b: 0.2 * f }];
  }
  return r;
}

/* ============================== Vẽ nguyên thủy ============================== */
function seg(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, w1: number, w2: number, col: string, rimCol?: string) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const m = g.createLinearGradient(x1 - nx * w1 / 2, y1 - ny * w1 / 2, x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  m.addColorStop(0, light(col, 0.14)); m.addColorStop(0.55, col); m.addColorStop(1, dark(col, 0.28));
  g.fillStyle = m;
  g.beginPath();
  g.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); g.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2);
  g.arc(x2, y2, w2 / 2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true);
  g.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); g.arc(x1, y1, w1 / 2, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true);
  g.fill();
  if (rimCol) { g.strokeStyle = rimCol; g.lineWidth = 0.5; g.beginPath(); g.moveTo(x1 - nx * (w1 / 2 - 0.3), y1 - ny * (w1 / 2 - 0.3)); g.lineTo(x2 - nx * (w2 / 2 - 0.3), y2 - ny * (w2 / 2 - 0.3)); g.stroke(); }
}
const ell = (g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };

/** Đầu + tóc: vẽ ở toạ độ đầu (0,0 = tâm đầu; cao ~14.3). */
function drawHead(g: CanvasRenderingContext2D, A: Appearance, fr: Frame, rig: Rig, rim: string, part: 'back' | 'front') {
  const F = A.gender === 'female', skin = A.pal.skin, fv = fr.fr, sd = 1 - fv;
  const hw = lerp(7.0, F ? 5.7 : 6.3, fv), hh = 7.3, sx = sd * 1.2;
  const hair = A.pal.hair, hairD = dark(hair, 0.35), hairL = light(hair, 0.28), helmet = A.gear.helmet;
  const back = (): void => {
    // phần tóc phía sau đầu (đuôi, dài, bím, búi)
    g.fillStyle = hairD;
    const s = A.hairStyle, bk = -sd * 4.5, wv = 0.5 + 0.5 * fv;
    if (F) {
      if (s === 0) { g.beginPath(); g.moveTo(bk - 4, -4); g.bezierCurveTo(bk - 13 - sd * 4, -6, bk - 14 - sd * 5, 12, bk - 9 - sd * 4 + rig.shake, 24); g.bezierCurveTo(bk - 5, 14, bk - 2, 5, bk, 2); g.fill(); }
      else if (s === 1) { g.beginPath(); g.moveTo(bk - hw * wv - 1, -4); g.lineTo(bk + hw * wv + 1, -4); g.lineTo(bk + hw * wv + 2, 22); g.quadraticCurveTo(bk, 25, bk - hw * wv - 2, 22); g.fill(); }
      else if (s === 2) { g.beginPath(); g.moveTo(bk - hw * wv - 1.5, -4); g.lineTo(bk + hw * wv + 1.5, -4); g.lineTo(bk + hw * wv + 1, 6.5); g.lineTo(bk - hw * wv - 1, 6.5); g.fill(); }
      else if (s === 3) { g.beginPath(); g.moveTo(bk - 3, -3); g.bezierCurveTo(bk - 11, 2, bk - 9, 16, bk - 6, 30); g.lineTo(bk - 1, 28); g.bezierCurveTo(bk - 2, 14, bk, 6, bk + 1, 0); g.fill(); g.strokeStyle = hair; g.lineWidth = 0.7; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(bk - 9 + i * 0.4, 6 + i * 4); g.lineTo(bk - 3, 8 + i * 4); g.stroke(); } }
      else { ell(g, bk - 1, -10.5, 4.2, 3.6); g.fill(); }
    } else if (s === 4) { g.beginPath(); g.moveTo(bk - hw * wv, -3); g.lineTo(bk + hw * wv, -3); g.lineTo(bk + hw * wv - 1, 10); g.quadraticCurveTo(bk, 13, bk - hw * wv + 1, 10); g.fill(); }
  };
  const cap = (): void => {
    const s = A.hairStyle, top = -hh - 0.9;
    const g2 = g.createLinearGradient(0, top, 0, 2); g2.addColorStop(0, hairL); g2.addColorStop(0.35, hair); g2.addColorStop(1, hairD);
    g.fillStyle = g2;
    g.beginPath();
    g.moveTo(-hw - 0.7 - sx, -1.5); g.bezierCurveTo(-hw - 1.2 - sx, top - 1.5, hw + 1.2 - sx, top - 1.5, hw + 0.7 - sx, -1.5);
    if (!F && s === 3) { g.lineTo(hw - 0.5, -4.8); g.quadraticCurveTo(0, -6.6, -hw + 0.5, -4.8); }          // húi cua
    else if (!F && s === 1) { g.lineTo(hw - 0.6, -4.2); g.lineTo(hw * 0.5, -5.6); g.lineTo(0, -4.4); g.lineTo(-hw * 0.5, -5.6); g.lineTo(-hw + 0.6, -4.2); }
    else if (!F && s === 2) { g.lineTo(hw, -3.6); g.quadraticCurveTo(hw * 0.2, -6.5, -hw * 0.8, -3.2); g.lineTo(-hw, -1.5); }
    else if (F && s === 4) { g.lineTo(hw - 0.4, -3.6); g.quadraticCurveTo(0, -5.4, -hw + 0.4, -3.6); }
    else { g.lineTo(hw - 0.2 + sd * 0.8, -3.2); g.quadraticCurveTo(hw * 0.3, -6.2, -hw * 0.6, -3.8); g.lineTo(-hw + 0.2, -1.2); }
    g.closePath(); g.fill();
    g.strokeStyle = hairL; g.globalAlpha = 0.5; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-hw * 0.5 - sx, top + 1.2); g.quadraticCurveTo(0, top - 0.4, hw * 0.45 - sx, top + 1.6); g.stroke(); g.globalAlpha = 1;
    if (!F && s === 1) { g.fillStyle = hair; g.beginPath(); g.moveTo(-hw * 0.9, top + 1.5); g.lineTo(-hw * 0.6, top - 5); g.lineTo(-hw * 0.2, top + 1); g.lineTo(hw * 0.1, top - 6); g.lineTo(hw * 0.4, top + 1); g.lineTo(hw * 0.8, top - 4); g.lineTo(hw * 0.9, top + 2); g.fill(); }
    if (F && s === 0) { g.fillStyle = rim; ell(g, -hw * (0.7 + sd * 0.4) - sx, -5.2, 1.2, 1.2); g.fill(); }
    if (F && (s === 1 || s === 3)) { g.fillStyle = hair; g.fillRect(-hw - 0.9 - sx, -2, 2, s === 1 ? 14 : 8); if (fv > 0.3) g.fillRect(hw - 1.1 - sx, -2, 2, s === 1 ? 14 : 8); }
    if (F && s === 2 && fv > 0.3) { g.fillStyle = hair; g.fillRect(hw - 1.4, -2, 2.4, 6.2); g.fillRect(-hw - 1, -2, 2.4, 6.2); }
    if (F && s === 4) { g.fillStyle = hair; ell(g, -1 - sd * 4, -hh - 4.2, 3.6, 3.3); g.fill(); }
  };
  if (part === 'back') { back(); return; }
  // cổ
  g.fillStyle = dark(skin, 0.2); g.fillRect(-2.6 * lerp(1.2, 1, fv), 4, 5.2 * lerp(1.2, 1, fv), 9.5);
  // tai
  g.fillStyle = dark(skin, 0.1);
  if (fv > 0.5) { ell(g, -hw - 0.3, 0.8, 1.3, 2.2); g.fill(); ell(g, hw + 0.3, 0.8, 1.3, 2.2); g.fill(); } else { ell(g, -1.5, 1, 1.5, 2.3); g.fill(); }
  // mặt (cằm nữ nhọn, nam vuông)
  const fg = g.createRadialGradient(-hw * 0.3, -2.5, 1, 0, 0, hh + 2); fg.addColorStop(0, light(skin, 0.1)); fg.addColorStop(1, dark(skin, 0.2));
  g.fillStyle = fg; g.beginPath();
  g.moveTo(-hw, -1.5); g.bezierCurveTo(-hw, -hh - 0.4, hw, -hh - 0.4, hw, -1.5);
  g.bezierCurveTo(hw + 0.1, 2.8, hw * (F ? 0.62 : 0.8), hh * (F ? 0.9 : 0.86), F ? 0 : hw * 0.4, hh);
  g.lineTo(F ? 0 : -hw * 0.4, hh); g.bezierCurveTo(-hw * (F ? 0.62 : 0.8), hh * (F ? 0.9 : 0.86), -hw - 0.1, 2.8, -hw, -1.5);
  g.fill();
  g.strokeStyle = 'rgba(30,12,6,.28)'; g.lineWidth = 0.45; g.stroke();
  if (sd > 0.5) { // nhìn nghiêng: mũi nhô + cằm
    g.fillStyle = skin; g.beginPath(); g.moveTo(hw - 0.3, -1.5); g.quadraticCurveTo(hw + 2.6, 1.4, hw - 0.1, 2.6); g.fill(); g.stroke();
  }
  // đường nét: mắt, mày, mũi, miệng
  const ex = sd * 2.6, esp = lerp(0.2, 3.1, fv), ey = -0.5;
  const eye = (cx: number) => {
    if (rig.expr === 'hurt' || rig.blink) { g.strokeStyle = '#1a0f0a'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(cx - 1.4, ey + 0.2); g.quadraticCurveTo(cx, ey + (rig.expr === 'hurt' ? -0.9 : 0.7), cx + 1.4, ey + 0.2); g.stroke(); return; }
    g.fillStyle = '#f4efe8'; ell(g, cx, ey, 1.55, F ? 1.2 : 1.0); g.fill();
    g.fillStyle = F ? '#4a3220' : '#3a2a1c'; ell(g, cx + sd * 0.4, ey, 0.85, 0.85); g.fill();
    g.fillStyle = '#0a0604'; ell(g, cx + sd * 0.4, ey, 0.4, 0.4); g.fill();
    g.fillStyle = '#fff'; ell(g, cx + sd * 0.4 - 0.3, ey - 0.35, 0.28, 0.28); g.fill();
    g.strokeStyle = '#1a0f0a'; g.lineWidth = F ? 0.7 : 0.5; g.beginPath(); g.moveTo(cx - 1.6, ey - 0.2); g.quadraticCurveTo(cx, ey - 1.7, cx + 1.6, ey - 0.3); g.stroke();
  };
  eye(ex - esp); if (fv > 0.45) eye(ex + esp); else eye(ex + 1.6);
  g.strokeStyle = dark(hair, 0.15); g.lineWidth = F ? 0.55 : 0.85; g.lineCap = 'round';
  const brow = (cx: number, inner: number) => { g.beginPath(); const lift = rig.expr === 'hurt' ? -0.9 : rig.expr === 'effort' ? 0.6 : 0; g.moveTo(cx - 1.7, -2.5 + lift * (inner < 0 ? 1 : -0.4) - (F ? 0.3 : 0)); g.lineTo(cx + 1.7, -2.6 + lift * (inner > 0 ? 1 : -0.4) - (F ? 0.3 : 0)); g.stroke(); };
  brow(ex - esp, 1); if (fv > 0.45) brow(ex + esp, -1);
  g.strokeStyle = dark(skin, 0.3); g.lineWidth = 0.5;
  if (fv > 0.45) { g.beginPath(); g.moveTo(ex, 0.2); g.lineTo(ex - 0.5, 2.5); g.quadraticCurveTo(ex, 3, ex + 0.6, 2.5); g.stroke(); }
  const my = 4.6, mo = rig.expr === 'hurt' ? 1.1 : rig.expr === 'effort' ? 0.5 : 0;
  const mx = sd * 3.4;
  if (mo > 0) { g.fillStyle = '#4a1612'; g.beginPath(); g.ellipse(mx, my + 0.3, 1.5 * lerp(0.8, 1, fv), mo, 0, 0, TAU); g.fill(); }
  else { g.strokeStyle = F ? '#b0485a' : '#7a3a2a'; g.lineWidth = F ? 0.9 : 0.7; g.beginPath(); g.moveTo(mx - 1.7 * lerp(0.7, 1, fv), my); g.quadraticCurveTo(mx, my + 0.8, mx + 1.7 * lerp(0.7, 1, fv), my); g.stroke(); }
  if (F && fv > 0.45) { g.fillStyle = 'rgba(230,110,120,.2)'; ell(g, ex - 3.6, 2.4, 1.7, 1); g.fill(); ell(g, ex + 3.6, 2.4, 1.7, 1); g.fill(); }
  if (!F && fv > 0.45) { g.fillStyle = 'rgba(0,0,0,.07)'; g.beginPath(); g.moveTo(-hw * 0.75, 3); g.quadraticCurveTo(0, hh * 1.05, hw * 0.75, 3); g.quadraticCurveTo(0, 5.5, -hw * 0.75, 3); g.fill(); }
  // viền sáng
  g.strokeStyle = rim; g.lineWidth = 0.55; g.beginPath(); g.arc(0, 0, hh, -2.2, -0.4); g.stroke();
  // tóc trước / mũ
  if (helmet) {
    const hg = g.createLinearGradient(-hw, -hh, hw, 0); hg.addColorStop(0, light(helmet, 0.3)); hg.addColorStop(0.5, helmet); hg.addColorStop(1, dark(helmet, 0.4));
    g.fillStyle = hg; g.beginPath(); g.moveTo(-hw - 1.4 - sx, 0.4); g.bezierCurveTo(-hw - 1.8 - sx, -hh - 3.4, hw + 1.8 - sx, -hh - 3.4, hw + 1.4 - sx, 0.4); g.lineTo(hw + 0.6, -0.4); g.lineTo(-hw - 0.6, -0.4); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-hw - 1.2 - sx, -3.6, (hw + 1.2) * 2, 1.6); g.fillStyle = rim; g.fillRect(-hw - 1.2 - sx, -3.6, (hw + 1.2) * 2, 0.6);
    g.fillStyle = 'rgba(255,255,255,.28)'; ell(g, -hw * 0.3 - sx, -hh - 0.6, 2.8, 1); g.fill();
    g.strokeStyle = dark(helmet, 0.3); g.lineWidth = 1.4; g.beginPath(); g.moveTo(-hw - 0.4, 0.4); g.lineTo(-hw, 6); if (fv > 0.45) { g.moveTo(hw + 0.4, 0.4); g.lineTo(hw, 6); } g.stroke();
  } else cap();
}

function weaponDraw(g: CanvasRenderingContext2D, type: string, color: string) {
  const metal = (_len: number, w: number) => { const m = g.createLinearGradient(0, -w, 0, w); m.addColorStop(0, '#f2f6fa'); m.addColorStop(0.5, '#b7c0ca'); m.addColorStop(1, '#6f7884'); return m; };
  if (type === 'gun') {
    g.fillStyle = '#23262b'; g.beginPath(); g.roundRect?.(-3, -2.2, 17, 4.2, 1); if (!g.roundRect) g.rect(-3, -2.2, 17, 4.2); g.fill();
    g.fillStyle = '#16181c'; g.fillRect(9, -1.4, 13, 2.2); g.fillStyle = color; g.fillRect(2, -2.2, 8, 0.9); g.fillStyle = '#2d3036'; g.fillRect(-2, 1.5, 3.4, 6.2);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-3, -2.2, 17, 0.7);
  } else if (type === 'sword') {
    g.fillStyle = '#4a2f1a'; g.fillRect(-4, -1.1, 6, 2.2); g.fillStyle = color; g.fillRect(1.5, -4, 2, 8);
    g.fillStyle = metal(30, 2); g.beginPath(); g.moveTo(3.5, -1.6); g.lineTo(28, -1.1); g.lineTo(33, 0); g.lineTo(28, 1.1); g.lineTo(3.5, 1.6); g.fill();
    g.strokeStyle = color; g.globalAlpha = 0.8; g.lineWidth = 0.4; g.beginPath(); g.moveTo(4, 0); g.lineTo(31, 0); g.stroke(); g.globalAlpha = 1;
  } else if (type === 'knife') {
    g.fillStyle = '#3a2616'; g.fillRect(-3.5, -1.2, 6, 2.4); g.fillStyle = color; g.fillRect(2, -2.6, 1.6, 5.2);
    g.fillStyle = metal(12, 2); g.beginPath(); g.moveTo(3.6, -1.7); g.lineTo(13, -0.6); g.lineTo(16, 0.7); g.lineTo(3.6, 1.7); g.fill();
  } else if (type === 'club') {
    const wg = g.createLinearGradient(0, -3, 0, 3); wg.addColorStop(0, '#8a6034'); wg.addColorStop(1, '#4a2e16');
    g.fillStyle = wg; g.beginPath(); g.moveTo(-3, -1.3); g.lineTo(18, -2.2); g.quadraticCurveTo(26, -3.6, 26, 0); g.quadraticCurveTo(26, 3.6, 18, 2.2); g.lineTo(-3, 1.3); g.fill();
    g.fillStyle = color; g.fillRect(14, -2.8, 1.6, 5.6); g.fillRect(19.5, -3, 1.2, 6);
  }
}

/* ============================== Lắp ráp toàn thân ============================== */
function paint(g: CanvasRenderingContext2D, A: Appearance, fr: Frame, o: DrawOpts) {
  const F = A.gender === 'female', P = A.pal, G = A.gear, fv = fr.fr, sd = 1 - fv;
  const night = fr.night, rim = night ? 'rgba(150,190,255,.55)' : 'rgba(255,238,200,.5)';
  const sf = 1 - 0.8 * fv;                               // độ "ra trước" của chi khi nhìn chính diện bị rút ngắn
  const rig = solve(fr, A);
  // bóng đổ dưới chân
  const sg = g.createRadialGradient(0, 0.5, 1, 0, 0.5, 26); sg.addColorStop(0, 'rgba(0,0,0,.5)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = sg; ell(g, 0, 0.8, 26, 5.4); g.fill();
  if (paintAtlas(g, A, fr)) return;
  g.save();
  if (fr.dir < 0 && fv < 1) g.scale(-1, 1);
  g.lineCap = 'round'; g.lineJoin = 'round';

  // --- kích thước ---
  const L1 = 23, L2 = 23, U1 = 16, U2 = 14, torso = 29;
  const tw = (a: number, b: number) => lerp(b, a, fv);   // (rộng, sâu)
  const SW = F ? tw(13.4, 6.2) : tw(16.4, 7.4), CW = F ? tw(11.8, 8.4) : tw(13.8, 9.2), WW = F ? tw(9.0, 6.4) : tw(10.8, 8.0), HW = F ? tw(13.8, 9.0) : tw(12.6, 8.6);
  const hipX = (s: number) => s * ((F ? 6.4 : 6.0) * fv + 1.3 * sd);
  const shX = (s: number) => s * ((F ? 11.2 : 13.6) * fv + 1.6 * sd);
  const { kit, tier: kTier, tc: kTc } = kitOf(A);
  const pants = kit.pants ?? P.legs, pantsD = dark(pants, 0.3), shirt = P.body;
  const ph01 = fr.f / STEPS;
  const kc: KitCtx = {
    g, fv, sd, F, ph: ph01, sw: Math.sin(ph01 * TAU) * (fr.pose === 'walk' ? 1 : 0.45), pulse: 0.5 + 0.5 * Math.sin(ph01 * TAU * 2),
    torso, SW, CW, WW, HW, body: P.body, legs: pants, accent: P.accent, skin: P.skin, hair: P.hair,
    tier: kTier, tc: kTc, rim: A.rim, hasHelmet: !!G.helmet, night,
  };
  kit.aura?.(kc);

  // --- pelvis: căn chân chạm đất ---
  const legPts = rig.legs.map((l, i) => {
    const a1 = Math.PI / 2 - (l.a + rig.crouch * 0.7), a2 = a1 + l.b + rig.crouch * 1.1 * (i ? 1 : 0.85);
    const kx = hipX(i ? 1 : -1) + Math.cos(a1) * L1 * sf, ky = 2.5 + Math.sin(a1) * L1;
    const sp = (i ? 1 : -1) * fv;
    return { a1, a2, kx: kx + sp * 1.0, ky, ax: kx + sp * 1.8 + Math.cos(a2) * L2 * sf, ay: ky + Math.sin(a2) * L2, hx: hipX(i ? 1 : -1) };
  });
  const reach = Math.max(legPts[0]!.ay, legPts[1]!.ay) + 4;
  const py = -reach + rig.lift * 0.4, px = rig.dx * (fv ? 0.5 : 1);
  g.translate(px, py);

  const boot = G.boots, bootBase = boot ?? '#22201e';
  const legDraw = (i: number) => {
    const lg = legPts[i]!, wTop = F ? 8.4 : 8.8, wMid = F ? 6.0 : 6.3, wAnk = F ? 3.8 : 4.1;
    seg(g, lg.hx, 2.5, lg.kx, lg.ky, wTop, wMid, i ? pants : pantsD, i ? 'rgba(255,255,255,.12)' : undefined);
    seg(g, lg.kx, lg.ky, lg.ax, lg.ay, wMid, wAnk, i ? pants : pantsD, i ? 'rgba(255,255,255,.1)' : undefined);
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(lg.kx - 2, lg.ky - 1.5); g.quadraticCurveTo(lg.kx, lg.ky + 0.4, lg.kx + 2, lg.ky - 1.5); g.stroke();
    // giày/ủng
    const len = 3 + 5.6 * sd + 1.2, shaft = boot ? 11 : 2.6;
    g.save(); g.translate(lg.ax, lg.ay); g.rotate(Math.max(-0.5, Math.min(1.1, (lg.a2 - Math.PI / 2) * 0.7)));
    if (boot) {
      const sx2 = -Math.cos(lg.a2) * shaft * sf, sy2 = -Math.sin(lg.a2) * shaft;
      seg(g, 0, 0, sx2, sy2, 6.2, 6.6, boot, 'rgba(255,255,255,.2)');
      g.strokeStyle = light(boot, 0.4); g.lineWidth = 0.7; g.beginPath(); g.moveTo(sx2 - 3.2, sy2); g.lineTo(sx2 + 3.2, sy2); g.stroke();
    }
    const fg = g.createLinearGradient(0, -2, 0, 3.4); fg.addColorStop(0, light(bootBase, 0.16)); fg.addColorStop(1, dark(bootBase, 0.35));
    g.fillStyle = fg; g.beginPath(); g.moveTo(-3.4 * (fv ? 1 : 1), -1.2); g.lineTo(0.4, -2.4); g.quadraticCurveTo(len + 1, -1.4, len + 1.6 + sd * 1.4, 1.8); g.lineTo(len + 1.2 + sd * 1.4, 3.4); g.lineTo(-3.4, 3.4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-3.4, 2.7, len + 5 + sd * 1.4, 0.8);
    g.restore();
    kit.leg?.(kc, i, lg);
  };

  // far leg + off-hand side items
  legDraw(0); legDraw(1);

  // --- thân (khung xoay theo lean) ---
  const aimUp = o.aim != null && (fr.pose === 'attack' || fr.ready);
  const arm = (i: number, front: boolean) => {
    const a = rig.arms[i]!, s = i ? 1 : -1, sx0 = shX(s), sy0 = -torso + 4;
    let a1 = Math.PI / 2 - a.a - s * 0.0, a2 = a1 - a.b;
    if (aimUp) {
      const ang = (fr.dir < 0 && fv < 1 ? Math.PI - o.aim! : o.aim!) - rig.lean;
      if (i === 1) {
        let sw = 0;
        if (fr.pose === 'attack' && G.main?.type !== 'gun') { const p = fr.f / STEPS, w = eio(p / 0.3), h = eout((p - 0.3) / 0.25), bk = eio((p - 0.6) / 0.4); sw = (-1.3 * w * (1 - h) + 1.3 * h) * (1 - bk); }
        else if (fr.pose === 'attack') sw = -0.2 * Math.max(0, 1 - fr.f / 4);
        a1 = ang + 0.05 + sw; a2 = ang + sw * 1.1;
      } else if (G.main?.type === 'gun') { a1 = ang + 0.3; a2 = ang + 0.1; }
    }
    const out = s * fv * U1 * 0.14;
    const ex = sx0 + out + Math.cos(a1) * U1 * sf, ey = sy0 + Math.sin(a1) * U1, hx = ex + out * 0.6 + Math.cos(a2) * U2 * sf, hy = ey + Math.sin(a2) * U2;
    const base = kit.sleeve ?? shirt, sleeve = G.armor && !kit.skipArmor ? mixHex(base, G.armor, 0.35) : base, uw = F ? 4.9 : 5.7, fw = F ? 3.6 : 4.2;
    seg(g, sx0, sy0, ex, ey, uw, uw * 0.84, i ? sleeve : dark(sleeve, 0.22), i ? 'rgba(255,255,255,.14)' : undefined);
    seg(g, ex, ey, hx, hy, fw, fw * 0.76, i ? P.skin : dark(P.skin, 0.2), i ? 'rgba(255,255,255,.1)' : undefined);
    g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 0.45; g.beginPath(); g.moveTo(ex - 1.8, ey - 0.6); g.quadraticCurveTo(ex, ey + 0.8, ex + 1.8, ey - 0.6); g.stroke();
    g.fillStyle = i ? P.skin : dark(P.skin, 0.2); ell(g, hx + Math.cos(a2) * 1.2, hy + Math.sin(a2) * 1.2, 2.5, 2.4); g.fill();
    if (kit.shoulder) kit.shoulder(kc, i, sx0, sy0, ex, ey);
    kit.forearm?.(kc, i, ex, ey, hx, hy);
    if (G.armor && !kit.skipArmor && !kit.shoulder) { // vai giáp
      const pg = g.createLinearGradient(sx0 - 6, sy0 - 4, sx0 + 6, sy0 + 5); pg.addColorStop(0, light(G.armor, 0.35)); pg.addColorStop(1, dark(G.armor, 0.4));
      g.fillStyle = pg; ell(g, sx0, sy0 - 0.2, F ? 5.4 : 7, 4.6); g.fill(); g.strokeStyle = rim; g.lineWidth = 0.5; g.stroke();
    }
    if (front && i === 1) { // vũ khí chính
      const m = G.main;
      if (m) {
        g.save(); g.translate(hx, hy);
        let ang = fv > 0.5 && !aimUp ? -1.25 : a2 + (m.type === 'gun' ? (aimUp ? 0 : -0.35) : -1.15);
        g.rotate(ang);
        weaponDraw(g, m.type, m.color);
        if (m.type === 'gun' && fr.pose === 'attack' && fr.f < 3) { const fl = g.createRadialGradient(24, 0, 0, 24, 0, 8); fl.addColorStop(0, 'rgba(255,245,170,.95)'); fl.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = fl; g.beginPath(); g.arc(24, 0, 8, 0, TAU); g.fill(); }
        g.restore();
        g.fillStyle = P.skin; ell(g, hx, hy, 2.3, 2.2); g.fill();
      }
    }
  };

  const headT = () => { g.translate(0, -torso - 4.2); g.rotate(rig.tilt - rig.lean * 0.6); g.translate(sd * 1.0, -8.2); };
  g.save(); g.rotate(rig.lean);
  // tóc sau (đuôi/dài/bím) nằm sau thân
  g.save(); headT(); drawHead(g, A, fr, rig, rim, 'back'); kit.headBack?.(kc); g.restore();
  kit.back?.(kc);
  // tay xa
  arm(0, false);
  // thân
  const path = new Path2D();
  const half = (y: number) => {
    if (y <= -torso + 1.5) return lerp(3.4 + 1, SW, clamp01((y + torso + 1) / 2.5));
    if (y <= -torso * 0.68) return lerp(SW, CW, (y + torso - 1.5) / (torso * 0.32 - 1.5));
    if (y <= -torso * 0.36) return lerp(CW, WW, (y + torso * 0.68) / (torso * 0.32));
    return lerp(WW, HW, clamp01((y + torso * 0.36) / (torso * 0.36 + 3.5)));
  };
  const ys: number[] = []; for (let y = -torso - 1; y <= 3.6; y += 1.6) ys.push(y);
  const chestOff = (y: number) => (sd * 1.4 * Math.max(0, 1 - Math.abs(y + torso * 0.65) / 8)) + (F ? sd * 1.8 * Math.max(0, 1 - Math.abs(y + torso * 0.62) / 5) : 0);
  path.moveTo(ys.map((y) => half(y) + chestOff(y))[0]!, ys[0]!);
  ys.forEach((y) => path.lineTo(half(y) + chestOff(y), y));
  for (let i = ys.length - 1; i >= 0; i--) path.lineTo(-half(ys[i]!), ys[i]!);
  path.closePath();
  g.save(); g.scale(1, 1 + rig.chest * 0.012);
  g.save(); g.clip(path);
  g.fillStyle = pants; g.fillRect(-30, -40, 60, 50);
  const sg2 = g.createLinearGradient(-SW, 0, SW, 0); sg2.addColorStop(0, light(shirt, 0.16)); sg2.addColorStop(0.5, shirt); sg2.addColorStop(1, dark(shirt, 0.35));
  g.fillStyle = sg2; g.fillRect(-30, -40, 60, 36.4);
  const vg = g.createLinearGradient(0, -torso, 0, 0); vg.addColorStop(0, 'rgba(255,255,255,.1)'); vg.addColorStop(0.6, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = vg; g.fillRect(-30, -40, 60, 44);
  // nếp vải
  g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 0.55;
  for (let i = 0; i < 3; i++) { const yy = -17 + i * 4.2; g.beginPath(); g.moveTo(-WW * 0.6, yy); g.quadraticCurveTo(0, yy + 1.8 + rig.lean * 6, WW * 0.6, yy + 0.4); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(-CW * 0.5, -22); g.quadraticCurveTo(-CW * 0.2, -13, -WW * 0.4, -6); g.stroke();
  g.fillStyle = dark(pants, 0.2); g.fillRect(-30, -4.4, 60, 3); g.fillStyle = A.pal.accent; g.fillRect(-30, -3.4, 60, 0.8);
  g.fillStyle = G.accessory ?? '#b9a56a'; g.fillRect(-1.8 * (fv ? 1 : 0.6) + sd * 0.8, -4.6, 3.6, 3.2);
  kit.torso?.(kc);
  // cổ áo
  if (!kit.torso) { g.strokeStyle = A.pal.accent; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-5.2 * fv - 1.6, -torso); g.quadraticCurveTo(0, -torso + 6.8, 5.2 * fv + 1.6, -torso); g.stroke(); }
  // giáp ngực
  if (G.armor && !kit.skipArmor) {
    const ag = g.createLinearGradient(-SW, 0, SW, 0); ag.addColorStop(0, light(G.armor, 0.38)); ag.addColorStop(0.5, G.armor); ag.addColorStop(1, dark(G.armor, 0.5));
    g.fillStyle = ag; g.beginPath(); g.moveTo(-SW - 1, -torso + 1); g.quadraticCurveTo(0, -torso - 2.4, SW + 1, -torso + 1); g.lineTo(CW + 1, -torso * 0.4); g.quadraticCurveTo(0, -torso * 0.22, -CW - 1, -torso * 0.4); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(0, -torso + 1); g.lineTo(0, -torso * 0.28); g.moveTo(-CW * 0.9, -torso * 0.52); g.quadraticCurveTo(0, -torso * 0.4, CW * 0.9, -torso * 0.52); g.stroke();
    g.strokeStyle = rim; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-SW, -torso + 0.6); g.quadraticCurveTo(0, -torso - 2, SW, -torso + 0.6); g.stroke();
    g.fillStyle = dark(G.armor, 0.15); g.fillRect(-WW, -torso * 0.24, WW * 2, 5.6); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(-WW, -torso * 0.24, WW * 2, 0.8);
  }
  if (F && fv > 0.5 && !G.armor) { g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-1, -20); g.quadraticCurveTo(0, -17, 1, -20); g.stroke(); }
  g.restore(); // clip
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.55; g.stroke(path);
  g.strokeStyle = rim; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-SW + 1, -torso + 1.5); g.quadraticCurveTo(0, -torso - 1.6, SW - 1, -torso + 1.5); g.stroke();
  g.restore(); // scale chest
  kit.over?.(kc);

  // phụ kiện (ba lô / đai chéo)
  if (G.accessory) {
    if (fv > 0.5) { g.strokeStyle = G.accessory; g.lineWidth = 2.4; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(-SW * 0.7, -torso + 1.2); g.lineTo(WW * 0.9, -3); g.stroke(); g.globalAlpha = 1; g.fillStyle = G.accessory; ell(g, -1, -17, 2.3, 2.3); g.fill(); }
    else { g.fillStyle = G.accessory; g.beginPath(); g.roundRect?.(-HW - 6, -torso + 4, 8, 18, 2.5); if (!g.roundRect) g.rect(-HW - 6, -torso + 4, 8, 18); g.fill(); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(-HW - 5.4, -torso + 11, 7, 1); }
  }
  // vũ khí phụ ở hông
  if (G.side) {
    const hx2 = fv > 0.5 ? -HW + 0.5 : 1.5;
    if (G.side.type === 'gun') { g.fillStyle = '#1d1f23'; g.fillRect(hx2 - 1, -3.8, 5.6, 8); g.fillStyle = G.side.color; g.fillRect(hx2, -3.2, 4, 1); }
    else { g.fillStyle = '#3a2616'; g.fillRect(hx2 - 0.5, -4, 2.6, 11); g.fillStyle = G.side.color; g.fillRect(hx2 - 1.4, -4.4, 4.4, 1.4); }
  }

  // đầu
  g.save(); headT(); drawHead(g, A, fr, rig, rim, 'front'); kit.headFront?.(kc); g.restore();
  g.restore(); // lean
  g.save(); g.rotate(rig.lean);
  arm(1, true);
  g.restore();
  g.restore();
  kit.fx?.(kc);

  // hiệu ứng đau: ám đỏ
  if (fr.pose === 'hurt') {
    g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(255,50,40,${0.3 * Math.pow(1 - fr.f / STEPS, 1.5)})`;
    g.fillRect(-90, -170, 180, 190); g.restore();
  }
  if (night) { g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(30,50,110,.16)'; g.fillRect(-90, -170, 180, 190); g.restore(); }
}
