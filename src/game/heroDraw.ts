import type { Appearance } from '@/systems/appearance';

/** Pha trộn hai màu hex (t = tỉ lệ của b). */
export const mixHex = (a: string, b: string, t: number): string => {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const c = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(c(a, i) * (1 - t) + c(b, i) * t).toString(16).padStart(2, '0')).join('');
};

/**
 * Bộ vẽ nhân vật Canvas DÙNG CHUNG (đọc `Appearance`): cùng giới tính, tóc, mặt, áo/giáp, giày, mũ, phụ kiện, vũ khí
 * với bản SVG ở Hồ sơ/Túi đồ (HeroFigure). Căn cứ dùng drawHeroSide; Công trình/Raid/Bản đồ dùng drawHeroHead & drawHeroMini.
 */
export interface SidePose { t: number; walk: number; moving: boolean; work: number; swing: number; faceS: number; night: number; gun: boolean }

/** Tóc nhìn ngang (nhân vật quay về +x). hy = tâm đầu, r = bán kính đầu. `sway` = độ đung đưa của đuôi tóc. */
function hairSide(ctx: CanvasRenderingContext2D, A: Appearance, hy: number, r: number, sway: number) {
  const hair = A.pal.hair, dark = mixHex(hair, '#000000', 0.3), F = A.gender === 'female', s = A.hairStyle;
  const cap = (col: string) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, hy - 0.4, r + 0.4, Math.PI * 0.92, Math.PI * 2.04); ctx.lineTo(r * 0.55, hy - r * 0.5); ctx.lineTo(-r * 0.3, hy - r * 0.2); ctx.closePath(); ctx.fill(); };
  if (!F) {
    ctx.fillStyle = hair; ctx.fillRect(-r - 0.4, hy - r * 0.5, r * 0.55, r * 1.1); // gáy
    cap(hair);
    if (s === 1) { ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(-r * 0.7, hy - r * 0.9); ctx.lineTo(-r * 0.4, hy - r * 1.9); ctx.lineTo(0, hy - r * 1.0); ctx.lineTo(r * 0.3, hy - r * 2.0); ctx.lineTo(r * 0.6, hy - r * 0.9); ctx.fill(); }
    else if (s === 2) { ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(-r * 0.6, hy - r); ctx.quadraticCurveTo(r * 0.9, hy - r * 1.4, r * 1.25, hy - r * 0.3); ctx.lineTo(r * 0.3, hy - r * 0.45); ctx.fill(); }
  } else if (s === 0) { // đuôi ngựa
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-r * 0.7, hy - r * 0.6); ctx.quadraticCurveTo(-r * 2.1 - sway, hy - r * 0.4, -r * 1.8 - sway * 1.4, hy + r * 1.9); ctx.quadraticCurveTo(-r * 1.1, hy + r * 0.6, -r * 0.5, hy + r * 0.2); ctx.fill();
    cap(hair); ctx.fillStyle = A.rim; ctx.beginPath(); ctx.arc(-r * 0.85, hy - r * 0.45, r * 0.22, 0, 6.3); ctx.fill();
  } else if (s === 1) { // dài
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-r * 0.2, hy - r * 0.8); ctx.lineTo(-r * 1.3 - sway * 0.4, hy - r * 0.4); ctx.lineTo(-r * 1.5 - sway, hy + r * 2.9); ctx.lineTo(-r * 0.1, hy + r * 2.5); ctx.closePath(); ctx.fill();
    cap(hair);
  } else { // bob
    ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(-r * 0.2, hy - r * 0.8); ctx.lineTo(-r * 1.4, hy - r * 0.3); ctx.lineTo(-r * 1.25 - sway * 0.3, hy + r * 1.25); ctx.lineTo(r * 0.1, hy + r * 1.0); ctx.closePath(); ctx.fill();
    cap(hair); ctx.fillStyle = hair; ctx.fillRect(r * 0.2, hy - r * 0.6, r * 0.5, r * 0.75);
  }
}

