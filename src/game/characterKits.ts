import { TIERS, TIER_ORDER } from '@/core/balance';
import type { Appearance } from '@/systems/appearance';

/**
 * Kit trang phục — lớp "thời trang" vẽ chồng lên bộ xương của characterRenderer.ts.
 * Mỗi class (Người sống sót / Lính / Bác sĩ / Kỹ sư / Thợ săn) có kiểu dáng & phụ kiện RIÊNG;
 * bậc của bộ đồ (fx_<class>_<bậc>) chỉ thêm chi tiết/viền sáng. 4 bộ Sử thi (epic_*) thay hẳn bằng thiết kế riêng.
 * Mọi hàm vẽ ở toạ độ khung thân (gốc ≈ hông, y âm = lên trên) hoặc khung đầu (gốc = tâm đầu), nhìn phải (fv = 0 ngang, 1 chính diện).
 */
export type ClassId = 'survivor' | 'soldier' | 'medic' | 'engineer' | 'hunter';
export type SetId = 'ember' | 'frost' | 'void' | 'aurum';

export interface KitCtx {
  g: CanvasRenderingContext2D;
  fv: number; sd: number; F: boolean;
  /** 0..1 chu kỳ hoạt họa; sw = lắc vải (-1..1); pulse = nhịp sáng (0..1). */
  ph: number; sw: number; pulse: number;
  torso: number; SW: number; CW: number; WW: number; HW: number;
  body: string; legs: string; accent: string; skin: string; hair: string;
  tier: number; tc: string; rim: string; hasHelmet: boolean; night: boolean;
}
export interface LegPts { hx: number; kx: number; ky: number; ax: number; ay: number }
export interface Kit {
  aura?(c: KitCtx): void;
  back?(c: KitCtx): void;
  torso?(c: KitCtx): void;
  over?(c: KitCtx): void;
  headBack?(c: KitCtx): void;
  headFront?(c: KitCtx): void;
  shoulder?(c: KitCtx, i: number, sx: number, sy: number, ex: number, ey: number): void;
  forearm?(c: KitCtx, i: number, ex: number, ey: number, hx: number, hy: number): void;
  leg?(c: KitCtx, i: number, l: LegPts): void;
  fx?(c: KitCtx): void;
  pants?: string; sleeve?: string; skipArmor?: boolean;
}

/* ------------------------------ tiện ích ------------------------------ */
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hx = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
const mix = (a: string, b: string, t: number): string => '#' + [0, 1, 2].map((i) => Math.round(hx(a, i) * (1 - t) + hx(b, i) * t).toString(16).padStart(2, '0')).join('');
const dk = (c: string, t: number) => mix(c, '#000000', t);
const lt = (c: string, t: number) => mix(c, '#ffffff', t);
const rgba = (c: string, a: number) => `rgba(${hx(c, 0)},${hx(c, 1)},${hx(c, 2)},${a})`;

function poly(g: CanvasRenderingContext2D, pts: number[][]) {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!))); g.closePath();
}
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
}
function circ(g: CanvasRenderingContext2D, x: number, y: number, r: number) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
/** Tô đa giác có chiều sáng (sáng góc trên-trái → tối góc dưới-phải) + viền đen mảnh + viền sáng tuỳ chọn. */
function plate(g: CanvasRenderingContext2D, pts: number[][], col: string, edge?: string, lw = 0.55) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x!); x1 = Math.max(x1, x!); y0 = Math.min(y0, y!); y1 = Math.max(y1, y!); }
  const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, lt(col, 0.3)); gr.addColorStop(0.5, col); gr.addColorStop(1, dk(col, 0.42));
  g.fillStyle = gr; poly(g, pts); g.fill();
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
  if (edge) { g.strokeStyle = edge; g.lineWidth = lw; g.stroke(); }
}
function glow(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a = 1, sy = 1) {
  g.save(); g.translate(x, y); g.scale(1, sy);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.45, rgba(col, a * 0.35)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore();
}
function line(g: CanvasRenderingContext2D, pts: number[][], col: string, w: number, a = 1) {
  g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!))); g.stroke(); g.restore();
}
/** Đường phát sáng 3 lớp (quầng – thân – lõi). */
function neon(g: CanvasRenderingContext2D, pts: number[][], col: string, w = 1, a = 1) {
  line(g, pts, col, w * 3.2, 0.22 * a); line(g, pts, col, w * 1.6, 0.6 * a); line(g, pts, lt(col, 0.7), w * 0.6, a);
}
/** Khúc chi có độ dày (găng, ủng, dây đai…). */
function thick(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, w1: number, w2: number, col: string) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const m = g.createLinearGradient(x1 - nx * w1 / 2, y1 - ny * w1 / 2, x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  m.addColorStop(0, lt(col, 0.2)); m.addColorStop(0.55, col); m.addColorStop(1, dk(col, 0.4));
  g.fillStyle = m; poly(g, [[x1 + nx * w1 / 2, y1 + ny * w1 / 2], [x2 + nx * w2 / 2, y2 + ny * w2 / 2], [x2 - nx * w2 / 2, y2 - ny * w2 / 2], [x1 - nx * w1 / 2, y1 - ny * w1 / 2]]); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.45; g.stroke();
}
/** Dải quấn ngang một khúc chi (băng gạc, đai, cổ tay áo) từ t0 → t1 dọc đoạn a→b. */
function band(g: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, t0: number, t1: number, w: number, col: string, stripes = 0, sc = 'rgba(0,0,0,.25)') {
  const x0 = lerp(ax, bx, t0), y0 = lerp(ay, by, t0), x1 = lerp(ax, bx, t1), y1 = lerp(ay, by, t1);
  thick(g, x0, y0, x1, y1, w, w, col);
  for (let i = 1; i <= stripes; i++) { const t = i / (stripes + 1), cx = lerp(x0, x1, t), cy = lerp(y0, y1, t), dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1; line(g, [[cx - (-dy / L) * w * 0.5, cy - (dx / L) * w * 0.5], [cx + (-dy / L) * w * 0.5, cy + (dx / L) * w * 0.5]], sc, 0.4); }
}
const cross = (g: CanvasRenderingContext2D, x: number, y: number, s: number, col: string, bg?: string) => {
  if (bg) { g.fillStyle = bg; circ(g, x, y, s * 0.95); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 0.35; g.stroke(); }
  g.fillStyle = col; g.fillRect(x - s * 0.22, y - s * 0.7, s * 0.44, s * 1.4); g.fillRect(x - s * 0.7, y - s * 0.22, s * 1.4, s * 0.44);
};
const star = (g: CanvasRenderingContext2D, x: number, y: number, r1: number, r2: number, n: number, rot = -Math.PI / 2) => {
  g.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = rot + (i * Math.PI) / n; i ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath();
};
const hw = (c: KitCtx) => lerp(7.0, c.F ? 5.7 : 6.3, c.fv);
const HH = 7.3;
const at = (c: KitCtx, front: number, side: number) => lerp(side, front, c.fv);

