import type { SceneLayout } from '@/data/poiLayouts';
import type { ContainerKind, RaidTheme, RoomLayout, Solid } from '@/data/raids';
import { bakeDecor, drawAmbience } from './poiScenery';

type C = CanvasRenderingContext2D;

/** Bố cục "giả" cho drawAmbience của poiScenery (xe cháy / máy móc lấy từ vật cản của phòng). */
export function ambienceLayout(lay: RoomLayout): SceneLayout {
  const props = lay.solids.filter((s) => s.kind === 'car' || s.kind === 'machine' || s.kind === 'container').map((s) => ({ t: s.kind === 'car' ? 'car' : 'machine', x: s.x, y: s.y, w: s.w, h: s.h }));
  return { props } as unknown as SceneLayout;
}
export const drawRoomLights = (c: C, theme: RaidTheme, al: SceneLayout, s: number, t: number) => drawAmbience(c, theme.light, al, s, 0, 0, t);

const rr = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };

/** Khối nổi nhìn từ trên xuống: bóng đổ + mặt bên + mặt trên có viền sáng. */
const box = (c: C, x: number, y: number, w: number, h: number, top: string, side: string, d: number, r = 2) => {
  c.fillStyle = 'rgba(0,0,0,.34)'; rr(c, x + d * 0.7, y + d * 1.2, w, h, r); c.fill();
  c.fillStyle = side; rr(c, x, y + d, w, h, r); c.fill();
  c.fillStyle = top; rr(c, x, y, w, h, r); c.fill();
  c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x + r, y + 1, w - r * 2, 2);
};

const GOODS = ['#d94a3a', '#e8c24a', '#4aa3d9', '#6fbf68', '#c76fd9', '#f08a3a', '#eee'];

