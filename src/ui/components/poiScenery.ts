import type { Decor, SceneLayout } from '@/data/poiLayouts';
import type { PoiKind } from '@/data/worldMap';

type C = CanvasRenderingContext2D;

/** Trang trí sàn cho từng loại công trình. Vẽ MỘT LẦN vào canvas nền cache (không tốn khung hình). */
export function bakeDecor(fc: C, decor: readonly Decor[], s: number, ox: number, oy: number, rand: () => number) {
  for (const d of decor) {
    fc.save();
    fc.translate(ox + d.x * s, oy + d.y * s);
    fc.rotate(d.a ?? 0);
    switch (d.t) {
      case 'toppled': { // kệ hàng đổ nằm nghiêng + hàng hóa văng
        const w = (d.w ?? 3) * s, h = s * 0.62;
        fc.fillStyle = 'rgba(0,0,0,.35)'; fc.fillRect(4, 6, w, h);
        fc.fillStyle = '#5a3d24'; fc.fillRect(0, 0, w, h);
        fc.fillStyle = '#2e2014'; fc.fillRect(3, 3, w - 6, h - 6);
        for (let i = 0; i < 3; i++) { fc.fillStyle = '#9a6e3e'; fc.fillRect(3, 3 + i * (h - 8) / 2.4, w - 6, 2); }
        const pal = ['#d94a3a', '#e8c24a', '#4aa3d9', '#6fbf68', '#c76fd9'];
        for (let i = 0; i < 9; i++) { fc.fillStyle = pal[i % pal.length]!; fc.fillRect(w * 0.06 + (i / 9) * w * 0.85, 5 + rand() * (h - 14), s * 0.12, s * 0.16); }
        fc.fillStyle = 'rgba(255,255,255,.18)'; fc.fillRect(0, 0, w, 2);
        for (let i = 0; i < 7; i++) { fc.fillStyle = pal[Math.floor(rand() * pal.length)]!; fc.fillRect(w * 0.1 + rand() * w * 0.9, h + 2 + rand() * s * 0.5, s * 0.1, s * 0.13); }
        break;
      }
      case 'cart': { // xe đẩy hàng lật nghiêng
        const w = s * 0.95, h = s * 0.6;
        fc.fillStyle = 'rgba(0,0,0,.3)'; fc.fillRect(3, 5, w, h);
        fc.strokeStyle = '#aab4bc'; fc.lineWidth = 1.5; fc.strokeRect(0, 0, w, h);
        fc.strokeStyle = 'rgba(190,200,208,.8)'; fc.lineWidth = 1;
        for (let i = 1; i < 6; i++) { fc.beginPath(); fc.moveTo((i * w) / 6, 0); fc.lineTo((i * w) / 6, h); fc.stroke(); }
        for (let i = 1; i < 3; i++) { fc.beginPath(); fc.moveTo(0, (i * h) / 3); fc.lineTo(w, (i * h) / 3); fc.stroke(); }
        fc.strokeStyle = '#c0392b'; fc.lineWidth = 3; fc.beginPath(); fc.moveTo(w, 2); fc.lineTo(w + s * 0.28, -s * 0.1); fc.stroke();
        fc.fillStyle = '#222'; for (const [cx, cy] of [[2, h + 2], [w - 3, h + 2], [w * 0.5, -3]] as const) { fc.beginPath(); fc.arc(cx, cy, 3, 0, 7); fc.fill(); }
        fc.fillStyle = '#e8c24a'; fc.fillRect(w * 0.2, h * 0.3, s * 0.15, s * 0.14);
        break;
      }
      case 'spill': { // đồ hộp, gói hàng vương vãi
        const pal = ['#d94a3a', '#e8c24a', '#4aa3d9', '#6fbf68', '#eee'];
        for (let i = 0; i < 8; i++) {
          const x = (rand() - 0.5) * s * 1.6, y = (rand() - 0.5) * s * 0.9;
          if (i % 2) { fc.fillStyle = 'rgba(0,0,0,.3)'; fc.beginPath(); fc.ellipse(x + 2, y + 3, s * 0.07, s * 0.04, 0, 0, 7); fc.fill(); fc.fillStyle = pal[i % pal.length]!; fc.beginPath(); fc.ellipse(x, y, s * 0.07, s * 0.07, 0, 0, 7); fc.fill(); fc.fillStyle = 'rgba(255,255,255,.55)'; fc.fillRect(x - s * 0.04, y - s * 0.03, s * 0.08, s * 0.02); }
          else { fc.fillStyle = pal[i % pal.length]!; fc.save(); fc.translate(x, y); fc.rotate(rand() * 3); fc.fillRect(-s * 0.07, -s * 0.05, s * 0.14, s * 0.1); fc.restore(); }
        }
        break;
      }
      case 'curtain': { // rèm y tế rách: thanh ray + các dải vải xơ xác
        const len = (d.w ?? 2) * s;
        fc.fillStyle = 'rgba(0,0,0,.25)'; fc.fillRect(5, 3, 4, len);
        fc.fillStyle = '#9aa7b0'; fc.fillRect(0, 0, 3, len);
        let y = 0, i = 0;
        while (y < len - 4) {
          const seg = s * (0.18 + rand() * 0.22), x = i % 2 ? 4 : 2;
          fc.fillStyle = i % 3 === 0 ? 'rgba(186,216,208,.78)' : 'rgba(158,196,190,.7)';
          fc.beginPath(); fc.moveTo(x, y); fc.lineTo(x + s * (0.28 + rand() * 0.2), y + 2); fc.lineTo(x + s * (0.05 + rand() * 0.2), y + seg); fc.lineTo(x, y + seg - 3); fc.closePath(); fc.fill();
          y += seg * 0.8; i++;
        }
        fc.fillStyle = 'rgba(130,20,20,.45)'; fc.beginPath(); fc.ellipse(s * 0.2, len * 0.55, s * 0.1, s * 0.05, 0.4, 0, 7); fc.fill();
        break;
      }
      case 'blood': {
        for (let i = 0; i < 7; i++) { fc.fillStyle = `rgba(${90 + Math.floor(rand() * 40)},8,8,${0.35 + rand() * 0.3})`; fc.beginPath(); fc.ellipse((rand() - 0.5) * s * 1.3, (rand() - 0.5) * s * 0.7, s * (0.08 + rand() * 0.2), s * (0.05 + rand() * 0.12), rand() * 3, 0, 7); fc.fill(); }
        fc.strokeStyle = 'rgba(80,8,8,.4)'; fc.lineWidth = s * 0.1; fc.lineCap = 'round'; fc.beginPath(); fc.moveTo(-s * 0.2, 0); fc.lineTo(s * 0.9, s * 0.25); fc.stroke(); // vệt lết
        break;
      }
      case 'oil': { // vũng dầu loang có ánh cầu vồng
        fc.fillStyle = 'rgba(8,8,10,.55)'; fc.beginPath(); fc.ellipse(0, 0, s * 0.8, s * 0.45, 0.3, 0, 7); fc.fill();
        const g = fc.createLinearGradient(-s * 0.6, 0, s * 0.6, 0); g.addColorStop(0, 'rgba(120,80,200,.2)'); g.addColorStop(0.5, 'rgba(60,200,150,.18)'); g.addColorStop(1, 'rgba(230,160,60,.2)');
        fc.fillStyle = g; fc.beginPath(); fc.ellipse(-s * 0.05, -s * 0.03, s * 0.55, s * 0.28, 0.3, 0, 7); fc.fill();
        break;
      }
      case 'scorch': { // vết cháy đen
        const g = fc.createRadialGradient(0, 0, 0, 0, 0, s * 1.2); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        fc.fillStyle = g; fc.beginPath(); fc.ellipse(0, 0, s * 1.2, s * 0.8, 0, 0, 7); fc.fill();
        break;
      }
      case 'debris': {
        for (let i = 0; i < 12; i++) { fc.fillStyle = `rgba(${70 + Math.floor(rand() * 70)},${70 + Math.floor(rand() * 60)},${60 + Math.floor(rand() * 50)},.9)`; fc.save(); fc.translate((rand() - 0.5) * s * 1.2, (rand() - 0.5) * s * 0.8); fc.rotate(rand() * 6); fc.fillRect(0, 0, s * (0.05 + rand() * 0.1), s * (0.04 + rand() * 0.07)); fc.restore(); }
        break;
      }
      case 'glass': {
        for (let i = 0; i < 14; i++) { const x = (rand() - 0.5) * s * 1.2, y = (rand() - 0.5) * s * 0.8; fc.fillStyle = `rgba(210,240,255,${0.35 + rand() * 0.4})`; fc.beginPath(); fc.moveTo(x, y); fc.lineTo(x + s * 0.06, y + s * 0.02); fc.lineTo(x + s * 0.02, y + s * 0.07); fc.closePath(); fc.fill(); }
        break;
      }
    }
    fc.restore();
  }
}