/* ============================== NGƯỜI SỐNG SÓT ============================== */
const survivor: Kit = {
  sleeve: undefined,
  back(c) {
    const { g, fv, HW, torso, tier, tc } = c;
    const cloth = '#5b4a30';
    if (fv < 0.5) {
      // ba lô sinh tồn + túi ngủ cuộn + nồi
      g.save(); g.translate(-HW - 1.5, -torso + 2);
      const bg = g.createLinearGradient(-9, 0, 2, 0); bg.addColorStop(0, dk(cloth, 0.25)); bg.addColorStop(0.6, cloth); bg.addColorStop(1, lt(cloth, 0.12));
      g.fillStyle = bg; rr(g, -10, 0, 12, 23, 3); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      g.fillStyle = dk(cloth, 0.2); rr(g, -10, 0, 12, 7, 3); g.fill();
      line(g, [[-10, 12], [2, 12]], 'rgba(0,0,0,.35)', 0.5); line(g, [[-8, 0], [-8, 23]], 'rgba(255,255,255,.12)', 0.6);
      g.fillStyle = '#6c7c58'; rr(g, -11.5, -4.5, 15, 5.4, 2.7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke();
      line(g, [[-7, -4.4], [-7, 0.9]], dk('#6c7c58', 0.4), 0.5); line(g, [[-2, -4.4], [-2, 0.9]], dk('#6c7c58', 0.4), 0.5);
      g.fillStyle = '#8a9096'; circ(g, -10.2, 15.5, 3.2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); line(g, [[-12, 14.2], [-8.4, 14.2]], 'rgba(255,255,255,.4)', 0.5);
      if (tier >= 2) { g.fillStyle = tc; g.fillRect(-4, 18.5, 5, 1.4); }
      if (tier >= 4) glow(g, -4, 7, 6, tc, 0.35);
      g.restore();
    } else {
      g.fillStyle = dk(cloth, 0.15); rr(g, -HW - 1, -torso - 1.5, HW * 2 + 2, 11, 3.5); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      g.fillStyle = '#6c7c58'; rr(g, -HW + 1, -torso - 4.5, HW * 2 - 2, 4.8, 2.4); g.fill(); g.stroke();
    }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, body, tier, tc } = c;
    const coat = mix(body, '#6a5a3c', 0.4), coatD = dk(coat, 0.3);
    const gr = g.createLinearGradient(-SW, 0, SW, 0); gr.addColorStop(0, lt(coat, 0.14)); gr.addColorStop(0.55, coat); gr.addColorStop(1, coatD);
    g.fillStyle = gr; g.fillRect(-30, -torso - 2, 60, torso + 5.2);
    if (fv > 0.5) {
      g.fillStyle = '#23201a'; poly(g, [[-2.2, -torso], [2.2, -torso], [1.6, 3.6], [-1.6, 3.6]]); g.fill();
      line(g, [[0, -torso + 1], [0, 3]], '#9aa0a6', 0.5, 0.8);
      line(g, [[-CW * 0.5, -22], [-WW * 0.55, -3]], 'rgba(0,0,0,.25)', 0.6); line(g, [[CW * 0.5, -22], [WW * 0.55, -3]], 'rgba(0,0,0,.25)', 0.6);
      g.fillStyle = dk(coat, 0.22); rr(g, 3.2, -9, 6.5, 5, 1); g.fill(); rr(g, -9.7, -9, 6.5, 5, 1); g.fill();
      line(g, [[3.2, -7.6], [9.7, -7.6]], 'rgba(0,0,0,.3)', 0.4); line(g, [[-9.7, -7.6], [-3.2, -7.6]], 'rgba(0,0,0,.3)', 0.4);
    } else {
      line(g, [[1.6, -torso + 2], [2.6, 3]], '#23201a', 1.6); line(g, [[1.6, -torso + 2], [2.6, 3]], '#9aa0a6', 0.35, 0.7);
      g.fillStyle = dk(coat, 0.22); rr(g, 2.4, -10, 5, 5.2, 1); g.fill(); line(g, [[2.4, -8.6], [7.4, -8.6]], 'rgba(0,0,0,.3)', 0.4);
    }
    // nếp áo khoác + vết bẩn
    g.fillStyle = 'rgba(0,0,0,.1)'; g.fillRect(-30, -2.4, 60, 3);
    g.fillStyle = rgbaOf(tc, tier >= 1 ? 0.9 : 0); if (tier >= 1) g.fillRect(-30, 1.6, 60, 0.9);
    // dây đeo chéo + túi băng gạc
    const sx = at(c, -CW * 0.7, -4), sy = -torso + 2, ex = at(c, WW * 0.9, 4.6), ey = -2.4;
    thick(g, sx, sy, ex, ey, 2.8, 2.8, '#3a2e20'); line(g, [[sx, sy], [ex, ey]], 'rgba(255,255,255,.14)', 0.4);
    g.fillStyle = '#b9a266'; rr(g, lerp(sx, ex, 0.5) - 1.2, lerp(sy, ey, 0.5) - 1.2, 2.4, 2.4, 0.6); g.fill();
    if (fv > 0.5) { // dây ba lô trước ngực
      thick(g, -CW * 0.55, -torso + 1, -CW * 0.45, -9, 2.6, 2.6, '#2f261b'); thick(g, CW * 0.55, -torso + 1, CW * 0.45, -9, 2.6, 2.6, '#2f261b');
    }
  },
  over(c) {
    const { g, fv, sd, SW, HW, torso, sw, tier, tc } = c;
    // khăn quàng cổ + đuôi khăn bay
    const sc = tier >= 3 ? mix('#a8402a', tc, 0.25) : '#a8402a';
    if (fv > 0.5) {
      g.fillStyle = sc; rr(g, -6.2, -torso - 3.2, 12.4, 5.6, 2.6); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.5; g.stroke();
      line(g, [[-5, -torso - 1.6], [5, -torso - 1.6]], dk(sc, 0.3), 0.5); line(g, [[-5, -torso + 0.2], [5, -torso + 0.2]], lt(sc, 0.2), 0.4);
      poly(g, [[1.5, -torso + 1.5], [5.8, -torso + 2], [5.2, -torso + 10 + sw * 0.8], [2.6, -torso + 9.2]]); g.fillStyle = dk(sc, 0.1); g.fill(); g.stroke();
    } else {
      g.fillStyle = sc; rr(g, -4, -torso - 3.4, 9, 5.6, 2.6); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.5; g.stroke();
      line(g, [[-3, -torso - 1.5], [4, -torso - 1.5]], dk(sc, 0.3), 0.5);
      poly(g, [[-3, -torso - 1], [-5, -torso + 1], [-12 + sw * 1.4, -torso + 9 + sw], [-14 + sw * 1.6, -torso + 6], [-9, -torso - 1.4]]); g.fillStyle = dk(sc, 0.12); g.fill(); g.stroke();
    }
    // mũ hoodie xếp sau gáy
    g.fillStyle = dk(mix(c.body, '#6a5a3c', 0.4), 0.15);
    if (fv > 0.5) { g.beginPath(); g.ellipse(0, -torso - 0.5, SW * 0.62, 3, 0, Math.PI, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; g.stroke(); }
    else { g.beginPath(); g.ellipse(-3.6 - sd * 0.5, -torso - 0.6, 5.2, 3.4, 0.3, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; g.stroke(); }
    // túi hông đeo chéo
    const bx = at(c, HW * 0.62, 1.8);
    g.fillStyle = '#6e5a38'; rr(g, bx, -9.2, 8.4, 9, 1.6); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
    g.fillStyle = dk('#6e5a38', 0.25); rr(g, bx, -9.2, 8.4, 3.6, 1.6); g.fill(); line(g, [[bx + 4.2, -7], [bx + 4.2, -5]], '#d2c28a', 0.9);
    // gấu áo viền theo bậc
    if (tier >= 2) { g.fillStyle = rgbaOf(tc, 0.9); g.fillRect(bx + 0.8, -0.8, 6.8, 0.7); }
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g } = c;
    band(g, ex, ey, hx2, hy2, 0.2, 0.62, 5.2, i ? '#e7e3d4' : '#c9c5b6', 3);
    if (c.tier >= 1) band(g, ex, ey, hx2, hy2, 0.62, 0.7, 5.4, c.tc);
  },
  headFront(c) {
    const { g, tier, tc, fv, sd } = c, w = hw(c);
    if (tier >= 2) { line(g, [[-w - 0.4 - sd * 1.2, -2.6], [w + 0.4 - sd * 1.2, -2.6]], tc, 0.9, 0.85); }
    void fv;
  },
};
const rgbaOf = (c: string, a: number) => (/^#[0-9a-f]{6}$/i.test(c) ? rgba(c, a) : c);

/* ================================== LÍNH ================================== */
const soldier: Kit = {
  pants: undefined,
  back(c) {
    const { g, fv, HW, torso, tc, tier } = c;
    g.fillStyle = '#242820';
    if (fv < 0.5) { rr(g, -HW - 5.5, -torso + 5, 7, 14, 1.6); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5; g.stroke(); line(g, [[-HW - 3, -torso + 5], [-HW - 3.4, -torso - 8]], '#1a1c18', 0.7); line(g, [[-HW - 4.5, -torso + 8], [-HW - 4.5, -torso + 17]], rgbaOf(tc, tier >= 2 ? 0.9 : 0.3), 0.6); }
    else { line(g, [[HW - 4, -torso], [HW - 3, -torso - 13]], '#1a1c18', 0.8); }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, body, tier, tc } = c;
    const cr = mix(body, '#2b3027', 0.4), crL = lt(cr, 0.14);
    const gr = g.createLinearGradient(-SW, 0, SW, 0); gr.addColorStop(0, lt(cr, 0.18)); gr.addColorStop(0.5, cr); gr.addColorStop(1, dk(cr, 0.42));
    g.fillStyle = gr; g.fillRect(-30, -torso + 1.6, 60, torso - 6.4);
    // lưới MOLLE
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 0.4;
    for (let y = -torso + 4; y < -6; y += 2.6) { g.beginPath(); g.moveTo(-30, y); g.lineTo(30, y); g.stroke(); }
    // tấm giáp ngực (nổi)
    if (fv > 0.5) {
      poly(g, [[-CW * 0.62, -torso + 4], [CW * 0.62, -torso + 4], [CW * 0.55, -10.5], [CW * 0.28, -8.5], [-CW * 0.28, -8.5], [-CW * 0.55, -10.5]]);
      g.fillStyle = crL; g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.6; g.stroke();
      line(g, [[-CW * 0.5, -torso + 5.2], [CW * 0.5, -torso + 5.2]], 'rgba(255,255,255,.2)', 0.5);
      g.fillStyle = rgbaOf(tc, 0.9); g.fillRect(-3, -21, 6, 1.6); if (tier >= 2) g.fillRect(-3, -18.2, 6, 0.9);
      // băng đạn
      for (let k = -1; k <= 1; k++) { const x = k * 6.4 - 2.7; g.fillStyle = '#1e221b'; rr(g, x, -9.4, 5.4, 6.4, 0.9); g.fill(); g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 0.45; g.stroke(); g.fillStyle = '#34392d'; g.fillRect(x, -9.4, 5.4, 1.5); g.fillStyle = tier >= 1 ? tc : '#a88a52'; g.fillRect(x + 1.2, -10.4, 3, 1.2); }
    } else {
      poly(g, [[0, -torso + 4], [SW + 1, -torso + 4], [SW + 1, -9], [0, -9]]); g.fillStyle = crL; g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.6; g.stroke();
      g.fillStyle = rgbaOf(tc, 0.9); g.fillRect(2.4, -21, 4, 1.4);
      for (let k = 0; k < 2; k++) { const x = 0.6 + k * 4.2; g.fillStyle = '#1e221b'; rr(g, x, -9.4, 3.8, 6.4, 0.9); g.fill(); g.strokeStyle = 'rgba(0,0,0,.65)'; g.lineWidth = 0.45; g.stroke(); g.fillStyle = tier >= 1 ? tc : '#a88a52'; g.fillRect(x + 0.6, -10.2, 2.6, 1.1); }
    }
    g.fillStyle = '#1c1f19'; g.fillRect(-30, -3.6, 60, 2.6); g.fillStyle = rgbaOf(tc, tier >= 3 ? 0.9 : 0.35); g.fillRect(-30, -3.6, 60, 0.6);
    void WW;
  },
  over(c) {
    const { g, fv, HW, tier, tc } = c;
    // bao súng hông
    const x = at(c, -HW - 0.5, -1);
    g.fillStyle = '#1a1c18'; rr(g, x - (fv > 0.5 ? 3.4 : 0), -4.6, 3.8, 9.5, 1.2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.45; g.stroke();
    if (tier >= 3) glow(g, 0, -17, 5, tc, 0.12);
  },
  shoulder(c, i, sx, sy) {
    const { g, tier, tc } = c, s = i ? 1 : 0.86, o = tier >= 3 ? tc : '#707a62';
    plate(g, [[sx - 6.4 * s, sy + 2.4 * s], [sx - 4.6 * s, sy - 3.8 * s], [sx + 4 * s, sy - 4.2 * s], [sx + 6.8 * s, sy + 1.4 * s], [sx + 4.6 * s, sy + 5 * s], [sx - 4 * s, sy + 5 * s]], '#4a5440', undefined);
    line(g, [[sx - 5.4 * s, sy - 2.6 * s], [sx + 3.6 * s, sy - 3.4 * s], [sx + 6 * s, sy + 1.2 * s]], rgbaOf(o, 0.9), 0.7);
    line(g, [[sx - 4.5 * s, sy + 0.8 * s], [sx + 5 * s, sy + 0.6 * s]], 'rgba(0,0,0,.4)', 0.5);
    if (tier >= 1) { g.fillStyle = rgbaOf(tc, 0.95); g.fillRect(sx - 1.6 * s, sy + 1.6 * s, 3.2 * s, 1.2); }
  },
  leg(c, _i, l) {
    const { g } = c;
    g.save(); g.translate(l.kx, l.ky + 0.4); plate(g, [[-3.4, -2.6], [3.4, -2.6], [3.8, 2.4], [0, 4], [-3.8, 2.4]], '#2c3226'); line(g, [[-2.4, -1.4], [2.4, -1.4]], 'rgba(255,255,255,.2)', 0.4); g.restore();
  },
  headFront(c) {
    const { g, fv, sd, tier, tc, hasHelmet } = c, w = hw(c), sx = sd * 1.2;
    const hc = mix(c.body, '#2f352a', 0.5);
    if (!hasHelmet) {
      const hg = g.createLinearGradient(-w, -HH - 4, w, 1); hg.addColorStop(0, lt(hc, 0.3)); hg.addColorStop(0.5, hc); hg.addColorStop(1, dk(hc, 0.45));
      g.fillStyle = hg; g.beginPath();
      g.moveTo(-w - 2.2 - sx, 1.6); g.bezierCurveTo(-w - 2.4 - sx, -HH - 5.4, w + 2.4 - sx, -HH - 5.4, w + 2.2 - sx, 1.0);
      g.lineTo(w + 1 + sd * 1.4, -1.6); g.lineTo(-w - 0.4, -2.6); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.55; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(-w * 0.25 - sx, -HH - 1.8, 3.4, 1, 0, 0, TAU); g.fill();
      // vành mũ + vải ngụy trang
      g.fillStyle = dk(hc, 0.4); g.fillRect(-w - 2.2 - sx, -3.4, (w + 2.4) * 2, 1.4); g.fillStyle = rgbaOf(tc, tier >= 1 ? 0.95 : 0.3); g.fillRect(-w - 2.2 - sx, -3.4, (w + 2.4) * 2, 0.5);
      // giá gắn kính nhìn đêm + đèn
      g.fillStyle = '#1a1c18'; const gx = at(c, -2.4, w - 1); rr(g, gx, -HH - 3.6, 4.8, 3.2, 0.8); g.fill();
      if (tier >= 2) { g.fillStyle = tc; g.fillRect(gx + 1, -HH - 2.8, 2.8, 0.9); }
      if (tier >= 4) { glow(g, 0, -HH - 4, 6, tc, 0.25); }
      // quai cằm
      line(g, [[-w - 0.6 - sx, -0.6], [-w + 1 - sx, 6.4]], '#15170f', 0.9); if (fv > 0.45) line(g, [[w + 0.6, -0.6], [w - 1, 6.4]], '#15170f', 0.9);
    }
    // kính tác chiến
    g.fillStyle = 'rgba(8,12,20,.78)';
    if (fv > 0.45) { rr(g, -w + 0.1, -2.9, w * 2 - 0.2, 3.7, 1.7); g.fill(); g.strokeStyle = '#0c0e0b'; g.lineWidth = 0.7; g.stroke(); line(g, [[-w * 0.7, -2], [-w * 0.2, -2]], rgbaOf(tc, 0.9), 0.5); line(g, [[0, -2.9], [0, 0.8]], '#0c0e0b', 0.7); }
    else { poly(g, [[-0.4, -2.8], [w + 2.6, -2.5], [w + 2.4, 0.6], [0.4, 1.0]]); g.fill(); g.strokeStyle = '#0c0e0b'; g.lineWidth = 0.7; g.stroke(); line(g, [[1.4, -1.7], [w, -1.7]], rgbaOf(tc, 0.9), 0.5); line(g, [[-0.4, -1.4], [-w - 1 - sx, -1.8]], '#0c0e0b', 0.8); }
  },
};

/* ================================== BÁC SĨ ================================== */
const RED = '#d4302b';
const medic: Kit = {
  sleeve: '#eef2ee',
  back(c) {
    const { g, fv, HW, torso } = c;
    if (fv < 0.5) {
      g.fillStyle = '#dfe5e2'; rr(g, -HW - 6.5, -torso + 5, 8.4, 14, 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      g.fillStyle = '#f6f8f6'; rr(g, -HW - 6.5, -torso + 5, 8.4, 3.4, 2); g.fill();
      cross(g, -HW - 2.3, -torso + 13.2, 3.4, RED);
    } else { g.fillStyle = '#dfe5e2'; rr(g, -HW * 0.7, -torso - 1, HW * 1.4, 8, 3); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.5; g.stroke(); }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, tier, tc } = c;
    const coat = '#f0f3f0', teal = '#4a93a4';
    const gr = g.createLinearGradient(-SW, 0, SW, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, coat); gr.addColorStop(1, '#aab4b2');
    g.fillStyle = gr; g.fillRect(-30, -torso - 2, 60, torso + 5.6);
    if (fv > 0.5) {
      g.fillStyle = teal; poly(g, [[-5.2, -torso - 1], [5.2, -torso - 1], [0.4, -10], [-0.4, -10]]); g.fill();
      line(g, [[-5.2, -torso], [-0.4, -10]], '#cfd8d6', 1.1); line(g, [[5.2, -torso], [0.4, -10]], '#cfd8d6', 1.1);
      line(g, [[0, -9.5], [0, 3]], 'rgba(0,0,0,.18)', 0.6); for (let y = -7; y < 2; y += 3.6) { g.fillStyle = '#9aa6a4'; circ(g, 0, y, 0.7); g.fill(); }
      g.fillStyle = '#dde4e2'; rr(g, 3.6, -9.6, 7, 5.6, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.4; g.stroke(); rr(g, -10.6, -9.6, 7, 5.6, 1); g.stroke();
      cross(g, -8.4, -19, 3.2, RED, '#ffffff');
      line(g, [[-WW * 0.7, -22], [-WW * 0.6, -4]], 'rgba(0,0,0,.1)', 0.6);
      if (tier >= 1) { line(g, [[-5.2, -torso], [-0.4, -10]], tc, 0.5, 0.9); line(g, [[5.2, -torso], [0.4, -10]], tc, 0.5, 0.9); }
    } else {
      g.fillStyle = teal; poly(g, [[3, -torso - 1], [6, -torso - 1], [4.6, -20], [3.2, -22]]); g.fill();
      line(g, [[2.6, -torso + 1], [3, 3]], 'rgba(0,0,0,.2)', 0.6);
      cross(g, 3.4, -17.6, 2.8, RED, '#ffffff');
      g.fillStyle = '#dde4e2'; rr(g, 2.4, -9.6, 5.2, 5, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.4; g.stroke();
      if (tier >= 1) line(g, [[3.6, -torso + 2], [5.6, -20]], tc, 0.5, 0.9);
    }
    void CW;
  },
  over(c) {
    const { g, fv, HW, torso, sw, tier, tc } = c;
    // vạt áo blouse
    const sk = '#e9eeea';
    const l = fv > 0.5 ? -HW - 0.6 : -HW + 0.2, r = fv > 0.5 ? HW + 0.6 : HW - 0.4;
    const gr = g.createLinearGradient(l, 0, r, 0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, sk); gr.addColorStop(1, '#9fa9a7');
    g.fillStyle = gr; g.beginPath(); g.moveTo(l, -4); g.lineTo(r, -4); g.lineTo(r + 1.4 + sw * 0.6, 9.5); g.quadraticCurveTo(0, 11.6, l - 1.4 + sw * 0.6, 9.5); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; g.stroke();
    if (fv > 0.5) line(g, [[0, -4], [0, 10.6]], 'rgba(0,0,0,.2)', 0.6);
    if (tier >= 2) line(g, [[l - 1, 8.6 + sw * 0.5], [r + 1, 8.6 + sw * 0.5]], tc, 0.8, 0.9);
    // ống nghe
    const sc = '#25282c';
    if (fv > 0.5) {
      g.strokeStyle = sc; g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(-4.4, -torso - 0.4); g.bezierCurveTo(-8, -torso + 10, 8, -torso + 10, 4.4, -torso - 0.4); g.stroke();
      g.beginPath(); g.moveTo(0, -torso + 7.2); g.quadraticCurveTo(2.6, -16, 5.6, -13); g.stroke();
      g.fillStyle = '#c9d0d4'; circ(g, 5.8, -12.4, 1.7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
    } else {
      g.strokeStyle = sc; g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(-2, -torso - 0.4); g.bezierCurveTo(-1, -torso + 8, 6.6, -torso + 8, 6.4, -17); g.stroke();
      g.fillStyle = '#c9d0d4'; circ(g, 6.6, -15.6, 1.7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
    }
    // túi cứu thương đeo hông (thập đỏ)
    const bx = at(c, HW * 0.55, 0.6);
    g.strokeStyle = '#1f2a2c'; g.lineWidth = 1.5; line(g, [[-30, -4.2], [30, -4.2]], '#1f2a2c', 1.5, 0.0);
    g.fillStyle = '#f7f9f7'; rr(g, bx, -7.4, 10.4, 9.6, 1.8); g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.55; g.stroke();
    g.fillStyle = '#dfe5e2'; rr(g, bx, -7.4, 10.4, 3, 1.8); g.fill();
    cross(g, bx + 5.2, -1.7, 3.6, RED);
    line(g, [[bx + 5.2, -7.4], [bx + 5.2, -9.4]], '#1f2a2c', 0.8);
  },
  shoulder(c, i, sx, sy, ex, ey) {
    const { g, tier, tc } = c;
    band(g, sx, sy, ex, ey, 0.34, 0.72, 5.6, '#fbfcfb');
    const mx2 = lerp(sx, ex, 0.53), my = lerp(sy, ey, 0.53); cross(g, mx2, my, 3.1, RED);
    if (tier >= 1) { band(g, sx, sy, ex, ey, 0.3, 0.34, 5.8, tc); }
    void i;
  },
  headFront(c) {
    const { g, fv, sd, tier, tc } = c, w = hw(c), sx = sd * 1.2;
    // băng đô y tế thập đỏ
    if (!c.hasHelmet) {
      g.fillStyle = '#f7f9f7'; g.fillRect(-w - 0.8 - sx, -4.4, (w + 0.8) * 2, 2.2); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.4; g.strokeRect(-w - 0.8 - sx, -4.4, (w + 0.8) * 2, 2.2);
      cross(g, at(c, 0, 1.6) - sx * 0, -3.3, 1.5, RED); if (tier >= 1) { g.fillStyle = tc; g.fillRect(-w - 0.8 - sx, -2.4, (w + 0.8) * 2, 0.4); }
    }
    // khẩu trang y tế
    g.fillStyle = '#cfe6ee';
    if (fv > 0.45) {
      poly(g, [[-w * 0.92, 1.0], [-w * 0.2, 0.6], [w * 0.2, 0.6], [w * 0.92, 1.0], [w * 0.7, 5.6], [0, hh2 + 0.6], [-w * 0.7, 5.6]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; g.stroke();
      for (let k = 0; k < 3; k++) line(g, [[-w * 0.78, 2.2 + k * 1.5], [w * 0.78, 2.2 + k * 1.5]], 'rgba(60,100,120,.35)', 0.35);
    } else {
      poly(g, [[0.4, 0.6], [w + 1.8, 1.8], [w + 0.8, 6], [1.4, hh2 + 0.2], [-1.2, 5.2]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; g.stroke();
      for (let k = 0; k < 3; k++) line(g, [[0.4, 2.4 + k * 1.5], [w + 1, 2.8 + k * 1.5]], 'rgba(60,100,120,.35)', 0.35);
      line(g, [[-0.6, 1.4], [-w - 1.4 - sx, -0.4]], '#cfe6ee', 0.5);
    }
  },
};
const hh2 = 7.3;

/* ================================== KỸ SƯ ================================== */
const GLOVE = '#2b2723';
const engineer: Kit = {
  sleeve: '#3b4048',
  pants: '#2f3a4a',
  back(c) {
    const { g, fv, HW, torso, tier, tc } = c, cell = mix('#46e0ff', tc, tier >= 3 ? 0.4 : 0);
    if (fv < 0.5) {
      g.save(); g.translate(-HW - 1.5, -torso + 1.5);
      const bg = g.createLinearGradient(-10, 0, 2, 0); bg.addColorStop(0, '#3a3f46'); bg.addColorStop(0.5, '#6b727c'); bg.addColorStop(1, '#2a2e34');
      g.fillStyle = bg; rr(g, -10.5, 0, 12, 22, 2.4); g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.55; g.stroke();
      for (let k = 0; k < 2; k++) { g.fillStyle = '#0d1c20'; rr(g, -9 + k * 5.6, 3, 4.2, 14, 2); g.fill(); const cg = g.createLinearGradient(0, 3, 0, 17); cg.addColorStop(0, cell); cg.addColorStop(1, dk(cell, 0.45)); g.fillStyle = cg; rr(g, -8.6 + k * 5.6, 4.6 + (k ? 3 : 0), 3.4, k ? 9 : 12, 1.6); g.fill(); }
      glow(g, -6, 10, 11, cell, 0.34 * (0.7 + 0.3 * c.pulse));
      line(g, [[-10.5, 19], [-14, 23], [-12, 27]], '#1a1c20', 1); g.fillStyle = '#e8a23a'; g.fillRect(-10.5, 0, 12, 1.6);
      // cờ-lê buộc sau lưng
      g.save(); g.rotate(-0.34); g.translate(-6, -9); g.fillStyle = '#aab3bd'; g.fillRect(-1.1, 0, 2.2, 22); poly(g, [[-3, -1], [3, -1], [3.4, -4.6], [1, -4.6], [0, -3], [-1, -4.6], [-3.4, -4.6]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.45; g.stroke(); g.fillStyle = '#d4482a'; g.fillRect(-1.3, 10, 2.6, 6); g.restore();
      g.restore();
    } else {
      g.fillStyle = '#5a616a'; for (const s of [-1, 1]) { rr(g, s * 6 - 3.2, -torso - 3.4, 6.4, 11, 2.6); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke(); g.fillStyle = cell; rr(g, s * 6 - 1.6, -torso - 1.8, 3.2, 5.6, 1.4); g.fill(); g.fillStyle = '#5a616a'; }
      glow(g, 0, -torso + 1, 14, cell, 0.18);
      g.save(); g.rotate(0.28); g.fillStyle = '#aab3bd'; g.fillRect(HW - 3, -torso - 12, 2.2, 14); poly(g, [[HW - 5, -torso - 12], [HW, -torso - 12], [HW + 0.4, -torso - 16], [HW - 2, -torso - 16], [HW - 2.8, -torso - 14.4], [HW - 5.6, -torso - 16]]); g.fill(); g.restore();
    }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, body, tier, tc } = c;
    const tee = '#3b4048', ov = mix(body, '#a86c1c', 0.2);
    g.fillStyle = tee; g.fillRect(-30, -torso - 2, 60, torso + 5);
    const og = g.createLinearGradient(-SW, 0, SW, 0); og.addColorStop(0, lt(ov, 0.14)); og.addColorStop(0.55, ov); og.addColorStop(1, dk(ov, 0.4));
    g.fillStyle = og;
    if (fv > 0.5) {
      poly(g, [[-8.4, -22.4], [8.4, -22.4], [WW * 0.95, -10], [WW + 1.4, 3.8], [-WW - 1.4, 3.8], [-WW * 0.95, -10]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      thick(g, -6.4, -torso, -6.6, -22, 3.2, 3.2, ov); thick(g, 6.4, -torso, 6.6, -22, 3.2, 3.2, ov);
      g.fillStyle = '#c9a14a'; circ(g, -6.5, -22.6, 0.9); g.fill(); circ(g, 6.5, -22.6, 0.9); g.fill();
      g.fillStyle = dk(ov, 0.22); rr(g, -5.6, -19.6, 11.2, 6.4, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.45; g.stroke();
      line(g, [[-5, -18.4], [5, -18.4]], 'rgba(255,255,255,.18)', 0.4, 1); line(g, [[2.6, -19.6], [3.1, -22.6]], '#d4482a', 1);
      for (const s of [-1, 1]) { g.fillStyle = dk(ov, 0.2); rr(g, s > 0 ? 3 : -9.2, -9.2, 6.2, 6.4, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); line(g, [[s > 0 ? 3.4 : -8.8, -8], [s > 0 ? 8.8 : -3.4, -8]], 'rgba(255,255,255,.14)', 0.4); }
      if (tier >= 1) { g.fillStyle = rgbaOf(tc, 0.9); g.fillRect(-WW * 0.9, -12.6, WW * 1.8, 1.1); }
    } else {
      poly(g, [[-1.4, -22.4], [SW + 0.6, -22], [SW + 1, 3.8], [-3.6, 3.8]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      thick(g, -1.2, -torso, 0.2, -22, 3, 3, ov); g.fillStyle = '#c9a14a'; circ(g, 0.2, -22.4, 0.9); g.fill();
      g.fillStyle = dk(ov, 0.22); rr(g, 1.6, -19.4, 5.2, 5.6, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.45; g.stroke();
      g.fillStyle = dk(ov, 0.22); rr(g, 1.4, -9, 5.4, 6, 1); g.fill(); g.stroke();
      if (tier >= 1) { g.fillStyle = rgbaOf(tc, 0.9); g.fillRect(-3, -12.6, SW + 3.8, 1.1); }
    }
    // đai dụng cụ
    g.fillStyle = '#4a3218'; g.fillRect(-30, -4.4, 60, 3.4); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(-30, -4.4, 60, 0.6);
    void CW;
  },
  over(c) {
    const { g, HW, tier, tc } = c;
    // cờ-lê + kìm treo đai
    const x = at(c, -HW * 0.7, 3);
    g.save(); g.translate(x, -3.6); g.rotate(0.12);
    g.fillStyle = '#aab3bd'; g.fillRect(-0.9, 0, 1.8, 11); poly(g, [[-2.4, 0], [2.4, 0], [2.6, -3.4], [0.9, -3.4], [0, -2], [-0.9, -3.4], [-2.6, -3.4]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.4; g.stroke(); g.fillStyle = '#d4482a'; g.fillRect(-1, 5, 2, 4.4);
    g.restore();
    g.fillStyle = '#5b3a1c'; rr(g, at(c, HW * 0.5, -3.6), -6.4, 6, 6.8, 1.2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.45; g.stroke();
    if (tier >= 2) { g.fillStyle = tc; g.fillRect(at(c, HW * 0.5, -3.6) + 1, -5.4, 4, 0.9); }
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g, tier, tc } = c;
    thick(g, lerp(ex, hx2, 0.25), lerp(ey, hy2, 0.25), hx2, hy2, 6.4, 5.6, i ? GLOVE : dk(GLOVE, 0.2));
    band(g, ex, ey, hx2, hy2, 0.22, 0.4, 7, i ? '#8a5a1c' : '#6c4616');
    line(g, [[lerp(ex, hx2, 0.5), lerp(ey, hy2, 0.5) - 1.6], [hx2, hy2 - 1.2]], 'rgba(255,255,255,.18)', 0.5);
    if (tier >= 2) band(g, ex, ey, hx2, hy2, 0.36, 0.4, 7.1, tc);
    g.fillStyle = i ? '#3a342f' : '#2a2622'; circ(g, hx2 + (hx2 - ex) * 0.06, hy2 + (hy2 - ey) * 0.06, 3.3); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.45; g.stroke();
  },
  headFront(c) {
    const { g, fv, sd, tier, tc } = c, w = hw(c), sx = sd * 1.2;
    // kính hàn đẩy lên trán
    g.fillStyle = '#242628'; g.fillRect(-w - 0.9 - sx, -4.9, (w + 0.9) * 2, 1.9); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(-w - 0.9 - sx, -4.9, (w + 0.9) * 2, 0.5);
    const lens = (x: number, y: number, r: number) => {
      g.fillStyle = '#9a6a24'; circ(g, x, y, r + 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5; g.stroke();
      const lg = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0.2, x, y, r); lg.addColorStop(0, '#e9fbff'); lg.addColorStop(0.4, tier >= 3 ? lt(tc, 0.3) : '#5ec4d8'); lg.addColorStop(1, '#0c3a4a');
      g.fillStyle = lg; circ(g, x, y, r); g.fill(); g.strokeStyle = '#d6b25a'; g.lineWidth = 0.5; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.4, r * 0.3, r * 0.18, -0.5, 0, TAU); g.fill();
    };
    if (fv > 0.45) { lens(-3.4, -6.4, 2.6); lens(3.4, -6.4, 2.6); line(g, [[-0.8, -6.4], [0.8, -6.4]], '#9a6a24', 1.1); }
    else { lens(2.8 - sx * 0.2, -6.4, 2.8); line(g, [[-0.4, -6.2], [-w - 1.6 - sx, -5.6]], '#242628', 1.2); }
  },
};

/* ================================== THỢ SĂN ================================== */
const hunter: Kit = {
  sleeve: '#5a4630',
  pants: '#4a3a26',
  back(c) {
    const { g, fv, HW, torso, sw, tier, tc } = c, cloak = mix(c.body, '#2f3a2a', 0.45), wood = '#5a3a1e';
    // áo choàng rủ phía sau
    if (fv < 0.5) {
      const cg = g.createLinearGradient(-HW - 10, 0, 0, 0); cg.addColorStop(0, dk(cloak, 0.35)); cg.addColorStop(1, cloak);
      g.fillStyle = cg; g.beginPath(); g.moveTo(0, -torso - 1); g.lineTo(-HW - 1, -torso + 1);
      g.quadraticCurveTo(-HW - 9 + sw * 1.4, -8, -HW - 11 + sw * 2.4, 8); g.lineTo(-HW - 8 + sw * 2, 6); g.lineTo(-HW - 6 + sw * 2, 10); g.lineTo(-HW - 3, 7); g.lineTo(-HW + 1, 9.4); g.lineTo(2, 5); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      if (tier >= 1) line(g, [[-HW - 11 + sw * 2.4, 8], [-HW - 8 + sw * 2, 6], [-HW - 6 + sw * 2, 10], [-HW - 3, 7], [-HW + 1, 9.4]], tc, 0.6, 0.85);
      // cung sau lưng
      g.strokeStyle = wood; g.lineWidth = 1.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-HW - 2.4, -torso - 8); g.quadraticCurveTo(-HW - 12.5, -12, -HW - 3, 6); g.stroke();
      line(g, [[-HW - 2.4, -torso - 8], [-HW - 3, 6]], 'rgba(230,230,210,.7)', 0.35); line(g, [[-HW - 6.2, -torso - 5], [-HW - 10, -12]], 'rgba(255,255,255,.18)', 0.5);
      // ống tên
      g.save(); g.translate(-HW - 1.4, -torso + 4); g.rotate(-0.32);
      const qg = g.createLinearGradient(-5, 0, 5, 0); qg.addColorStop(0, dk('#6a4a2c', 0.3)); qg.addColorStop(0.5, '#7a5832'); qg.addColorStop(1, dk('#6a4a2c', 0.4));
      g.fillStyle = qg; poly(g, [[-4.4, -2], [4.2, -2], [3.4, 19], [-3.2, 19]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.5; g.stroke();
      line(g, [[-4, 5], [4, 5]], '#2a1c10', 0.7); line(g, [[-3.6, 12], [3.6, 12]], '#2a1c10', 0.7);
      for (let k = -1; k <= 1; k++) { line(g, [[k * 1.5, -2], [k * 1.5, -9]], '#d8cfa8', 0.5); poly(g, [[k * 1.5, -9.4], [k * 1.5 - 1, -6.2], [k * 1.5 + 1, -6.2]]); g.fillStyle = k === 0 ? tc : '#a83a2a'; g.fill(); }
      g.restore();
    } else {
      const cg = g.createLinearGradient(0, -torso, 0, 8); cg.addColorStop(0, cloak); cg.addColorStop(1, dk(cloak, 0.4));
      g.fillStyle = cg; g.beginPath(); g.moveTo(-HW - 3, -torso + 1); g.lineTo(HW + 3, -torso + 1); g.lineTo(HW + 5, 6); g.lineTo(HW + 1.6, 3); g.lineTo(HW - 1.6, 7.4); g.lineTo(0, 3.6); g.lineTo(-HW + 1.6, 7.6); g.lineTo(-HW - 1.6, 3); g.lineTo(-HW - 5, 6); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      // đầu cung + lông vũ ống tên ló ra sau vai
      g.strokeStyle = wood; g.lineWidth = 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(-HW + 1, -torso - 11); g.quadraticCurveTo(-HW - 3.6, -torso - 3, -HW + 3.4, -torso + 6); g.stroke();
      for (let k = 0; k < 3; k++) { line(g, [[HW - 3 + k * 1.4, -torso - 1], [HW - 2 + k * 1.4, -torso - 8]], '#d8cfa8', 0.5); poly(g, [[HW - 2.6 + k * 1.4, -torso - 9.4], [HW - 3.6 + k * 1.4, -torso - 6.4], [HW - 1.6 + k * 1.4, -torso - 6.4]]); g.fillStyle = k === 1 ? tc : '#a83a2a'; g.fill(); }
    }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, tier, tc } = c;
    const lea = '#6a4a2c';
    const gr = g.createLinearGradient(-SW, 0, SW, 0); gr.addColorStop(0, lt(lea, 0.16)); gr.addColorStop(0.5, lea); gr.addColorStop(1, dk(lea, 0.45));
    g.fillStyle = gr; g.fillRect(-30, -torso + 3, 60, torso - 5);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 0.4; for (let y = -torso + 6; y < -4; y += 4.4) { g.beginPath(); g.moveTo(-30, y); g.quadraticCurveTo(0, y + 1.3, 30, y); g.stroke(); }
    if (fv > 0.5) {
      line(g, [[0, -torso + 2], [0, -4]], '#2a1c10', 0.7); for (let y = -24; y < -5; y += 3.2) { line(g, [[-1.8, y], [1.8, y + 1.6]], '#d8c690', 0.5); line(g, [[1.8, y], [-1.8, y + 1.6]], '#d8c690', 0.5); }
      line(g, [[-CW * 0.55, -torso + 4], [-WW * 0.5, -5]], 'rgba(0,0,0,.3)', 0.6); line(g, [[CW * 0.55, -torso + 4], [WW * 0.5, -5]], 'rgba(0,0,0,.3)', 0.6);
      g.fillStyle = dk(lea, 0.2); rr(g, 3, -10, 6.4, 5.4, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.45; g.stroke();
      thick(g, -CW * 0.7, -torso + 2, WW * 0.9, -4, 2.2, 2.2, '#3a2814');
    } else {
      line(g, [[2, -torso + 3], [3.2, -4]], '#2a1c10', 0.7); for (let y = -24; y < -5; y += 3.2) line(g, [[1.4, y], [4, y + 1.6]], '#d8c690', 0.5);
      thick(g, -4, -torso + 2, 4.6, -4, 2.2, 2.2, '#3a2814');
    }
    g.fillStyle = '#2a1c10'; g.fillRect(-30, -4.2, 60, 2.8); g.fillStyle = rgbaOf(tc, tier >= 2 ? 0.95 : 0.4); g.fillRect(-30, -4.2, 60, 0.6);
  },
  over(c) {
    const { g, fv, SW, HW, torso, sw, tier, tc } = c, cloak = mix(c.body, '#2f3a2a', 0.45);
    // áo choàng phủ vai
    const cg = g.createLinearGradient(0, -torso, 0, -12); cg.addColorStop(0, lt(cloak, 0.1)); cg.addColorStop(1, dk(cloak, 0.3));
    g.fillStyle = cg; g.beginPath();
    if (fv > 0.5) {
      g.moveTo(-5.6, -torso - 1); g.quadraticCurveTo(-SW - 2, -torso - 1, -SW - 4, -torso + 6); g.lineTo(-SW - 3.4, -17); g.lineTo(-SW + 0.6, -14); g.lineTo(-SW + 3.2, -17.4); g.lineTo(-CW0(c) + 2, -22); g.lineTo(-4, -26); g.closePath();
      g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      g.beginPath(); g.moveTo(5.6, -torso - 1); g.quadraticCurveTo(SW + 2, -torso - 1, SW + 4, -torso + 6); g.lineTo(SW + 3.4, -17); g.lineTo(SW - 0.6, -14); g.lineTo(SW - 3.2, -17.4); g.lineTo(CW0(c) - 2, -22); g.lineTo(4, -26); g.closePath(); g.fill(); g.stroke();
    } else {
      g.moveTo(-1, -torso - 1); g.quadraticCurveTo(-SW - 3, -torso - 1, -SW - 3, -torso + 8); g.lineTo(-SW - 2.6 + sw * 0.6, -15); g.lineTo(-SW + 0.6, -13); g.lineTo(-1, -19); g.lineTo(2, -24); g.closePath();
      g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
    }
    if (tier >= 1) { if (fv > 0.5) { line(g, [[-SW - 4, -torso + 6], [-SW - 3.4, -17], [-SW + 0.6, -14], [-SW + 3.2, -17.4]], tc, 0.5, 0.8); line(g, [[SW + 4, -torso + 6], [SW + 3.4, -17], [SW - 0.6, -14], [SW - 3.2, -17.4]], tc, 0.5, 0.8); } else line(g, [[-SW - 2.6 + sw * 0.6, -15], [-SW + 0.6, -13]], tc, 0.5, 0.8); }
    // dao săn bên hông
    const kx = at(c, -HW * 0.75, 2.4);
    g.fillStyle = '#3a2814'; rr(g, kx, -4.4, 2.8, 8.6, 1); g.fill(); g.fillStyle = '#aab3bd'; g.fillRect(kx + 0.4, 4, 2, 2.6);
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g, tier, tc } = c;
    thick(g, lerp(ex, hx2, 0.18), lerp(ey, hy2, 0.18), lerp(ex, hx2, 0.82), lerp(ey, hy2, 0.82), 5.6, 5.0, i ? '#6a4a2c' : '#4e361e');
    band(g, ex, ey, hx2, hy2, 0.3, 0.36, 5.8, '#2a1c10'); band(g, ex, ey, hx2, hy2, 0.6, 0.66, 5.4, '#2a1c10');
    if (tier >= 1) band(g, ex, ey, hx2, hy2, 0.45, 0.5, 5.7, tc);
    g.fillStyle = '#d8c690'; circ(g, lerp(ex, hx2, 0.33), lerp(ey, hy2, 0.33), 0.55); g.fill();
  },
  leg(c, i, l) {
    const { g, tier, tc } = c, boot = i ? '#5a3c20' : '#3e2a16';
    const dx = l.kx - l.ax, dy = l.ky - l.ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, len = 14.5;
    const tx = l.ax + ux * len, ty = l.ay + uy * len;
    thick(g, l.ax, l.ay + 0.2, tx, ty, 5.4, 6.8, boot);
    band(g, l.ax, l.ay, tx, ty, 0.82, 0.96, 7.4, dk(boot, 0.3)); // cổ bốt gập
    band(g, l.ax, l.ay, tx, ty, 0.32, 0.38, 6, '#2a1c10'); band(g, l.ax, l.ay, tx, ty, 0.55, 0.6, 6.3, '#2a1c10');
    g.fillStyle = '#c9b57a'; circ(g, lerp(l.ax, tx, 0.35), lerp(l.ay, ty, 0.35), 0.55); g.fill();
    if (tier >= 2) band(g, l.ax, l.ay, tx, ty, 0.88, 0.92, 7.5, tc);
  },
  headBack(c) {
    const { g, sd, tier, tc } = c, cloak = mix(c.body, '#2f3a2a', 0.45), w = hw(c), sx = sd * 1.2;
    if (c.fv < 0.5) { g.fillStyle = dk(cloak, 0.25); g.beginPath(); g.moveTo(-w - 1.6, -5); g.quadraticCurveTo(-w - 7.6, -2, -w - 6.6 + c.sw * 0.6, 8); g.lineTo(-w + 2, 4); g.closePath(); g.fill(); }
    void sx; void tier; void tc;
  },
  headFront(c) {
    const { g, fv, sd, tier, tc } = c, w = hw(c), sx = sd * 1.2, cloak = mix(c.body, '#2f3a2a', 0.45);
    // mũ trùm
    const hg = g.createLinearGradient(0, -HH - 5, 0, 5); hg.addColorStop(0, lt(cloak, 0.12)); hg.addColorStop(1, dk(cloak, 0.35));
    g.fillStyle = hg; g.beginPath();
    g.ellipse(-sx - sd * 1.4, -0.8, w + 3.4, HH + 3.6, 0, 0, TAU);
    g.moveTo(sd * 2.2 + fv * 0 + 0, 0); g.ellipse(sd * 1.8, 1.2, w - 0.9 + sd * 0.4, HH - 1.2, 0, TAU, 0, true);
    g.fill('evenodd'); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.55; g.stroke();
    if (fv < 0.5) { g.fillStyle = cloak; poly(g, [[-w - 4.4, -HH - 2], [-w - 7.6, -HH - 8], [-w - 1.2, -HH - 4.6]]); g.fill(); g.stroke(); } else { g.fillStyle = cloak; poly(g, [[-2.4, -HH - 3.4], [0, -HH - 7.6], [2.4, -HH - 3.4]]); g.fill(); g.stroke(); }
    if (tier >= 1) { g.strokeStyle = tc; g.lineWidth = 0.5; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(sd * 1.8, 1.2, w - 0.9 + sd * 0.4, HH - 1.2, 0, Math.PI * 0.8, Math.PI * 2.1); g.stroke(); g.globalAlpha = 1; }
    // mặt nạ bụi
    const mk = '#3a3b34';
    g.fillStyle = mk;
    if (fv > 0.45) {
      poly(g, [[-w * 0.9, 1.2], [w * 0.9, 1.2], [w * 0.65, 5.8], [0, HH + 0.4], [-w * 0.65, 5.8]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5; g.stroke();
      for (const s of [-1, 1]) { g.fillStyle = '#23241f'; circ(g, s * w * 0.55, 4.2, 1.9); g.fill(); g.strokeStyle = tier >= 2 ? tc : '#6a6c60'; g.lineWidth = 0.5; g.stroke(); line(g, [[s * w * 0.55 - 1, 4.2], [s * w * 0.55 + 1, 4.2]], '#6a6c60', 0.3); }
    } else {
      poly(g, [[0.6, 1.2], [w + 2.2, 2.2], [w + 1, 6.4], [1.4, HH + 0.1], [-1, 4.8]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5; g.stroke();
      g.fillStyle = '#23241f'; circ(g, w * 0.55 + 0.6, 4.4, 2); g.fill(); g.strokeStyle = tier >= 2 ? tc : '#6a6c60'; g.lineWidth = 0.5; g.stroke();
    }
  },
};
const CW0 = (c: KitCtx) => c.CW;

/* ============================ 4 BỘ SỬ THI ============================ */
const ember: Kit = {
  pants: '#1a1413', sleeve: '#221a18', skipArmor: true,
  aura(c) { glow(c.g, 0, 0.8, 34, '#ff5a1a', 0.55 * (0.7 + 0.3 * c.pulse), 0.22); },
  back(c) {
    const { g, fv, HW, torso, ph } = c;
    const fl = (x: number, y: number, h: number, w: number, k: number) => {
      const hh3 = h * (0.75 + 0.25 * Math.sin(ph * TAU * 2 + k * 1.7)), gr = g.createLinearGradient(0, y, 0, y - hh3); gr.addColorStop(0, 'rgba(255,90,26,.95)'); gr.addColorStop(0.55, 'rgba(255,170,50,.7)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.5, y - hh3 * 0.55, x + Math.sin(ph * TAU + k) * 1.4, y - hh3); g.quadraticCurveTo(x + w * 0.5, y - hh3 * 0.55, x + w, y); g.closePath(); g.fill();
    };
    if (fv < 0.5) {
      // tấm lưng giáp đen + tàn lửa bốc lên
      plate(g, [[-HW - 1, -torso + 2], [-HW - 7, -torso - 2], [-HW - 9, -torso + 12], [-HW - 3, -torso + 18], [-HW, -torso + 12]], '#1f1715', '#ff5a1a', 0.6);
      fl(-HW - 4, -torso + 3, 17, 3, 0); fl(-HW - 7.6, -torso + 7, 13, 2.6, 1); fl(-HW - 1, -torso, 12, 2.4, 2);
      glow(g, -HW - 4, -torso + 10, 9, '#ff5a1a', 0.3 * (0.7 + 0.3 * c.pulse));
    } else {
      fl(-HW + 3, -torso + 1, 15, 3, 0); fl(HW - 3, -torso + 1, 15, 3, 1); fl(0, -torso - 2, 11, 2.6, 2);
    }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, pulse } = c, hot = '#ff5a1a', core = '#ffd870';
    const bg = g.createLinearGradient(-SW, 0, SW, 0); bg.addColorStop(0, '#34272a'); bg.addColorStop(0.5, '#1e1618'); bg.addColorStop(1, '#0c0809');
    g.fillStyle = bg; g.fillRect(-30, -torso - 2, 60, torso + 5.4);
    const a = 0.65 + 0.35 * pulse;
    if (fv > 0.5) {
      // tấm ngực góc cạnh
      plate(g, [[-SW + 1, -torso + 2], [0, -torso - 1.4], [SW - 1, -torso + 2], [CW * 0.9, -14], [WW * 0.8, -6], [0, -3.4], [-WW * 0.8, -6], [-CW * 0.9, -14]], '#2a2023');
      // khe năng lượng lửa
      const slit = (pts: number[][]) => { neon(g, pts, hot, 1.1, a); };
      slit([[-1.6, -torso + 2], [0, -17], [1.6, -torso + 2]]); slit([[-CW * 0.8, -torso + 5], [-4, -17], [-1.2, -14]]); slit([[CW * 0.8, -torso + 5], [4, -17], [1.2, -14]]);
      slit([[0, -17], [0, -6]]);
      glow(g, 0, -15, 7, core, 0.7 * a); glow(g, 0, -15, 3.2, '#ffffff', 0.7 * a);
      line(g, [[-WW * 0.7, -7], [0, -4.6], [WW * 0.7, -7]], hot, 0.8, 0.9);
      line(g, [[-SW + 2, -torso + 3.2], [0, -torso - 0.2], [SW - 2, -torso + 3.2]], '#ff7a2a', 0.7, 0.95);
    } else {
      plate(g, [[-1, -torso + 1], [SW, -torso + 3], [SW + 1, -12], [WW * 0.9, -5], [-1, -3.6]], '#2a2023');
      neon(g, [[3, -torso + 4], [5.6, -21], [3.4, -15], [5.4, -9]], hot, 1.1, a); neon(g, [[1.6, -22], [3.6, -17]], hot, 0.9, a);
      glow(g, 4, -16, 6.4, core, 0.7 * a); glow(g, 4, -16, 2.8, '#ffffff', 0.7 * a);
      line(g, [[-1, -5.4], [SW, -6.2]], hot, 0.8, 0.9);
    }
    g.fillStyle = '#120d0d'; g.fillRect(-30, -3.6, 60, 2.8); g.fillStyle = hot; g.fillRect(-30, -3.6, 60, 0.7);
  },
  over(c) {
    const { g, fv, HW, pulse } = c;
    // đai + khoá lửa
    const x = at(c, -3.4, -1);
    plate(g, [[x, -5.4], [x + 7, -5.4], [x + 7, 0.6], [x, 0.6]], '#2a2023', '#ff5a1a'); glow(g, x + 3.5, -2.4, 3.2, '#ffd870', 0.8 * (0.6 + 0.4 * pulse));
    // váy giáp
    plate(g, fv > 0.5 ? [[-HW, -1], [-2, -1], [-3.4, 8], [-HW + 1, 6]] : [[-HW + 1, -1], [2, -1], [1, 8], [-HW + 2, 6.4]], '#241a1c', '#ff5a1a', 0.5);
    if (fv > 0.5) plate(g, [[HW, -1], [2, -1], [3.4, 8], [HW - 1, 6]], '#241a1c', '#ff5a1a', 0.5);
  },
  shoulder(c, i, sx, sy) {
    const { g, pulse } = c, s = i ? 1 : 0.88, d = i ? 1 : -1;
    // cầu vai nhọn
    plate(g, [[sx - 7.4 * s, sy + 3.6 * s], [sx - 6.4 * s, sy - 2 * s], [sx - 1 * s, sy - 4.6 * s], [sx + 2.4 * s * d, sy - 15.5 * s], [sx + 5 * s, sy - 4 * s], [sx + 8.2 * s, sy + 0.6 * s], [sx + 6 * s, sy + 5.4 * s], [sx - 4 * s, sy + 5.6 * s]], '#241a1c', '#ff5a1a', 0.75);
    line(g, [[sx - 5 * s, sy + 1.2 * s], [sx + 2 * s, sy - 3 * s], [sx + 2.4 * s * d, sy - 13 * s]], '#ffb23c', 0.6, 0.7 + 0.3 * pulse);
    glow(g, sx + 0.4 * s, sy - 0.4 * s, 3.2 * s, '#ff7a2a', 0.45 * (0.7 + 0.3 * pulse));
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g } = c;
    thick(g, lerp(ex, hx2, 0.16), lerp(ey, hy2, 0.16), lerp(ex, hx2, 0.86), lerp(ey, hy2, 0.86), 5.8, 5.2, i ? '#241a1c' : '#150f10');
    band(g, ex, ey, hx2, hy2, 0.5, 0.56, 5.9, '#ff5a1a'); band(g, ex, ey, hx2, hy2, 0.24, 0.28, 6, '#ff9a3a');
  },
  leg(c, i, l) {
    const { g } = c;
    const dx = l.kx - l.ax, dy = l.ky - l.ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, tx = l.ax + ux * 12, ty = l.ay + uy * 12;
    thick(g, l.ax, l.ay, tx, ty, 5.4, 6.6, i ? '#2a2023' : '#171112'); band(g, l.ax, l.ay, tx, ty, 0.86, 0.94, 7, '#ff5a1a'); line(g, [[lerp(l.ax, tx, 0.1), lerp(l.ay, ty, 0.1)], [lerp(l.ax, tx, 0.78), lerp(l.ay, ty, 0.78)]], '#ff7a2a', 0.5, 0.8);
    plate(g, [[l.kx - 3.6, l.ky - 2.2], [l.kx + 3.6, l.ky - 2.2], [l.kx + 4.2, l.ky + 2.6], [l.kx, l.ky + 4.8], [l.kx - 4.2, l.ky + 2.6]], '#241a1c', '#ff5a1a', 0.6);
  },
  headBack(c) {
    const { g, fv, ph } = c, w = hw(c);
    // mào lửa
    const f = 1 + 0.15 * Math.sin(ph * TAU * 2);
    g.fillStyle = 'rgba(255,100,30,.85)'; g.beginPath(); g.moveTo(-w + 1, -HH); g.quadraticCurveTo(-w - 6, -HH - 8 * f, -w - 12 + (fv ? 8 : 0), -HH - 12 * f); g.quadraticCurveTo(-w - 4, -HH - 3, -w + 4, -HH + 2); g.closePath(); g.fill();
  },
  headFront(c) {
    const { g, fv, sd, pulse } = c, w = hw(c), sx = sd * 1.2, hot = '#ff5a1a';
    // mũ giáp kín đen
    const hg = g.createLinearGradient(-w, -HH - 3, w, 5); hg.addColorStop(0, '#3a2c30'); hg.addColorStop(0.5, '#1c1416'); hg.addColorStop(1, '#0a0607');
    g.fillStyle = hg; g.beginPath(); g.moveTo(-w - 1.8 - sx, 3.4); g.bezierCurveTo(-w - 2.4 - sx, -HH - 5.4, w + 2.4 - sx, -HH - 5.4, w + 1.8 - sx, 2.4);
    g.lineTo(w + 0.6, 6.4); g.lineTo(w * 0.5, HH + 1.6); g.lineTo(-w * 0.5, HH + 1.6); g.lineTo(-w - 0.6, 6.4); g.closePath(); g.fill(); g.strokeStyle = hot; g.lineWidth = 0.65; g.stroke();
    // sừng nhọn
    plate(g, fv > 0.5 ? [[-w + 0.6, -HH - 1], [-w - 3.8, -HH - 6.6], [-w + 3.2, -HH - 3.4]] : [[-w + 1, -HH - 1], [-w - 4.8, -HH - 6.2], [-w + 3.4, -HH - 3]], '#241a1c', hot, 0.6);
    if (fv > 0.5) plate(g, [[w - 0.6, -HH - 1], [w + 3.8, -HH - 6.6], [w - 3.2, -HH - 3.4]], '#241a1c', hot, 0.6);
    // khe nhìn rực lửa
    const a = 0.75 + 0.25 * pulse;
    if (fv > 0.45) { g.fillStyle = '#080506'; poly(g, [[-w + 0.6, -2.8], [w - 0.6, -2.8], [w - 1.6, 1.6], [-w + 1.6, 1.6]]); g.fill(); neon(g, [[-w + 1.4, -1.2], [-1, -0.2]], '#ffb23c', 1.1, a); neon(g, [[w - 1.4, -1.2], [1, -0.2]], '#ffb23c', 1.1, a); }
    else { g.fillStyle = '#080506'; poly(g, [[0, -2.8], [w + 1.8, -2.6], [w + 0.8, 1.4], [0.4, 1.8]]); g.fill(); neon(g, [[1.2, -0.8], [w + 0.6, -1]], '#ffb23c', 1.1, a); }
    // lỗ thở
    for (let k = 0; k < 3; k++) line(g, [[at(c, -2.4 + k * 2.4, 2 + k * 1.6), 4.2], [at(c, -2.4 + k * 2.4, 2 + k * 1.6), 6]], hot, 0.5, 0.8);
  },
  fx(c) {
    const { g, ph } = c;
    for (let k = 0; k < 7; k++) { const t = (ph + k * 0.143) % 1, x = Math.sin(k * 2.7) * 14 + Math.sin(t * TAU * 2 + k) * 2.2, y = -8 - t * 52; g.fillStyle = `rgba(255,${150 + (k % 3) * 30},50,${0.9 * (1 - t)})`; circ(g, x, y, 0.9 * (1 - t * 0.5)); g.fill(); }
  },
};

const frost: Kit = {
  pants: '#2d6188', sleeve: '#4f9cc4', skipArmor: true,
  aura(c) { glow(c.g, 0, 0.8, 34, '#7fd8ff', 0.5 * (0.75 + 0.25 * c.pulse), 0.22); },
  back(c) {
    const { g, fv, HW, torso } = c;
    const cry = (x: number, y: number, ang: number, len: number, w: number) => {
      g.save(); g.translate(x, y); g.rotate(ang);
      const cg = g.createLinearGradient(0, 0, 0, -len); cg.addColorStop(0, 'rgba(120,200,240,.9)'); cg.addColorStop(1, 'rgba(235,252,255,.95)');
      g.fillStyle = cg; poly(g, [[-w, 0], [-w * 0.55, -len * 0.7], [0, -len], [w * 0.55, -len * 0.7], [w, 0]]); g.fill(); g.strokeStyle = 'rgba(30,100,150,.7)'; g.lineWidth = 0.45; g.stroke();
      line(g, [[0, 0], [0, -len * 0.9]], 'rgba(255,255,255,.7)', 0.4); g.restore();
    };
    if (fv < 0.5) { cry(-HW - 2, -torso + 8, -1.15, 17, 2.8); cry(-HW - 2, -torso + 10, -0.8, 21, 3.2); cry(-HW - 1, -torso + 12, -0.45, 15, 2.6); cry(-HW - 2, -torso + 14, -1.45, 12, 2.2); }
    else { cry(-HW + 2, -torso + 2, -0.5, 17, 2.8); cry(HW - 2, -torso + 2, 0.5, 17, 2.8); cry(-HW - 2, -torso + 4, -0.95, 12, 2.2); cry(HW + 2, -torso + 4, 0.95, 12, 2.2); }
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, ph } = c, ice = '#69b4d8';
    const cg = g.createLinearGradient(-SW, 0, SW, 0); cg.addColorStop(0, lt(ice, 0.35)); cg.addColorStop(0.5, ice); cg.addColorStop(1, dk(ice, 0.45));
    g.fillStyle = cg; g.fillRect(-30, -torso - 2, 60, torso + 5.4);
    // chần bông
    g.strokeStyle = 'rgba(20,70,110,.35)'; g.lineWidth = 0.5; for (let y = -torso + 6; y < -2; y += 4.6) { g.beginPath(); g.moveTo(-30, y); g.quadraticCurveTo(0, y + 1.6, 30, y); g.stroke(); }
    // giáp tinh thể ngực
    if (fv > 0.5) {
      plate(g, [[-CW * 0.7, -torso + 3], [0, -torso - 0.4], [CW * 0.7, -torso + 3], [CW * 0.62, -12], [0, -8], [-CW * 0.62, -12]], '#a9dcf2', '#eafcff', 0.6);
      g.save(); poly(g, [[-CW * 0.7, -torso + 3], [0, -torso - 0.4], [CW * 0.7, -torso + 3], [CW * 0.62, -12], [0, -8], [-CW * 0.62, -12]]); g.clip();
      for (let k = -4; k <= 4; k++) { line(g, [[k * 4, -torso], [k * 4 + 12, -8]], 'rgba(255,255,255,.4)', 0.4); line(g, [[k * 4, -torso], [k * 4 - 12, -8]], 'rgba(40,110,160,.35)', 0.4); }
      g.restore();
      snow(g, 0, -17.6, 5.6, '#ffffff'); glow(g, 0, -17.6, 8, '#bff0ff', 0.4 * (0.7 + 0.3 * c.pulse));
    } else {
      plate(g, [[-0.6, -torso + 2], [SW, -torso + 3], [SW + 0.6, -12], [-0.4, -8]], '#a9dcf2', '#eafcff', 0.6);
      g.save(); poly(g, [[-0.6, -torso + 2], [SW, -torso + 3], [SW + 0.6, -12], [-0.4, -8]]); g.clip(); for (let k = -2; k <= 3; k++) { line(g, [[k * 3, -torso], [k * 3 + 10, -8]], 'rgba(255,255,255,.4)', 0.4); line(g, [[k * 3 + 6, -torso], [k * 3 - 4, -8]], 'rgba(40,110,160,.35)', 0.4); } g.restore();
      snow(g, 3.6, -17.6, 4.2, '#ffffff'); glow(g, 3.6, -17.6, 6, '#bff0ff', 0.4);
    }
    g.fillStyle = '#17476a'; g.fillRect(-30, -3.8, 60, 2.8); g.fillStyle = '#bff0ff'; g.fillRect(-30, -3.8, 60, 0.6);
    void WW; void ph;
  },
  over(c) {
    const { g, fv, HW, torso, sw } = c;
    // vạt áo khoác lông
    const l = fv > 0.5 ? -HW - 0.8 : -HW, r = fv > 0.5 ? HW + 0.8 : HW - 0.2;
    const gr = g.createLinearGradient(l, 0, r, 0); gr.addColorStop(0, lt('#5fa8cc', 0.3)); gr.addColorStop(0.55, '#5fa8cc'); gr.addColorStop(1, '#2b6e98');
    g.fillStyle = gr; g.beginPath(); g.moveTo(l, -4); g.lineTo(r, -4); g.lineTo(r + 1.4 + sw * 0.5, 8); g.lineTo(l - 1.4 + sw * 0.5, 8); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.5; g.stroke();
    fur(g, l - 1.6 + sw * 0.5, r + 1.6 + sw * 0.5, 8.4, 2.4);
    // cổ lông
    if (fv > 0.5) fur(g, -9, 9, -torso + 0.4, 3.2, true); else fur(g, -5.6, 6.4, -torso + 0.4, 3.2, true);
  },
  shoulder(c, i, sx, sy) {
    const { g } = c, s = i ? 1 : 0.88;
    // mô lông + tinh thể nhọn
    const cry = (ang: number, len: number, w: number) => { g.save(); g.translate(sx, sy - 1); g.rotate(ang); const cg = g.createLinearGradient(0, 0, 0, -len); cg.addColorStop(0, 'rgba(110,190,235,.95)'); cg.addColorStop(1, 'rgba(240,253,255,.95)'); g.fillStyle = cg; poly(g, [[-w, 0], [0, -len], [w, 0]]); g.fill(); g.strokeStyle = 'rgba(30,100,150,.7)'; g.lineWidth = 0.4; g.stroke(); g.restore(); };
    cry(-0.5, 9.4 * s, 2.2 * s); cry(0.45, 11.6 * s, 2.5 * s); cry(1.1, 7.4 * s, 1.9 * s);
    g.fillStyle = '#f4fbff'; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; circ(g, sx + Math.cos(a) * 4.8 * s, sy + 1.2 + Math.sin(a) * 3.4 * s, 2.1 * s); g.fill(); }
    g.fillStyle = '#dcecf6'; circ(g, sx, sy + 1.2, 3.8 * s); g.fill();
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g } = c;
    thick(g, lerp(ex, hx2, 0.3), lerp(ey, hy2, 0.3), lerp(ex, hx2, 0.86), lerp(ey, hy2, 0.86), 5.4, 5, i ? '#8cc8e6' : '#5a9cc0');
    const cx = lerp(ex, hx2, 0.3), cy = lerp(ey, hy2, 0.3); g.fillStyle = '#f4fbff'; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; circ(g, cx + Math.cos(a) * 2.4, cy + Math.sin(a) * 2.4, 1.6); g.fill(); } circ(g, cx, cy, 2.6); g.fill();
  },
  leg(c, i, l) {
    const { g } = c;
    const dx = l.kx - l.ax, dy = l.ky - l.ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, tx = l.ax + ux * 12, ty = l.ay + uy * 12;
    thick(g, l.ax, l.ay, tx, ty, 5.4, 6.6, i ? '#7ab8da' : '#4e8fb4');
    g.fillStyle = '#f4fbff'; for (let k = 0; k < 6; k++) { circ(g, lerp(l.ax, tx, 0.92) + (k - 2.5) * 1.15 * 0 + Math.cos(k / 6 * TAU) * 3.2, lerp(l.ay, ty, 0.92) + Math.sin(k / 6 * TAU) * 1.6, 1.5); g.fill(); }
  },
  headBack(c) {
    const { g, sd } = c, w = hw(c);
    g.fillStyle = '#e8f4fa'; if (c.fv < 0.5) for (let k = 0; k < 7; k++) { circ(g, -w - 1.6 - sd * 0.6 + Math.cos(k) * 1.6, -5 + k * 1.9, 2.3); g.fill(); }
  },
  headFront(c) {
    const { g, fv, sd, pulse } = c, w = hw(c), sx = sd * 1.2;
    // mũ lông trùm
    const cxh = -sx - sd * 1.2, ry = HH + 3, rx = w + 3;
    g.fillStyle = '#f4fbff'; for (let k = 0; k < 20; k++) { const a = k / 20 * TAU, ox = Math.cos(a) * rx, oy = Math.sin(a) * ry; if (oy > 3.6 && Math.abs(ox) < w * 0.6) continue; circ(g, cxh + ox, -0.6 + oy, 2.6 + (k % 3) * 0.3); g.fill(); }
    g.strokeStyle = 'rgba(80,140,180,.45)'; g.lineWidth = 0.4; for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; if (Math.sin(a) > 0.5) continue; g.beginPath(); g.arc(cxh + Math.cos(a) * rx, -0.6 + Math.sin(a) * ry, 2.6, a + 0.5, a + 2.4); g.stroke(); }
    // mở mặt: vẽ lại da quanh vùng mặt bằng clip ellipse → vẽ lại mặt là tốn; thay bằng vòng lông mỏng lùi ra sau và để kính che mắt
    // kính chắn tuyết
    const lensG = g.createLinearGradient(0, -3.2, 0, 1.4); lensG.addColorStop(0, '#d8f6ff'); lensG.addColorStop(0.5, '#5cc4ea'); lensG.addColorStop(1, '#1c6c9c');
    if (fv > 0.45) { g.fillStyle = '#f4fbff'; rr(g, -w - 0.4, -3.8, w * 2 + 0.8, 5.6, 2.4); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke(); g.fillStyle = lensG; rr(g, -w + 0.6, -3, w * 2 - 1.2, 3.8, 1.8); g.fill(); line(g, [[-w + 1.6, -2.2], [-w * 0.3, -2.4]], 'rgba(255,255,255,.8)', 0.5); line(g, [[w * 0.3, -2.4], [w - 1.6, -2.2]], 'rgba(255,255,255,.5)', 0.4); }
    else { g.fillStyle = '#f4fbff'; poly(g, [[-0.6, -3.8], [w + 3, -3.4], [w + 2.6, 1.6], [0, 2]]); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke(); g.fillStyle = lensG; poly(g, [[0.4, -3], [w + 2.2, -2.7], [w + 1.8, 0.8], [0.8, 1.2]]); g.fill(); line(g, [[1.6, -2.1], [w, -2]], 'rgba(255,255,255,.8)', 0.5); line(g, [[-0.4, -1.6], [-w - 1.6, -2]], '#17476a', 1); }
    glow(g, at(c, 0, w * 0.7), -0.8, 7, '#bff0ff', 0.18 * (0.6 + 0.4 * pulse));
  },
  fx(c) {
    const { g, ph } = c;
    for (let k = 0; k < 6; k++) { const t = (ph + k * 0.17) % 1, x = Math.sin(k * 2.1) * 15 + Math.sin(t * TAU + k) * 2, y = -4 - t * 56; g.globalAlpha = 0.85 * (1 - t); snow(g, x, y, 1.6 + (k % 2), '#ffffff'); g.globalAlpha = 1; }
  },
};
/** Bông tuyết 6 cánh. */
function snow(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  g.save(); g.strokeStyle = col; g.lineWidth = Math.max(0.35, r * 0.16); g.lineCap = 'round';
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, ca = Math.cos(a), sa = Math.sin(a); g.beginPath(); g.moveTo(x, y); g.lineTo(x + ca * r, y + sa * r); g.moveTo(x + ca * r * 0.55, y + sa * r * 0.55); g.lineTo(x + Math.cos(a + 0.6) * r * 0.82, y + Math.sin(a + 0.6) * r * 0.82); g.moveTo(x + ca * r * 0.55, y + sa * r * 0.55); g.lineTo(x + Math.cos(a - 0.6) * r * 0.82, y + Math.sin(a - 0.6) * r * 0.82); g.stroke(); }
  g.restore();
}
/** Dải lông trắng bông xù dọc theo y từ x0 → x1. */
function fur(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, r: number, collar = false) {
  const n = Math.max(3, Math.round((x1 - x0) / (r * 1.5)));
  g.fillStyle = '#f4fbff'; g.strokeStyle = 'rgba(70,120,160,.4)'; g.lineWidth = 0.4;
  for (let k = 0; k <= n; k++) { const x = lerp(x0, x1, k / n), yy = y + (collar ? -Math.sin((k / n) * Math.PI) * 0.8 : 0) + (k % 2 ? 0.6 : 0); circ(g, x, yy, r); g.fill(); g.stroke(); }
  g.fillStyle = '#f4fbff'; circ(g, lerp(x0, x1, 0.5), y, r * 0.9); g.fill();
}

const voidK: Kit = {
  pants: '#150b2c', sleeve: '#26124e', skipArmor: true,
  aura(c) { glow(c.g, 0, 0.8, 36, '#a85cff', 0.55 * (0.7 + 0.3 * c.pulse), 0.22); },
  back(c) {
    const { g, fv, HW, torso, sw } = c, neonC = '#c05cff';
    const cg = g.createLinearGradient(0, -torso, 0, 14); cg.addColorStop(0, '#2d1560'); cg.addColorStop(1, '#0c0518');
    g.fillStyle = cg;
    if (fv < 0.5) {
      g.beginPath(); g.moveTo(0, -torso - 1); g.lineTo(-HW - 1, -torso + 1); g.quadraticCurveTo(-HW - 9 + sw * 2, -4, -HW - 14 + sw * 4, 12);
      g.lineTo(-HW - 10 + sw * 3, 8); g.lineTo(-HW - 8 + sw * 3, 14); g.lineTo(-HW - 4 + sw * 2, 9); g.lineTo(-HW - 1, 14); g.lineTo(2, 7); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
      neon(g, [[-HW - 14 + sw * 4, 12], [-HW - 10 + sw * 3, 8], [-HW - 8 + sw * 3, 14], [-HW - 4 + sw * 2, 9], [-HW - 1, 14], [2, 7]], neonC, 0.7, 0.9);
    } else {
      g.beginPath(); g.moveTo(-HW - 4, -torso + 1); g.lineTo(HW + 4, -torso + 1); g.lineTo(HW + 8 + sw, 13); g.lineTo(HW + 3, 8.4); g.lineTo(HW - 2, 14); g.lineTo(0, 9); g.lineTo(-HW + 2, 14); g.lineTo(-HW - 3, 8.4); g.lineTo(-HW - 8 + sw, 13); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
      neon(g, [[-HW - 8 + sw, 13], [-HW - 3, 8.4], [-HW + 2, 14], [0, 9], [HW - 2, 14], [HW + 3, 8.4], [HW + 8 + sw, 13]], neonC, 0.7, 0.9);
    }
  },
  torso(c) {
    const { g, fv, SW, CW, torso, pulse, ph } = c, neonC = '#c05cff';
    const bg = g.createLinearGradient(-SW, 0, SW, 0); bg.addColorStop(0, '#3a1c78'); bg.addColorStop(0.5, '#22104a'); bg.addColorStop(1, '#0c0618');
    g.fillStyle = bg; g.fillRect(-30, -torso - 2, 60, torso + 5.4);
    const cx = at(c, 0, 4), cy = -16.4;
    // đường viền neon trên áo
    if (fv > 0.5) { neon(g, [[-CW * 0.8, -torso + 3], [-3, -22], [-4, -9], [-CW * 0.5, -4]], neonC, 0.7, 0.8); neon(g, [[CW * 0.8, -torso + 3], [3, -22], [4, -9], [CW * 0.5, -4]], neonC, 0.7, 0.8); }
    else neon(g, [[-1, -torso + 2], [2, -22], [1, -9], [-1, -4]], neonC, 0.7, 0.8);
    // lõi năng lượng tím
    const a = 0.7 + 0.3 * pulse;
    glow(g, cx, cy, 10, '#a85cff', 0.8 * a); glow(g, cx, cy, 4.6, '#e8c8ff', 0.95 * a);
    g.strokeStyle = 'rgba(232,200,255,.9)'; g.lineWidth = 0.55; for (let k = 0; k < 2; k++) { g.beginPath(); g.ellipse(cx, cy, 4.8 + k * 1.8, (4.8 + k * 1.8) * 0.4, ph * TAU * (k ? -1 : 1) + k, 0, TAU); g.stroke(); }
    g.fillStyle = '#ffffff'; circ(g, cx, cy, 1.5); g.fill();
    g.fillStyle = '#0a0414'; g.fillRect(-30, -3.6, 60, 2.8); g.fillStyle = neonC; g.fillRect(-30, -3.6, 60, 0.7);
  },
  over(c) {
    const { g, fv, SW, HW, torso, sw } = c, neonC = '#c05cff';
    // mantle phủ vai
    const mg = g.createLinearGradient(0, -torso, 0, -12); mg.addColorStop(0, '#3a1c78'); mg.addColorStop(1, '#170a33'); g.fillStyle = mg;
    g.beginPath();
    if (fv > 0.5) { g.moveTo(-5.6, -torso - 1); g.quadraticCurveTo(-SW - 3, -torso - 1, -SW - 5, -torso + 7); g.lineTo(-SW - 2.6, -16); g.lineTo(-SW + 1.4, -13.4); g.lineTo(-6.6, -19); g.lineTo(-3, -24); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke(); neon(g, [[-SW - 5, -torso + 7], [-SW - 2.6, -16], [-SW + 1.4, -13.4], [-6.6, -19], [-3, -24]], neonC, 0.6, 0.9);
      g.beginPath(); g.moveTo(5.6, -torso - 1); g.quadraticCurveTo(SW + 3, -torso - 1, SW + 5, -torso + 7); g.lineTo(SW + 2.6, -16); g.lineTo(SW - 1.4, -13.4); g.lineTo(6.6, -19); g.lineTo(3, -24); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke(); neon(g, [[SW + 5, -torso + 7], [SW + 2.6, -16], [SW - 1.4, -13.4], [6.6, -19], [3, -24]], neonC, 0.6, 0.9); }
    else { g.moveTo(-1, -torso - 1); g.quadraticCurveTo(-SW - 3, -torso - 1, -SW - 3.4, -torso + 9); g.lineTo(-SW - 1 + sw, -14); g.lineTo(-SW + 3, -12.6); g.lineTo(1, -20); g.lineTo(3, -24); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke(); neon(g, [[-SW - 3.4, -torso + 9], [-SW - 1 + sw, -14], [-SW + 3, -12.6], [1, -20]], neonC, 0.6, 0.9); }
    // vạt áo choàng
    const l = fv > 0.5 ? -HW - 0.6 : -HW + 0.2, r = fv > 0.5 ? HW + 0.6 : HW - 0.4;
    g.fillStyle = '#1a0c38'; g.beginPath(); g.moveTo(l, -4); g.lineTo(r, -4); g.lineTo(r + 2 + sw, 8); g.lineTo(r * 0.3, 11); g.lineTo(0, 7.6); g.lineTo(l * 0.3, 11); g.lineTo(l - 2 + sw, 8); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke();
    neon(g, [[l - 2 + sw, 8], [l * 0.3, 11], [0, 7.6], [r * 0.3, 11], [r + 2 + sw, 8]], neonC, 0.6, 0.9);
  },
  shoulder(c, i, sx, sy) {
    const { g, pulse } = c, s = i ? 1 : 0.88;
    plate(g, [[sx - 6.4 * s, sy + 3 * s], [sx - 4 * s, sy - 3 * s], [sx + 1 * s, sy - 9.6 * s], [sx + 5 * s, sy - 2 * s], [sx + 7 * s, sy + 3.4 * s], [sx, sy + 5 * s]], '#2a1458');
    neon(g, [[sx - 6.4 * s, sy + 3 * s], [sx - 4 * s, sy - 3 * s], [sx + 1 * s, sy - 9.6 * s], [sx + 5 * s, sy - 2 * s], [sx + 7 * s, sy + 3.4 * s]], '#c05cff', 0.55, 0.9);
    glow(g, sx, sy - 1, 3, '#e8c8ff', 0.5 * (0.7 + 0.3 * pulse));
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g, pulse } = c;
    thick(g, lerp(ex, hx2, 0.2), lerp(ey, hy2, 0.2), lerp(ex, hx2, 0.86), lerp(ey, hy2, 0.86), 5.2, 4.8, i ? '#1c0d3c' : '#10062a');
    band(g, ex, ey, hx2, hy2, 0.44, 0.5, 5.4, '#c05cff'); glow(g, hx2, hy2, 5, '#c05cff', 0.55 * (0.7 + 0.3 * pulse));
  },
  leg(c, i, l) {
    const { g } = c;
    const dx = l.kx - l.ax, dy = l.ky - l.ay, L = Math.hypot(dx, dy) || 1, tx = l.ax + (dx / L) * 11, ty = l.ay + (dy / L) * 11;
    thick(g, l.ax, l.ay, tx, ty, 5.2, 6.2, i ? '#1c0d3c' : '#10062a'); line(g, [[lerp(l.ax, tx, 0.1), lerp(l.ay, ty, 0.1)], [lerp(l.ax, tx, 0.85), lerp(l.ay, ty, 0.85)]], '#c05cff', 0.5, 0.9);
  },
  headBack(c) {
    const { g, fv } = c, w = hw(c);
    g.fillStyle = '#170a33'; g.beginPath(); g.moveTo(-w - 1, -HH); g.quadraticCurveTo(-w - 8, -HH - 4, -w - 11 + (fv ? 7 : 0), 5 + c.sw * 1.4); g.lineTo(-w + 1.4, 3); g.closePath(); g.fill();
  },
  headFront(c) {
    const { g, fv, sd, pulse } = c, w = hw(c), sx = sd * 1.2, neonC = '#c05cff';
    // mũ trùm sâu + mặt hư không
    const hg = g.createLinearGradient(0, -HH - 6, 0, 8); hg.addColorStop(0, '#3a1c78'); hg.addColorStop(1, '#10062a');
    g.fillStyle = hg; g.beginPath();
    if (fv > 0.5) { g.moveTo(-w - 3.6, 8); g.bezierCurveTo(-w - 4.4, -HH - 3, -2, -HH - 6, 0, -HH - 10.4); g.bezierCurveTo(2, -HH - 6, w + 4.4, -HH - 3, w + 3.6, 8); g.lineTo(w + 1, 6.4); g.lineTo(-w - 1, 6.4); }
    else { g.moveTo(-w - 4.4 - sx, 8); g.bezierCurveTo(-w - 6.4 - sx, -HH - 2, -2, -HH - 6, 3.4, -HH - 10); g.bezierCurveTo(w + 2.4, -HH - 5, w + 4.4, -3, w + 3.4, 3); g.lineTo(w + 1.4, 6.4); g.lineTo(-w - 2.4, 7.6); }
    g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.55; g.stroke();
    // mặt tối
    g.fillStyle = '#05010c';
    if (fv > 0.5) { g.beginPath(); g.ellipse(0, 1.4, w - 0.6, HH - 0.6, 0, 0, TAU); g.fill(); neon(g, [[-w + 0.2, -3], [-w + 0.6, 3], [-w * 0.5, HH - 1]], neonC, 0.45, 0.8); neon(g, [[w - 0.2, -3], [w - 0.6, 3], [w * 0.5, HH - 1]], neonC, 0.45, 0.8); }
    else { g.beginPath(); g.ellipse(1.8, 1.4, w - 0.4, HH - 0.6, 0, 0, TAU); g.fill(); neon(g, [[w + 1.2, -4], [w + 1.6, 2], [w - 0.4, HH - 1]], neonC, 0.45, 0.8); }
    // mắt tím
    const a = 0.75 + 0.25 * pulse;
    if (fv > 0.5) { for (const s of [-1, 1]) { poly(g, [[s * 1.4, -1.4], [s * 5.2, -2.4], [s * 4.4, -0.2], [s * 1.8, 0.2]]); g.fillStyle = '#f0d8ff'; g.fill(); glow(g, s * 3.4, -1.2, 5, '#b45cff', 0.8 * a); } }
    else { poly(g, [[1.6, -1.8], [w + 1, -2.6], [w, -0.2], [2.4, 0.2]]); g.fillStyle = '#f0d8ff'; g.fill(); glow(g, w * 0.6 + 1.2, -1.2, 5, '#b45cff', 0.8 * a); }
    // dấu ấn trên trán
    g.strokeStyle = neonC; g.lineWidth = 0.5; g.globalAlpha = 0.9; g.beginPath(); g.moveTo(at(c, 0, 0.5), -HH - 3.6); g.lineTo(at(c, 0, 0.5) - 1.1, -HH - 1.6); g.lineTo(at(c, 0, 0.5) + 1.1, -HH - 1.6); g.closePath(); g.stroke(); g.globalAlpha = 1;
  },
  fx(c) {
    const { g, ph } = c;
    for (let k = 0; k < 6; k++) { const a = ph * TAU + k * 1.05, x = Math.cos(a) * 17, y = -34 + Math.sin(a * 0.9 + k) * 20; g.fillStyle = `rgba(210,140,255,${0.55 + 0.4 * Math.sin(a * 2)})`; poly(g, [[x, y - 2], [x + 1.2, y], [x, y + 2], [x - 1.2, y]]); g.fill(); }
  },
};

const aurum: Kit = {
  pants: '#2b2118', sleeve: '#5a2024', skipArmor: true,
  aura(c) { glow(c.g, 0, 0.8, 34, '#ffd25a', 0.5 * (0.75 + 0.25 * c.pulse), 0.22); },
  back(c) {
    const { g, fv, HW, torso, sw } = c, cr = '#9c1e26';
    const cg = g.createLinearGradient(0, -torso, 0, 14); cg.addColorStop(0, '#c0303a'); cg.addColorStop(1, '#5a0f16');
    g.fillStyle = cg;
    if (fv < 0.5) {
      g.beginPath(); g.moveTo(0, -torso - 1); g.lineTo(-HW - 1, -torso + 1); g.quadraticCurveTo(-HW - 9 + sw * 1.6, -4, -HW - 12 + sw * 3, 12); g.lineTo(-HW - 5 + sw * 2, 14); g.lineTo(2, 8); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      line(g, [[-HW - 12 + sw * 3, 12], [-HW - 5 + sw * 2, 14], [2, 8]], '#ffd25a', 0.9);
    } else {
      g.beginPath(); g.moveTo(-HW - 4, -torso + 1); g.lineTo(HW + 4, -torso + 1); g.lineTo(HW + 7 + sw, 13); g.lineTo(-HW - 7 + sw, 13); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.55; g.stroke();
      line(g, [[-HW - 7 + sw, 13], [HW + 7 + sw, 13]], '#ffd25a', 0.9);
    }
    void cr;
  },
  torso(c) {
    const { g, fv, SW, CW, WW, torso, pulse } = c, gold = '#d9a82a';
    const bg = g.createLinearGradient(-SW, 0, SW, 0); bg.addColorStop(0, '#4a1a1c'); bg.addColorStop(1, '#2a0d10'); g.fillStyle = bg; g.fillRect(-30, -torso - 2, 60, torso + 5.4);
    // giáp ngực chỉ huy
    const shine = (x0: number, y0: number, x1: number, y1: number) => line(g, [[x0, y0], [x1, y1]], 'rgba(255,255,255,.8)', 0.5);
    if (fv > 0.5) {
      plate(g, [[-SW + 0.6, -torso + 2], [0, -torso - 1], [SW - 0.6, -torso + 2], [CW + 0.4, -14], [WW + 0.4, -6], [0, -3], [-WW - 0.4, -6], [-CW - 0.4, -14]], gold, '#fff0a0', 0.7);
      line(g, [[0, -torso], [0, -4]], dk(gold, 0.45), 0.7); line(g, [[-CW * 0.9, -14], [0, -11], [CW * 0.9, -14]], dk(gold, 0.4), 0.6);
      for (let k = 0; k < 3; k++) line(g, [[-WW * 0.9, -9.4 + k * 2.1], [WW * 0.9, -9.4 + k * 2.1]], dk(gold, 0.35), 0.4);
      shine(-CW * 0.8, -torso + 4, -CW * 0.35, -15); shine(CW * 0.2, -torso + 3, CW * 0.55, -17);
      // huy hiệu vương giả
      g.fillStyle = '#7a1018'; star(g, 0, -19.4, 6.4, 3.4, 8); g.fill(); g.strokeStyle = '#fff0a0'; g.lineWidth = 0.6; g.stroke();
      g.fillStyle = '#ffd25a'; circ(g, 0, -19.4, 2.7); g.fill(); g.fillStyle = '#d4202a'; circ(g, 0, -19.4, 1.5); g.fill(); g.fillStyle = 'rgba(255,255,255,.8)'; circ(g, -0.5, -20, 0.5); g.fill();
    } else {
      plate(g, [[-1, -torso + 1], [SW, -torso + 3], [SW + 0.6, -12], [WW, -6], [-1, -3.4]], gold, '#fff0a0', 0.7);
      for (let k = 0; k < 3; k++) line(g, [[-1, -9.4 + k * 2.1], [WW, -9.4 + k * 2.1]], dk(gold, 0.35), 0.4);
      shine(1, -torso + 4, 4.4, -16);
      g.fillStyle = '#7a1018'; star(g, 3.6, -19, 5, 2.7, 8); g.fill(); g.strokeStyle = '#fff0a0'; g.lineWidth = 0.55; g.stroke(); g.fillStyle = '#d4202a'; circ(g, 3.6, -19, 1.4); g.fill();
    }
    glow(g, at(c, 0, 3.6), -19.4, 8, '#ffe27a', 0.28 * (0.7 + 0.3 * pulse));
    // thắt lưng vàng
    g.fillStyle = '#1c1210'; g.fillRect(-30, -3.8, 60, 3); g.fillStyle = '#ffd25a'; g.fillRect(-30, -3.8, 60, 0.7);
  },
  over(c) {
    const { g, fv, HW, sw } = c, gold = '#d9a82a';
    // dải sash đỏ chéo + tua vàng
    const sx0 = at(c, -SWc(c) * 0.8, -4), ex = at(c, WWc(c) * 0.9, 4.2);
    thick(g, sx0, -c.torso + 2, ex, -4, 3.8, 3.8, '#a01c24'); line(g, [[sx0, -c.torso + 2], [ex, -4]], '#ffd25a', 0.45, 0.9);
    for (let k = 0; k < 5; k++) line(g, [[ex - 2 + k * 0.9, -4], [ex - 2.4 + k * 0.9 + sw * 0.4, 1.6]], '#ffd25a', 0.5);
    // khoá thắt lưng ngọc
    const bx = at(c, -3, -1.6);
    plate(g, [[bx, -5.6], [bx + 6, -5.6], [bx + 6, 0.2], [bx, 0.2]], gold, '#fff0a0', 0.6); g.fillStyle = '#d4202a'; circ(g, bx + 3, -2.7, 1.5); g.fill();
    // váy giáp vàng
    plate(g, fv > 0.5 ? [[-HW, 0], [-1.2, 0], [-2.4, 9], [-HW + 1, 7]] : [[-HW + 1, 0], [2, 0], [1.4, 9], [-HW + 2, 7.4]], '#c8981e', '#fff0a0', 0.5);
    if (fv > 0.5) plate(g, [[HW, 0], [1.2, 0], [2.4, 9], [HW - 1, 7]], '#c8981e', '#fff0a0', 0.5);
  },
  shoulder(c, i, sx, sy) {
    const { g, sw } = c, s = i ? 1 : 0.88, gold = '#d9a82a';
    // cầu vai vương giả: 3 lớp + gai + tua
    plate(g, [[sx - 8 * s, sy + 5 * s], [sx - 7.4 * s, sy - 1.4 * s], [sx - 1 * s, sy - 5.6 * s], [sx + 4 * s, sy - 4 * s], [sx + 8.4 * s, sy + 1.4 * s], [sx + 7 * s, sy + 6 * s]], '#c8981e', '#fff0a0', 0.65);
    plate(g, [[sx - 6 * s, sy + 2 * s], [sx - 4.6 * s, sy - 2.6 * s], [sx + 3 * s, sy - 3.4 * s], [sx + 6.4 * s, sy + 1 * s], [sx + 5 * s, sy + 3.6 * s]], gold, '#fff0a0', 0.6);
    plate(g, [[sx - 1.8 * s, sy - 3.6 * s], [sx + 0.6 * s, sy - 12.4 * s], [sx + 2.6 * s, sy - 3.4 * s]], '#fff0a0', '#8a6414', 0.5);
    g.fillStyle = '#d4202a'; circ(g, sx + 0.2 * s, sy + 0.2 * s, 1.5 * s); g.fill(); g.strokeStyle = '#fff0a0'; g.lineWidth = 0.4; g.stroke();
    for (let k = 0; k < 6; k++) line(g, [[sx - 6 * s + k * 2.3 * s, sy + 5.6 * s], [sx - 6.4 * s + k * 2.3 * s + sw * 0.4, sy + 10.4 * s]], '#ffd25a', 0.55);
  },
  forearm(c, i, ex, ey, hx2, hy2) {
    const { g } = c;
    thick(g, lerp(ex, hx2, 0.18), lerp(ey, hy2, 0.18), lerp(ex, hx2, 0.84), lerp(ey, hy2, 0.84), 5.8, 5.2, i ? '#d9a82a' : '#a8801c');
    band(g, ex, ey, hx2, hy2, 0.22, 0.27, 6, '#fff0a0'); band(g, ex, ey, hx2, hy2, 0.7, 0.75, 5.6, '#fff0a0');
  },
  leg(c, i, l) {
    const { g } = c;
    const dx = l.kx - l.ax, dy = l.ky - l.ay, L = Math.hypot(dx, dy) || 1, tx = l.ax + (dx / L) * 12.5, ty = l.ay + (dy / L) * 12.5;
    thick(g, l.ax, l.ay, tx, ty, 5.4, 6.6, i ? '#d9a82a' : '#a8801c'); band(g, l.ax, l.ay, tx, ty, 0.86, 0.94, 7, '#fff0a0');
    plate(g, [[l.kx - 3.6, l.ky - 2.2], [l.kx + 3.6, l.ky - 2.2], [l.kx + 4.2, l.ky + 2.6], [l.kx, l.ky + 5], [l.kx - 4.2, l.ky + 2.6]], '#d9a82a', '#fff0a0', 0.55);
  },
  headFront(c) {
    const { g, fv, sd, pulse, sw } = c, w = hw(c), sx = sd * 1.2, gold = '#d9a82a';
    // lông mào đỏ chạy dọc mũ
    g.fillStyle = '#b01e28'; g.beginPath();
    if (fv > 0.5) { g.moveTo(-1.8, -HH - 4); g.quadraticCurveTo(0, -HH - 12, 1.8, -HH - 4); g.closePath(); }
    else { g.moveTo(w - 1.4 - sx, -HH - 4); g.quadraticCurveTo(0 - sx, -HH - 12.4, -w - 7 + sw * 1.4, -HH + 2); g.quadraticCurveTo(-w - 2, -HH - 2, -w + 1, -HH + 1); g.lineTo(w - 1.4 - sx, -HH - 1); g.closePath(); }
    g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.stroke();
    // mũ chỉ huy vàng
    const hg = g.createLinearGradient(-w, -HH - 4, w, 2); hg.addColorStop(0, '#fff0a0'); hg.addColorStop(0.4, gold); hg.addColorStop(1, '#8a6414');
    g.fillStyle = hg; g.beginPath(); g.moveTo(-w - 2 - sx, 2.6); g.bezierCurveTo(-w - 2.6 - sx, -HH - 5.6, w + 2.6 - sx, -HH - 5.6, w + 2 - sx, 1.4);
    g.lineTo(w + 0.4 + sd * 1.4, -1.8); g.lineTo(w * 0.4, -2.8); g.lineTo(-w * 0.4, -2.8); g.lineTo(-w - 0.4, -1.8); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.55; g.stroke();
    // phù hiệu trán + gờ trán nhọn
    plate(g, fv > 0.5 ? [[-w - 0.4, -2.2], [0, -4.6], [w + 0.4, -2.2], [w - 0.6, -3.6], [0, -6.4], [-w + 0.6, -3.6]] : [[-w - 1 - sx, -2.4], [w + 3.2, -2.2], [w + 1.4, -3.8], [-w - 1 - sx, -4.4]], '#fff0a0', '#8a6414', 0.5);
    g.fillStyle = '#d4202a'; circ(g, at(c, 0, w - 1), -4.4, 1.2); g.fill();
    // má giáp + lá chắn mũi
    if (fv > 0.45) { plate(g, [[-w - 1, -1.8], [-w + 1.6, -1.8], [-w + 1.2, 5.8], [-w - 0.6, 5.4]], gold, '#fff0a0', 0.45); plate(g, [[w + 1, -1.8], [w - 1.6, -1.8], [w - 1.2, 5.8], [w + 0.6, 5.4]], gold, '#fff0a0', 0.45); plate(g, [[-0.9, -2.8], [0.9, -2.8], [0.8, 2.6], [0, 3.4], [-0.8, 2.6]], gold, '#fff0a0', 0.4); }
    else plate(g, [[-1.4 - sx, -1.6], [1.4 - sx, -1.6], [1, 5.8], [-1.6 - sx, 5.2]], gold, '#fff0a0', 0.45);
    glow(g, at(c, 0, 0), -HH - 2, 6, '#ffe27a', 0.2 * (0.7 + 0.3 * pulse));
  },
  fx(c) {
    const { g, ph } = c;
    for (let k = 0; k < 6; k++) { const t = (ph + k * 0.167) % 1, x = Math.sin(k * 2.3) * 15, y = -6 - t * 56, a = Math.sin(t * Math.PI); g.fillStyle = `rgba(255,236,150,${0.9 * a})`; star(g, x, y, 1.9 * a + 0.3, 0.5, 4); g.fill(); }
  },
};
const SWc = (c: KitCtx) => c.SW, WWc = (c: KitCtx) => c.WW;

/* ============================== chọn kit ============================== */
const CLASS_KITS: Record<ClassId, Kit> = { survivor, soldier, medic, engineer, hunter };
const SET_KITS: Record<SetId, Kit> = { ember, frost, void: voidK, aurum };
const COSMETIC_CLASS: Record<string, ClassId> = { char_hunter: 'hunter', char_medic: 'medic', char_cyber: 'soldier' };

export interface KitInfo { kit: Kit; cls: ClassId; set: SetId | null; tier: number; tc: string }
export function kitOf(A: Appearance): KitInfo {
  const cls: ClassId = (A.charId in CLASS_KITS ? A.charId : COSMETIC_CLASS[A.charId] ?? 'survivor') as ClassId;
  const sm = /^epic_(ember|frost|void|aurum)$/.exec(A.outfitId), set = sm ? (sm[1] as SetId) : null;
  const tm = /^fx_[a-z]+_(basic|intermediate|advanced|rare|mythic)$/.exec(A.outfitId), tier = tm ? TIER_ORDER.indexOf(tm[1] as (typeof TIER_ORDER)[number]) : -1;
  const tc = tier >= 0 ? TIERS[TIER_ORDER[tier]!].color : '#c9ced6';
  return { kit: set ? SET_KITS[set] : CLASS_KITS[cls], cls, set, tier, tc };
}
export const KIT_PHASE = TAU;