/* ---------------------------------------- vật cản ---------------------------------------- */
function drawSolid(c: C, q: Solid, s: number, rand: () => number) {
  const x = q.x * s, y = q.y * s, w = q.w * s, h = q.h * s, d = s * 0.22;
  switch (q.kind) {
    case 'shelf': { // kệ nhiều ngăn: hai hàng hàng hóa có bóng đổ từng ô
      box(c, x, y, w, h, '#5b6470', '#2f353d', d, 3);
      c.fillStyle = '#20252b'; c.fillRect(x + 3, y + 3, w - 6, h - 6);
      const n = Math.max(3, Math.round(q.w * 1.7)), cw = (w - 8) / n;
      for (let i = 0; i < n; i++) {
        for (let r = 0; r < 2; r++) {
          const gx = x + 4 + i * cw, gy = y + 4 + r * (h - 8) / 2, gh = (h - 8) / 2 - 2;
          c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(gx + 1, gy + 2, cw - 2, gh);
          c.fillStyle = GOODS[Math.floor(rand() * GOODS.length)]!; c.fillRect(gx, gy, cw - 2, gh);
          c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(gx, gy, cw - 2, 2);
        }
      }
      c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(x + 3, y + h / 2 - 1, w - 6, 2);
      break;
    }
    case 'counter': { // quầy thu ngân: băng chuyền + máy tính tiền
      box(c, x, y, w, h, '#b9bec4', '#6d737a', d, 3);
      c.fillStyle = '#23272c'; c.fillRect(x + 4, y + h * 0.3, w * 0.52, h * 0.4);
      c.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 1; i < 7; i++) c.fillRect(x + 4 + (i * w * 0.52) / 7, y + h * 0.3, 1.5, h * 0.4);
      c.fillStyle = '#2a2f36'; rr(c, x + w * 0.64, y + 4, w * 0.3, h - 8, 3); c.fill();
      c.fillStyle = '#58d68d'; c.fillRect(x + w * 0.67, y + 7, w * 0.14, h * 0.28);
      c.fillStyle = '#e9ecef'; for (let i = 0; i < 3; i++) c.fillRect(x + w * 0.67 + i * w * 0.07, y + h * 0.58, w * 0.05, h * 0.18);
      break;
    }
    case 'cart': { // xe đẩy hàng
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(x + 4, y + 6, w * 0.9, h * 0.7);
      c.strokeStyle = '#c3cbd2'; c.lineWidth = 1.6; c.strokeRect(x + 3, y + 3, w - 6, h * 0.72);
      c.lineWidth = 1; c.strokeStyle = 'rgba(200,210,220,.7)';
      for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x + 3 + (i * (w - 6)) / 5, y + 3); c.lineTo(x + 3 + (i * (w - 6)) / 5, y + 3 + h * 0.72); c.stroke(); }
      c.strokeStyle = '#c0392b'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 3, y + 3); c.lineTo(x - 2, y - 3); c.stroke();
      c.fillStyle = GOODS[Math.floor(rand() * GOODS.length)]!; c.fillRect(x + w * 0.3, y + h * 0.25, w * 0.25, h * 0.2);
      c.fillStyle = '#16181b'; for (const [px, py] of [[5, h * 0.82], [w - 6, h * 0.82]] as const) { c.beginPath(); c.arc(x + px, y + py, 3, 0, 7); c.fill(); }
      break;
    }
    case 'bed': { // giường bệnh
      box(c, x, y, w, h, '#d8e4ea', '#8aa0ad', d, 3);
      c.fillStyle = '#f4f8fa'; rr(c, x + 3, y + 3, w * 0.27, h - 6, 4); c.fill();
      c.fillStyle = '#7fb6cf'; rr(c, x + w * 0.3, y + 3, w * 0.66, h - 6, 3); c.fill();
      c.fillStyle = 'rgba(255,255,255,.3)'; for (let i = 0; i < 3; i++) c.fillRect(x + w * 0.34 + i * w * 0.2, y + 5, 2, h - 10);
      if (rand() < 0.55) { c.fillStyle = 'rgba(120,16,16,.55)'; c.beginPath(); c.ellipse(x + w * (0.45 + rand() * 0.3), y + h * 0.5, s * 0.13, s * 0.09, rand() * 3, 0, 7); c.fill(); }
      c.fillStyle = '#6b7780'; c.fillRect(x - 2, y + h - 3, 3, 5); c.fillRect(x + w - 2, y + h - 3, 3, 5);
      break;
    }
    case 'curtain': { // rèm ngăn rách: ray + dải vải teal
      c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(x + 3, y + 5, w, h);
      c.fillStyle = '#8f9da6'; c.fillRect(x, y, w, 3);
      let px = x; while (px < x + w - 3) {
        const sw = s * (0.16 + rand() * 0.14);
        c.fillStyle = rand() < 0.5 ? 'rgba(168,214,206,.88)' : 'rgba(136,190,184,.85)';
        c.beginPath(); c.moveTo(px, y + 3); c.lineTo(px + sw, y + 3); c.lineTo(px + sw * (0.7 + rand() * 0.5), y + h * (0.8 + rand() * 0.4)); c.lineTo(px + sw * 0.1, y + h); c.fill();
        px += sw * 0.9;
      }
      break;
    }
    case 'pump': { // trụ bơm xăng
      box(c, x + w * 0.12, y, w * 0.76, h, '#d6402c', '#7a1d14', d, 4);
      c.fillStyle = '#12161a'; c.fillRect(x + w * 0.24, y + h * 0.12, w * 0.52, h * 0.28);
      c.fillStyle = '#6fe27a'; c.fillRect(x + w * 0.28, y + h * 0.17, w * 0.44, h * 0.08); c.fillStyle = '#f2c230'; c.fillRect(x + w * 0.28, y + h * 0.28, w * 0.2, h * 0.06);
      c.fillStyle = '#f2c230'; c.fillRect(x + w * 0.12, y + h * 0.62, w * 0.76, h * 0.09);
      c.strokeStyle = '#111'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x + w * 0.88, y + h * 0.5); c.quadraticCurveTo(x + w * 1.2, y + h * 0.8, x + w * 0.95, y + h * 1.05); c.stroke();
      break;
    }
    case 'car': { // xe cháy rụi
      c.fillStyle = 'rgba(0,0,0,.4)'; rr(c, x + 5, y + 8, w, h, 8); c.fill();
      c.fillStyle = '#1b1713'; rr(c, x, y + d * 0.6, w, h, 8); c.fill();
      const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#3a322b'); g.addColorStop(1, '#201b17');
      c.fillStyle = g; rr(c, x, y, w, h, 8); c.fill();
      c.fillStyle = '#14110e'; rr(c, x + w * 0.26, y + h * 0.16, w * 0.46, h * 0.62, 5); c.fill(); // kính vỡ, cháy đen
      c.fillStyle = '#4a3a2c'; rr(c, x + w * 0.3, y + h * 0.2, w * 0.38, h * 0.54, 4); c.fill();
      c.strokeStyle = 'rgba(160,80,30,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + w * 0.1, y + h * 0.3); c.lineTo(x + w * 0.22, y + h * 0.7); c.moveTo(x + w * 0.8, y + h * 0.2); c.lineTo(x + w * 0.9, y + h * 0.6); c.stroke();
      c.fillStyle = 'rgba(190,70,20,.35)'; for (let i = 0; i < 4; i++) c.fillRect(x + rand() * w * 0.9, y + rand() * h * 0.8, s * 0.25, s * 0.1);
      c.fillStyle = '#0c0c0c'; for (const px of [0.16, 0.84]) for (const py of [0.02, 0.98]) { c.beginPath(); c.ellipse(x + w * px, y + h * py, s * 0.2, s * 0.1, 0, 0, 7); c.fill(); }
      break;
    }
    case 'barrier': { // rào bê tông vạch vàng-đen
      box(c, x, y, w, h, '#a3a6a8', '#5d6063', d, 2);
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      for (let i = -2; i < w / (s * 0.3); i++) { c.fillStyle = i % 2 ? '#f2c230' : '#1b1b1b'; c.beginPath(); c.moveTo(x + i * s * 0.3, y + h); c.lineTo(x + i * s * 0.3 + s * 0.3, y + h); c.lineTo(x + i * s * 0.3 + s * 0.6, y); c.lineTo(x + i * s * 0.3 + s * 0.3, y); c.fill(); }
      c.restore();
      break;
    }
    case 'machine': { // dây chuyền máy móc
      box(c, x, y, w, h, '#4f565e', '#262a2f', d, 3);
      c.fillStyle = '#f2c230'; c.fillRect(x, y + h - 5, w, 4); c.fillStyle = '#16181b'; for (let i = 0; i < w / 10; i++) c.fillRect(x + i * 10, y + h - 5, 5, 4);
      c.fillStyle = '#2b3036'; rr(c, x + 5, y + 5, w * 0.4, h * 0.46, 3); c.fill();
      for (let i = 0; i < 4; i++) { c.fillStyle = ['#e74c3c', '#2ecc71', '#f2c230', '#3498db'][i]!; c.fillRect(x + 8 + i * 8, y + 9, 4, 4); }
      c.fillStyle = '#1a1d21'; c.fillRect(x + w * 0.5, y + 6, w * 0.45, h * 0.4); // băng chuyền
      c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(x + w * 0.5 + i * w * 0.06, y + 6); c.lineTo(x + w * 0.5 + i * w * 0.06, y + 6 + h * 0.4); c.stroke(); }
      c.fillStyle = '#8a9096'; c.beginPath(); c.arc(x + w * 0.78, y + h * 0.72, s * 0.17, 0, 7); c.fill(); c.fillStyle = '#2a2d31'; c.beginPath(); c.arc(x + w * 0.78, y + h * 0.72, s * 0.07, 0, 7); c.fill();
      break;
    }
    case 'container': { // container hàng
      const col = ['#b5402e', '#2f6fa8', '#d98a2a', '#3f8a5a'][Math.floor(rand() * 4)]!;
      box(c, x, y, w, h, col, '#1d1d1f', d, 2);
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2; for (let i = 1; i < q.w * 2.4; i++) { c.beginPath(); c.moveTo(x + (i * w) / (q.w * 2.4), y + 2); c.lineTo(x + (i * w) / (q.w * 2.4), y + h - 2); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x + 2, y + 2, w - 4, h * 0.22);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x + w * 0.08, y + h * 0.5, w * 0.22, 3);
      break;
    }
    case 'chem': { // thùng hóa chất
      const n = q.w >= 1.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const bx = x + (i + 0.5) * (w / n), by = y + h / 2, br = Math.min(w / n, h) * 0.46;
        c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(bx + 3, by + 5, br, br * 0.9, 0, 0, 7); c.fill();
        c.fillStyle = i % 2 ? '#2f6fa8' : '#3f9a4a'; c.beginPath(); c.arc(bx, by, br, 0, 7); c.fill();
        c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.arc(bx, by, br * 0.72, 0, 7); c.fill();
        c.fillStyle = '#f2c230'; c.beginPath(); c.arc(bx, by, br * 0.3, 0, 7); c.fill();
        c.fillStyle = '#111'; c.font = `${br * 0.55}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('☣', bx, by + 1);
        if (rand() < 0.6) { c.fillStyle = 'rgba(120,230,90,.4)'; c.beginPath(); c.ellipse(bx + br, by + br * 1.1, br * 0.7, br * 0.35, 0.3, 0, 7); c.fill(); }
      }
      break;
    }
  }
}

/* ---------------------------------------- sàn + tường ---------------------------------------- */
function bakeFloor(c: C, th: RaidTheme, cols: number, rows: number, s: number, rand: () => number) {
  const W = cols * s, H = rows * s;
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
    c.fillStyle = (tx + ty) % 2 ? th.floorA : th.floorB; c.fillRect(tx * s, ty * s, s, s);
    if (th.pattern === 'concrete') { c.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + rand() * 0.05})`; c.fillRect(tx * s, ty * s, s, s); }
  }
  const gl = c.createLinearGradient(0, 0, W, H); gl.addColorStop(0, 'rgba(255,255,255,.14)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(255,255,255,.08)');
  c.fillStyle = gl; c.fillRect(0, 0, W, H);
  c.strokeStyle = th.grout; c.lineWidth = 1; c.beginPath();
  for (let x = 1; x < cols; x++) { c.moveTo(x * s + 0.5, 0); c.lineTo(x * s + 0.5, H); }
  for (let y = 1; y < rows; y++) { c.moveTo(0, y * s + 0.5); c.lineTo(W, y * s + 0.5); }
  c.stroke();
  if (th.pattern === 'clean') { // sọc xanh dẫn đường hành lang bệnh viện
    c.fillStyle = 'rgba(50,160,190,.28)'; c.fillRect(W / 2 - s * 0.14, 0, s * 0.28, H);
    c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(W / 2 - s * 0.03, 0, s * 0.06, H);
  } else if (th.pattern === 'concrete') { // vết nứt bê tông + vạch kẻ đường
    c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) { let x = rand() * W, y = rand() * H; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rand() - 0.5) * s * 1.1; y += rand() * s * 0.8; c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = 'rgba(242,194,48,.55)'; c.lineWidth = 3; c.setLineDash([s * 0.6, s * 0.4]); c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); c.setLineDash([]);
  } else if (th.pattern === 'plate') { // sàn thép nhám + vạch an toàn
    c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 1.5;
    for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) { c.beginPath(); c.moveTo(tx * s + s * 0.2, ty * s + s * 0.2); c.lineTo(tx * s + s * 0.5, ty * s + s * 0.5); c.moveTo(tx * s + s * 0.55, ty * s + s * 0.2); c.lineTo(tx * s + s * 0.8, ty * s + s * 0.45); c.stroke(); }
    c.save(); c.beginPath(); c.rect(s * 0.35, s * 0.35, W - s * 0.7, H - s * 0.7); c.rect(s * 0.6, s * 0.6, W - s * 1.2, H - s * 1.2); c.clip('evenodd');
    for (let i = -rows; i < (W + H) / (s * 0.5); i++) { c.fillStyle = i % 2 ? 'rgba(242,194,48,.42)' : 'rgba(10,10,10,.5)'; c.beginPath(); c.moveTo(i * s * 0.5, 0); c.lineTo(i * s * 0.5 + s * 0.5, 0); c.lineTo(i * s * 0.5 + s * 0.5 - H, H); c.lineTo(i * s * 0.5 - H, H); c.fill(); }
    c.restore();
  }
}