/** Nhấp nháy kiểu đèn huỳnh quang hỏng (0..1). */
const flick = (t: number, i: number) => {
  const a = Math.sin(t * 37 + i * 5.1) * Math.sin(t * 11 + i * 3.3);
  const gate = Math.sin(t * 0.9 + i * 2.7) > 0.55; // chỉ thỉnh thoảng mới chập chờn
  return gate && a > 0.2 ? 0.12 : (Math.sin(t * 2.2 + i) > 0.97 ? 0.4 : 1);
};

const pool = (c: C, x: number, y: number, rx: number, ry: number, col: string, a: number) => {
  if (a <= 0.01) return;
  c.save(); c.translate(x, y); c.scale(1, ry / rx); c.globalAlpha = a;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
};

/** Lớp ánh sáng + hiệu ứng riêng của từng công trình (vẽ mỗi khung, rất nhẹ: vài gradient). */
export function drawAmbience(c: C, kind: PoiKind, layout: SceneLayout, s: number, ox: number, oy: number, t: number) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  if (kind === 'supermarket') {
    // 3 dãy đèn huỳnh quang chập chờn: vệt sáng dài + quầng sáng xuống sàn
    const rows = [[3, 3.4], [6, 3.4], [9, 3.4], [3, 8.6], [8.6, 8.6], [6, 12.2]] as const;
    rows.forEach(([x, y], i) => {
      const f = flick(t, i);
      pool(c, ox + x * s, oy + y * s, s * 2.1, s * 1.6, 'rgba(210,255,230,.55)', 0.2 * f);
      c.globalAlpha = 0.65 * f; c.fillStyle = '#eafff2'; c.fillRect(ox + (x - 0.7) * s, oy + y * s - 2, s * 1.4, 4);
      c.globalAlpha = 0.18 * f; c.fillRect(ox + (x - 0.8) * s, oy + y * s - 5, s * 1.6, 10);
    });
    c.globalAlpha = 1;
  } else if (kind === 'hospital') {
    // ánh đèn hành lang xanh lạnh, nhịp thở chậm + đèn báo động đỏ chớp thỉnh thoảng
    const br = 0.7 + 0.3 * Math.sin(t * 1.4);
    for (const y of [3, 7, 11]) pool(c, ox + 6 * s, oy + y * s, s * 3.2, s * 1.5, 'rgba(70,200,210,.5)', 0.2 * br * flick(t, y));
    pool(c, ox + 6 * s, oy + 14 * s, s * 3, s * 1.4, 'rgba(90,220,200,.5)', 0.16);
    const alarm = Math.max(0, Math.sin(t * 2.6)) ** 6;
    pool(c, ox + 1.4 * s, oy + 1.4 * s, s * 3, s * 3, 'rgba(255,40,40,.55)', 0.22 * alarm);
    c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(30,110,130,.08)'; c.fillRect(ox, oy, s * 12, s * 16);
  } else if (kind === 'gas') {
    // xe cháy âm ỉ: ánh lửa cam chập chờn + tàn lửa bay lên
    const car = layout.props.find((p) => p.t === 'car');
    if (car) {
      const cx = ox + (car.x + car.w / 2) * s, cy = oy + (car.y + car.h / 2) * s;
      const fl = 0.75 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7.3) + 0.1 * Math.sin(t * 31);
      pool(c, cx, cy, s * 3.2, s * 2.4, 'rgba(255,120,30,.7)', 0.3 * fl);
      pool(c, cx, cy - s * 0.4, s * 1.2, s * 1.0, 'rgba(255,210,90,.8)', 0.25 * fl);
      for (let i = 0; i < 9; i++) {
        const k = (t * 0.45 + i / 9) % 1, x = cx + Math.sin(i * 7.7 + t * 1.3) * s * 0.7 * k, y = cy - k * s * 2.3;
        c.globalAlpha = (1 - k) * 0.85; c.fillStyle = i % 3 ? '#ff9a3a' : '#ffd97a'; c.fillRect(x, y, 2, 2);
      }
      c.globalAlpha = 1;
    }
  } else if (kind === 'factory') {
    // tia lửa điện từ máy móc + đèn cảnh báo quay màu hổ phách
    const ms = layout.props.filter((p) => p.t === 'machine');
    ms.forEach((m, i) => {
      const cyc = (t * 0.8 + i * 0.37) % 1.5;
      if (cyc > 0.35) return;
      const k = cyc / 0.35, bx = ox + (m.x + m.w * (0.3 + 0.4 * ((i * 7) % 3) / 2)) * s, by = oy + (m.y + m.h) * s - s * 0.25;
      pool(c, bx, by, s * 0.9, s * 0.7, 'rgba(120,190,255,.9)', 0.4 * (1 - k));
      c.strokeStyle = `rgba(190,230,255,${1 - k})`; c.lineWidth = 1.5;
      for (let j = 0; j < 7; j++) {
        const a = -Math.PI * (0.1 + 0.8 * ((j * 53 + i * 17) % 10) / 10), sp = s * (0.4 + ((j * 31) % 7) / 7 * 0.7), g = s * 0.9 * k * k;
        c.beginPath(); c.moveTo(bx + Math.cos(a) * sp * k * 0.6, by + Math.sin(a) * sp * k * 0.6 + g * 0.6);
        c.lineTo(bx + Math.cos(a) * sp * k, by + Math.sin(a) * sp * k + g); c.stroke();
      }
    });
    const ang = t * 3.2, wx = ox + 10.2 * s, wy = oy + 3.2 * s;
    for (let j = 0; j < 2; j++) {
      const a = ang + j * Math.PI, g = c.createLinearGradient(wx, wy, wx + Math.cos(a) * s * 4, wy + Math.sin(a) * s * 2.6);
      g.addColorStop(0, 'rgba(255,170,30,.4)'); g.addColorStop(1, 'rgba(255,170,30,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(wx, wy); c.lineTo(wx + Math.cos(a - 0.22) * s * 4, wy + Math.sin(a - 0.22) * s * 2.6); c.lineTo(wx + Math.cos(a + 0.22) * s * 4, wy + Math.sin(a + 0.22) * s * 2.6); c.fill();
    }
    pool(c, wx, wy, s * 0.5, s * 0.5, 'rgba(255,190,50,.9)', 0.5 + 0.4 * Math.sin(ang * 2));
  }
  c.restore();
}