/** Nhân vật nhìn ngang, 2.5D, ở Căn cứ. (x,y) = chân. Gọi trong hệ toạ độ đã scale của cảnh. */
export function drawHeroSide(ctx: CanvasRenderingContext2D, A: Appearance, x: number, y: number, p: SidePose, workSec: number) {
  const C = A.pal, O = A.gear, F = A.gender === 'female';
  const br = Math.sin(p.t * 2.2), ph = p.walk, wk = p.moving ? Math.sin(ph) : 0, wk2 = p.moving ? Math.sin(ph + Math.PI) : 0;
  const workP = p.work > 0 ? Math.sin(Math.PI * (1 - p.work / workSec)) : 0;
  const lh = (F ? 9.4 : 9) * (1 - 0.4 * workP), bob = p.moving ? -Math.abs(Math.cos(ph)) * 1.6 : br * 0.25;
  const fs = p.faceS, turn = Math.max(0.35, Math.abs(fs));
  const rim = `rgba(${p.night > 0.5 ? '150,190,255' : '255,235,190'},.5)`;
  const bw = F ? 9 : 11.5, bh = (F ? 12.4 : 13) * (1 + br * 0.03) * (1 - 0.18 * workP), hw = F ? 10.4 : 11.5; // thân / hông
  const sh = ctx.createRadialGradient(x, y + 1, 1, x, y + 1, 11);
  sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(x, y + 1, 11 - Math.abs(bob), 3.6, 0, 0, 6.3); ctx.fill();
  ctx.save(); ctx.translate(x, y); ctx.scale(Math.sign(fs || 1) * turn, 1); ctx.translate(0, bob);
  const lw = F ? 3.2 : 3.6;
  const limb = (lx: number, ph2: number, col: string) => {
    const lift = p.moving ? Math.max(0, ph2) * 2 : 0, len = lh - lift * 0.5;
    ctx.fillStyle = col; ctx.fillRect(lx + ph2 * 2.6, -len, lw, len);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(lx + ph2 * 2.6 + lw - 1, -len, 1, len);
    ctx.fillStyle = O.boots ?? '#1c1f24'; const bt = O.boots ? 3.6 : 2.2;
    ctx.fillRect(lx + ph2 * 2.6 - 0.5, -bt - lift * 0.5, lw + 1.8, bt);
    if (O.boots) { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(lx + ph2 * 2.6 - 0.5, -bt - lift * 0.5, lw + 1.8, 0.8); }
  };
  limb(-4, wk2, mixHex(C.legs, '#000000', 0.2));
  if (O.side) { ctx.fillStyle = '#2a2d33'; ctx.fillRect(-7.5, -lh - 3, 4, 3.5); ctx.fillStyle = O.side.color; ctx.fillRect(-9.5, -lh - 3.5, O.side.type === 'gun' ? 3 : 2, O.side.type === 'gun' ? 2 : 6); }
  const gun = p.gun;
  ctx.save(); ctx.translate(workP * 2, 0);
  ctx.save(); ctx.translate(-3, -lh - bh + 3); ctx.rotate(0.15 - wk * 0.5); ctx.fillStyle = mixHex(C.skin, '#000000', 0.25); ctx.fillRect(-1.4, 0, 2.8, 8); ctx.restore();
  // hông (nữ nở hơn) + thân
  ctx.fillStyle = C.legs; ctx.fillRect(-hw / 2, -lh - 1.5, hw, 3);
  ctx.fillStyle = C.body;
  if (F) { ctx.beginPath(); ctx.moveTo(-bw / 2, -lh - bh); ctx.lineTo(bw / 2, -lh - bh); ctx.lineTo(bw / 2 - 0.4, -lh - bh * 0.4); ctx.lineTo(hw / 2, -lh + 0.5); ctx.lineTo(-hw / 2, -lh + 0.5); ctx.lineTo(-bw / 2 + 0.4, -lh - bh * 0.4); ctx.closePath(); ctx.fill(); }
  else ctx.fillRect(-bw / 2, -lh - bh, bw, bh);
  if (O.armor) { ctx.fillStyle = O.armor; ctx.fillRect(-bw / 2 - 0.5, -lh - bh, bw + 1, bh * 0.82); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(-0.5, -lh - bh, 1, bh * 0.82); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-bw / 2 - 0.5, -lh - bh, bw + 1, 2); }
  if (O.accessory) { ctx.fillStyle = O.accessory; ctx.fillRect(-bw / 2, -lh - bh - 1, bw, 2.2); ctx.beginPath(); ctx.arc(0, -lh - bh + 3, 1.8, 0, 6.3); ctx.fill(); }
  ctx.fillStyle = C.accent; ctx.fillRect(-bw / 2, -lh - bh * 0.55, bw, 2);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(-hw / 2, -lh - 2, hw, 2);
  ctx.fillStyle = rim; ctx.fillRect(bw / 2 - 0.9, -lh - bh, 1, bh); ctx.fillRect(-bw / 2, -lh - bh, bw, 0.8);
  // đầu
  const hr = F ? 4.9 : 5.2, hy = -lh - bh - 5 + br * 0.5 + workP * 1.5, sway = (p.moving ? Math.sin(ph * 1.2) * 1.4 : br * 0.3);
  ctx.fillStyle = C.skin; ctx.beginPath(); ctx.arc(0, hy, hr, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.beginPath(); ctx.arc(-1.5, hy + 1, hr - 0.2, 0.3, 2.4); ctx.fill();
  if (!F) { ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(1, hy + 2.2, 4, 1.4); } // hàm vuông/râu mờ
  ctx.fillStyle = '#15171b'; ctx.fillRect(2, hy - 0.5, 1.6, F ? 2.1 : 1.8);
  if (F) { ctx.fillRect(1.6, hy - 1.2, 2.4, 0.6); ctx.fillStyle = '#c4505c'; ctx.fillRect(2.6, hy + 2.2, 2, 0.8); } // mi + môi
  if (!O.helmet) hairSide(ctx, A, hy, hr, sway);
  if (O.helmet) { ctx.fillStyle = O.helmet; ctx.beginPath(); ctx.arc(0, hy - 0.5, hr + 0.7, Math.PI, 0); ctx.fill(); ctx.fillRect(-hr - 0.8, hy - 1, hr * 2 + 1.6, 1.8); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(-3, hy - 5, 3, 1.2); if (F) { ctx.fillStyle = mixHex(C.hair, '#000000', 0.3); ctx.fillRect(-hr - 1.4, hy, 2.6, A.hairStyle === 2 ? 4 : A.hairStyle === 1 ? 9 : 2); } }
  ctx.strokeStyle = rim; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(0, hy, hr + 0.1, -1.2, 0.6); ctx.stroke();
  // tay trước + vũ khí chính
  const sw = p.swing > 0 ? 1 - p.swing : 0, ease = sw * sw * (3 - 2 * sw);
  const a = p.swing > 0 ? (gun ? -0.15 - Math.sin(sw * Math.PI) * 0.25 : -1.5 + ease * 2.6) : workP > 0 ? 1.1 + Math.sin(p.t * 24) * 0.35 : -0.2 + br * 0.04 + wk2 * 0.4;
  ctx.save(); ctx.translate(bw / 2 - 1.5, -lh - bh + 3); ctx.rotate(a);
  ctx.fillStyle = C.skin; ctx.fillRect(0, -1.4, 8, 2.8);
  if (O.main) {
    ctx.fillStyle = gun ? '#333' : '#c9ced6'; ctx.fillRect(8, gun ? -2 : -1, gun ? 11 : 13, gun ? 3.5 : 2);
    ctx.fillStyle = O.main.color; ctx.fillRect(gun ? 8 : 9, gun ? -0.5 : -1, gun ? 6 : 8, 1.2); ctx.fillRect(6.5, -2, 1.5, 4);
    if (gun && p.swing > 0.7) { ctx.fillStyle = 'rgba(255,220,120,.9)'; ctx.fillRect(19, -2, 4, 3); }
  }
  ctx.restore(); ctx.restore();
  limb(0.5, wk, C.legs);
  ctx.restore();
}