function bakeWalls(c: C, th: RaidTheme, cols: number, rows: number, s: number) {
  const W = cols * s, H = rows * s, t = s * 0.36;
  c.fillStyle = th.wall; c.fillRect(0, 0, W, t); c.fillRect(0, H - t, W, t); c.fillRect(0, 0, t, H); c.fillRect(W - t, 0, t, H);
  c.fillStyle = th.wallTop; c.fillRect(0, 0, W, t * 0.62); c.fillRect(0, H - t, W, t * 0.62); c.fillRect(0, 0, t * 0.62, H); c.fillRect(W - t, 0, t * 0.62, H);
  c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1; c.beginPath();
  for (let x = 0; x < cols * 2; x++) { c.moveTo(x * s * 0.5, 0); c.lineTo(x * s * 0.5, t * 0.62); c.moveTo(x * s * 0.5, H - t); c.lineTo(x * s * 0.5, H - t * 0.38); }
  c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2; c.strokeRect(t, t, W - t * 2, H - t * 2);
  const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.72); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)');
  c.fillStyle = v; c.fillRect(0, 0, W, H);
}

/** Vẽ MỘT LẦN nền phòng (sàn, trang trí, vật cản, tường, vignette) vào canvas cache. */
export function bakeRoom(cv: HTMLCanvasElement, lay: RoomLayout, th: RaidTheme, s: number, seed: number) {
  cv.width = Math.max(1, lay.cols * s); cv.height = Math.max(1, lay.rows * s);
  const c = cv.getContext('2d')!;
  let a = seed >>> 0 || 1;
  const rand = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
  bakeFloor(c, th, lay.cols, lay.rows, s, rand);
  bakeDecor(c, lay.decor, s, 0, 0, rand);
  for (const q of [...lay.solids].sort((p, r) => p.y - r.y)) drawSolid(c, q, s, rand);
  bakeWalls(c, th, lay.cols, lay.rows, s);
}