/** Thùng phuy nổ. wob = rung khi trúng đòn (0..1). */
export function drawDrum(c: C, x: number, y: number, s: number, t: number, wob: number, hpFrac: number) {
  const w = s * 0.74, h = s * 0.9, px = x + (Math.random() - 0.5) * wob * 4, py = y;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(px + 4, py + h * 0.46, w * 0.55, s * 0.13, 0, 0, 7); c.fill();
  const g = c.createLinearGradient(px - w / 2, 0, px + w / 2, 0); g.addColorStop(0, '#7a1c14'); g.addColorStop(0.35, '#d8402c'); g.addColorStop(1, '#6a140e');
  c.fillStyle = g; c.beginPath(); c.roundRect?.(px - w / 2, py - h / 2, w, h, 5); if (!c.roundRect) c.rect(px - w / 2, py - h / 2, w, h); c.fill();
  c.fillStyle = '#e8e2d0'; c.beginPath(); c.ellipse(px, py - h / 2, w / 2, s * 0.1, 0, 0, 7); c.fill(); c.fillStyle = '#9a948a'; c.beginPath(); c.ellipse(px, py - h / 2, w * 0.3, s * 0.06, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1.5; for (const k of [0.3, 0.7]) { c.beginPath(); c.moveTo(px - w / 2, py - h / 2 + h * k); c.lineTo(px + w / 2, py - h / 2 + h * k); c.stroke(); }
  // biển cảnh báo dễ cháy nổ: sọc vàng-đen + ngọn lửa
  c.fillStyle = '#f2c230'; c.fillRect(px - w * 0.3, py - h * 0.18, w * 0.6, h * 0.3);
  c.fillStyle = '#16120c'; for (let i = 0; i < 3; i++) c.fillRect(px - w * 0.3 + i * w * 0.22, py - h * 0.18, w * 0.09, h * 0.3);
  c.fillStyle = '#d83a1a'; c.beginPath(); c.moveTo(px, py - h * 0.12); c.quadraticCurveTo(px + w * 0.16, py, px, py + h * 0.1); c.quadraticCurveTo(px - w * 0.16, py, px, py - h * 0.12); c.fill();
  c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(px - w * 0.4, py - h * 0.45, w * 0.1, h * 0.9);
  if (hpFrac < 1) { // đã nứt: rỉ dầu + chớp đỏ cảnh báo
    const b = 0.5 + 0.5 * Math.sin(t * 14);
    c.fillStyle = `rgba(255,70,40,${0.18 + 0.3 * b})`; c.beginPath(); c.arc(px, py, w * 0.8, 0, 7); c.fill();
    c.strokeStyle = '#150c06'; c.lineWidth = 2; c.beginPath(); c.moveTo(px - w * 0.2, py - h * 0.4); c.lineTo(px, py - h * 0.2); c.lineTo(px - w * 0.1, py); c.stroke();
  }
}

/** Vụ nổ: quầng lửa + sóng xung kích. k = tiến độ 0..1. */
export function drawBoom(c: C, px: number, py: number, r: number, k: number) {
  c.save(); c.globalCompositeOperation = 'lighter';
  const R = r * (0.35 + 0.65 * Math.min(1, k * 1.6));
  const g = c.createRadialGradient(px, py, 0, px, py, R);
  g.addColorStop(0, `rgba(255,250,200,${0.95 * (1 - k)})`); g.addColorStop(0.35, `rgba(255,150,40,${0.8 * (1 - k)})`); g.addColorStop(1, 'rgba(120,20,0,0)');
  c.fillStyle = g; c.beginPath(); c.arc(px, py, R, 0, 7); c.fill();
  c.strokeStyle = `rgba(255,220,160,${0.7 * (1 - k)})`; c.lineWidth = 4 * (1 - k) + 1; c.beginPath(); c.arc(px, py, r * (0.4 + 0.8 * k), 0, 7); c.stroke();
  c.restore();
}