/**
 * Đầu + tóc/mũ nhìn từ trên-trước (Công trình/Poi). (hx,hy) = tâm đầu, u = đơn vị. aim = hướng ngắm.
 */
export function drawHeroHead(ctx: CanvasRenderingContext2D, A: Appearance, hx: number, hy: number, u: number, aim: number) {
  const cx = Math.cos(aim), sy = Math.sin(aim), front = sy > -0.35, F = A.gender === 'female', hair = A.pal.hair, dark = mixHex(hair, '#000000', 0.3);
  const r = u * (F ? 0.38 : 0.4), s = A.hairStyle;
  // tóc sau (nữ)
  if (F) {
    ctx.fillStyle = dark; ctx.beginPath();
    if (s === 0) { ctx.ellipse(hx - cx * u * 0.55, hy + u * 0.35, u * 0.18, u * 0.55, -cx * 0.4, 0, 7); }
    else if (s === 1) { ctx.moveTo(hx - r * 1.1, hy - r * 0.2); ctx.lineTo(hx + r * 1.1, hy - r * 0.2); ctx.lineTo(hx + r * 1.25, hy + u * 0.85); ctx.lineTo(hx - r * 1.25, hy + u * 0.85); }
    else { ctx.moveTo(hx - r * 1.15, hy - r * 0.2); ctx.lineTo(hx + r * 1.15, hy - r * 0.2); ctx.lineTo(hx + r * 1.1, hy + u * 0.42); ctx.lineTo(hx - r * 1.1, hy + u * 0.42); }
    ctx.fill();
  }
  ctx.fillStyle = A.pal.skin; ctx.beginPath(); ctx.arc(hx, hy, r, 0, 7); ctx.fill();
  if (front) {
    ctx.fillStyle = '#1a1a1a'; ctx.beginPath();
    const ex = hx + cx * u * 0.2, ey = hy + sy * u * 0.1 + u * 0.02, er = u * (F ? 0.06 : 0.05);
    ctx.arc(ex - u * 0.12, ey, er, 0, 7); ctx.arc(ex + u * 0.12, ey, er, 0, 7); ctx.fill();
    if (F) { ctx.fillStyle = '#c4505c'; ctx.fillRect(ex - u * 0.05, ey + u * 0.14, u * 0.1, u * 0.04); }
  }
  if (A.gear.helmet) {
    ctx.fillStyle = A.gear.helmet; ctx.beginPath(); ctx.arc(hx, hy - u * 0.05, r + u * 0.06, Math.PI, 0); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(hx - r - u * 0.06, hy - u * 0.08, (r + u * 0.06) * 2, u * 0.1);
    return;
  }
  ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(hx, hy - u * 0.06, r + u * 0.02, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  if (!front) ctx.fillRect(hx - r, hy - u * 0.1, r * 2, u * (F && s > 0 ? 0.55 : 0.38)); // nhìn từ sau thấy tóc
  if (F && s > 0 && front) { ctx.fillRect(hx - r - u * 0.03, hy - u * 0.1, u * 0.12, u * (s === 1 ? 0.6 : 0.3)); ctx.fillRect(hx + r - u * 0.09, hy - u * 0.1, u * 0.12, u * (s === 1 ? 0.6 : 0.3)); }
  if (!F && s === 1) { ctx.beginPath(); ctx.moveTo(hx - r * 0.7, hy - u * 0.3); ctx.lineTo(hx - r * 0.35, hy - u * 0.7); ctx.lineTo(hx, hy - u * 0.38); ctx.lineTo(hx + r * 0.35, hy - u * 0.72); ctx.lineTo(hx + r * 0.7, hy - u * 0.3); ctx.fill(); }
  if (!F && s === 2) { ctx.beginPath(); ctx.moveTo(hx - r * 0.6, hy - u * 0.3); ctx.quadraticCurveTo(hx + r, hy - u * 0.6, hx + r * 1.1, hy - u * 0.05); ctx.lineTo(hx, hy - u * 0.2); ctx.fill(); }
}

/** Hình nhỏ cho Bản đồ: đầu có tóc/mũ + thân màu áo/giáp + chân. (cx,cy)=chân giữa, s = cỡ. */
export function drawHeroMini(ctx: CanvasRenderingContext2D, A: Appearance, cx: number, cy: number, s: number) {
  const F = A.gender === 'female', body = A.gear.armor ?? A.pal.body, w = s * (F ? 0.62 : 0.8);
  ctx.save(); ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(cx, cy + s * 1.6, s * 0.8, s * 0.25, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = A.pal.legs; ctx.lineWidth = s * 0.42;
  ctx.beginPath(); ctx.moveTo(cx - s * 0.2, cy + s * 0.7); ctx.lineTo(cx - s * 0.32, cy + s * 1.5); ctx.moveTo(cx + s * 0.2, cy + s * 0.7); ctx.lineTo(cx + s * 0.32, cy + s * 1.5); ctx.stroke();
  ctx.strokeStyle = A.gear.boots ?? '#1c1c20'; ctx.lineWidth = s * 0.46; ctx.beginPath(); ctx.moveTo(cx - s * 0.32, cy + s * 1.42); ctx.lineTo(cx - s * 0.32, cy + s * 1.56); ctx.moveTo(cx + s * 0.32, cy + s * 1.42); ctx.lineTo(cx + s * 0.32, cy + s * 1.56); ctx.stroke();
  ctx.fillStyle = body; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect?.(cx - w / 2, cy - s * 0.55, w, s * 1.35, s * 0.2); if (!ctx.roundRect) ctx.rect(cx - w / 2, cy - s * 0.55, w, s * 1.35); ctx.fill(); ctx.stroke();
  ctx.fillStyle = A.pal.accent; ctx.fillRect(cx - w / 2, cy + s * 0.35, w, s * 0.2);
  if (A.gear.accessory) { ctx.fillStyle = A.gear.accessory; ctx.fillRect(cx - w / 2, cy - s * 0.55, w, s * 0.2); }
  ctx.strokeStyle = A.pal.skin; ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.moveTo(cx - w / 2, cy - s * 0.35); ctx.lineTo(cx - w / 2 - s * 0.2, cy + s * 0.4); ctx.moveTo(cx + w / 2, cy - s * 0.35); ctx.lineTo(cx + w / 2 + s * 0.2, cy + s * 0.4); ctx.stroke();
  if (A.gear.main) { ctx.strokeStyle = A.gear.main.color; ctx.lineWidth = s * 0.18; ctx.beginPath(); ctx.moveTo(cx + w / 2 + s * 0.2, cy + s * 0.4); ctx.lineTo(cx + w / 2 + s * 0.7, cy - s * 0.4); ctx.stroke(); }
  drawHeroHead(ctx, A, cx, cy - s * 1.1, s * 1.5, Math.PI / 2);
  ctx.restore();
}