/* ---------------------------------------- tủ / rương / cổng ---------------------------------------- */
export function drawContainer(c: C, kind: ContainerKind, cx: number, cy: number, s: number, opened: boolean, th: RaidTheme, t: number) {
  const w = s * 0.92, h = s * 0.7, x = cx - w / 2, y = cy - h / 2;
  const med = th.light === 'hospital';
  const pal = kind === 'crate' ? ['#a77a3e', '#5e4121'] : kind === 'shelf' ? [med ? '#dfe9ee' : '#6a7480', med ? '#7f97a4' : '#343b44'] : [med ? '#cfe4e6' : '#7a8794', med ? '#6f9aa0' : '#3a444e'];
  box(c, x, y, w, h, opened ? '#4a4a46' : pal[0]!, pal[1]!, s * 0.14, 3);
  if (!opened) {
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1.2;
    if (kind === 'crate') { for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + 2, y + (i * h) / 4); c.lineTo(x + w - 2, y + (i * h) / 4); c.stroke(); } }
    else { c.beginPath(); c.moveTo(x + w / 2, y + 2); c.lineTo(x + w / 2, y + h - 2); c.stroke(); }
    const glint = 0.35 + 0.3 * Math.sin(t * 3 + cx);
    c.fillStyle = `rgba(255,236,160,${glint})`; c.beginPath(); c.arc(x + w - 5, y + 5, 3, 0, 7); c.fill();
    if (med && kind !== 'crate') { c.fillStyle = '#d93a3a'; c.fillRect(x + w / 2 - 1.5, y + h * 0.28, 3, h * 0.44); c.fillRect(x + w / 2 - h * 0.22, y + h * 0.5 - 1.5, h * 0.44, 3); }
  }
}

/** Cổng ải: khóa (đỏ, thanh chắn) hay mở (xanh, sáng, mũi tên). */
export function drawGate(c: C, x: number, y: number, s: number, locked: boolean, t: number, prog: number) {
  const p = 0.5 + 0.5 * Math.sin(t * 4), r = s * 1.2;
  const col = locked ? '255,70,60' : '80,225,120';
  const g = c.createRadialGradient(x, y, 0, x, y, r * 1.5); g.addColorStop(0, `rgba(${col},${0.34 + p * 0.2})`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 1.5, 0, 7); c.fill();
  c.fillStyle = '#1a1d20'; rr(c, x - s * 0.8, y - s * 0.5, s * 1.6, s * 1.0, 5); c.fill();
  c.strokeStyle = locked ? '#c9473d' : '#5adb74'; c.lineWidth = 3; rr(c, x - s * 0.8, y - s * 0.5, s * 1.6, s * 1.0, 5); c.stroke();
  if (locked) { c.strokeStyle = '#8a8f96'; c.lineWidth = 3; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x + i * s * 0.3, y - s * 0.45); c.lineTo(x + i * s * 0.3, y + s * 0.45); c.stroke(); } c.fillStyle = '#d9a82a'; c.fillRect(x - s * 0.16, y - s * 0.12, s * 0.32, s * 0.26); }
  else {
    c.fillStyle = `rgba(120,255,160,${0.35 + p * 0.3})`; c.beginPath(); c.moveTo(x, y - s * 0.38); c.lineTo(x + s * 0.4, y + s * 0.08); c.lineTo(x + s * 0.14, y + s * 0.08); c.lineTo(x + s * 0.14, y + s * 0.4); c.lineTo(x - s * 0.14, y + s * 0.4); c.lineTo(x - s * 0.14, y + s * 0.08); c.lineTo(x - s * 0.4, y + s * 0.08); c.closePath(); c.fill();
    if (prog > 0) { c.strokeStyle = '#5adb74'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + prog * 6.283); c.stroke(); }
  }
}
