import { useEffect, useRef } from 'react';
import { startIntroMusic } from '@/audio/audio';

const DURATION = 19;
const SCENES: { at: number; text: string; sub?: string }[] = [
  { at: 0, text: 'Năm 2031...', sub: 'Thế giới vẫn còn bình yên.' },
  { at: 4, text: 'Một đêm, bầu trời đỏ rực.', sub: 'Thứ gì đó đã rơi xuống từ trên cao.' },
  { at: 8, text: 'Dịch bệnh lan nhanh.', sub: 'Thành phố sụp đổ chỉ sau vài ngày.' },
  { at: 12, text: 'Bạn là người sống sót cuối cùng.', sub: 'Một ngọn lửa. Một cây rìu. Hết.' },
  { at: 15.5, text: 'APOCALYPSE EMPIRE', sub: 'Xây căn cứ. Cứu người. Giành lại thế giới.' },
];
const lerp = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, Math.max(0, k));
const mix = (a: number[], b: number[], k: number) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], k))).join(',')})`;
// Toà nhà cố định (x, rộng, cao theo tỉ lệ) để các khung hình nhất quán.
const BUILDINGS = Array.from({ length: 14 }, (_, i) => ({ x: i / 14, w: 0.05 + ((i * 37) % 5) / 100, h: 0.14 + ((i * 53) % 9) / 40 }));
const ZOMBIES = Array.from({ length: 7 }, (_, i) => ({ x: 0.1 + i * 0.14, ph: i * 1.7, sp: 0.012 + (i % 3) * 0.004 }));

function draw(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const gy = H * 0.72; // mặt đất
  const sc = t < 4 ? 0 : t < 8 ? 1 : t < 12 ? 2 : t < 15.5 ? 3 : 4;
  // Bầu trời theo từng khung
  const sky: number[][][] = [
    [[255, 170, 90], [70, 50, 90]], [[190, 40, 30], [30, 8, 16]], [[90, 25, 20], [12, 6, 8]],
    [[8, 12, 26], [2, 3, 8]], [[250, 190, 110], [40, 70, 110]],
  ];
  const [top, bot] = [sky[sc][1], sky[sc][0]];
  const g = ctx.createLinearGradient(0, 0, 0, gy);
  g.addColorStop(0, mix(top, top, 0)); g.addColorStop(1, mix(bot, bot, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Mặt trời / trăng / sao
  if (sc === 0) { ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(W * 0.7, gy - H * 0.12 + t * 6, W * 0.09, 0, 7); ctx.fill(); }
  if (sc === 3) {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 40; i++) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i)); ctx.fillRect(((i * 97) % 100) / 100 * W, ((i * 53) % 55) / 100 * gy, 2, 2); }
    ctx.globalAlpha = 1; ctx.fillStyle = '#dfe6f0'; ctx.beginPath(); ctx.arc(W * 0.8, H * 0.12, W * 0.05, 0, 7); ctx.fill();
  }
  if (sc === 4) { ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(W * 0.5, gy - H * 0.02 - Math.min(1, (t - 15.5) / 3.5) * H * 0.1, W * 0.12, 0, 7); ctx.fill(); }
  // Thiên thạch (khung 2)
  if (sc === 1) {
    ctx.strokeStyle = '#ffb36b'; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const k = ((t * 0.5 + i * 0.37) % 1), x = ((i * 61) % 100) / 100 * W + k * W * 0.2, y = k * gy;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 26, y - 52); ctx.stroke();
    }
  }
  // Toà nhà
  const lit = sc === 0 ? 0.9 : sc === 1 ? 0.5 : 0;
  BUILDINGS.forEach((b, i) => {
    const h = b.h * H * (sc >= 2 ? 0.8 - (i % 3) * 0.12 : 1);
    ctx.fillStyle = sc === 4 ? '#1d2a33' : sc === 3 ? '#070a10' : '#1a1218';
    ctx.fillRect(b.x * W, gy - h, b.w * W, h);
    if (lit && (sc === 0 || Math.sin(t * 9 + i * 3) > 0)) {
      ctx.fillStyle = `rgba(255,220,130,${lit})`;
      for (let r = 0; r < h / 22 - 1; r++) ctx.fillRect(b.x * W + 5, gy - h + 8 + r * 22, 4, 6);
    }
  });
  // Mặt đất
  ctx.fillStyle = sc === 4 ? '#243018' : '#0c0f0b'; ctx.fillRect(0, gy, W, H - gy);
  // Cháy ở chân trời
  if (sc === 2) {
    const f = ctx.createLinearGradient(0, gy - H * 0.2, 0, gy);
    f.addColorStop(0, 'rgba(255,90,20,0)'); f.addColorStop(1, `rgba(255,120,30,${0.55 + 0.15 * Math.sin(t * 12)})`);
    ctx.fillStyle = f; ctx.fillRect(0, gy - H * 0.2, W, H * 0.2);
  }
  // Xác sống
  if (sc === 2 || sc === 3) {
    ZOMBIES.forEach((z) => {
      const x = ((z.x + (t - 8) * z.sp) % 1.1) * W, bob = Math.sin(t * 4 + z.ph) * 3, s = sc === 2 ? 1 : 0.7, y = gy + H * 0.04 + (z.ph % 3) * 8;
      ctx.fillStyle = '#05070a';
      ctx.fillRect(x - 6 * s, y - 34 * s + bob, 12 * s, 24 * s); // thân
      ctx.fillRect(x - 5 * s, y - 46 * s + bob, 10 * s, 11 * s); // đầu
      ctx.fillRect(x + 4 * s, y - 32 * s + bob, 20 * s, 4 * s); // tay duỗi
      ctx.fillRect(x - 5 * s, y - 10 * s, 4 * s, 10 * s + (bob > 0 ? 2 : 0)); ctx.fillRect(x + 1 * s, y - 10 * s, 4 * s, 10 * s);
      if (sc === 3) { ctx.fillStyle = '#ff2a2a'; ctx.fillRect(x - 3 * s, y - 42 * s + bob, 2 * s, 2 * s); ctx.fillRect(x + 1 * s, y - 42 * s + bob, 2 * s, 2 * s); }
    });
  }
  // Người sống sót + lửa trại (khung 4)
  if (sc === 3) {
    const cx = W * 0.5, cy = gy + H * 0.1, fl = 1 + 0.15 * Math.sin(t * 15);
    const gl = ctx.createRadialGradient(cx, cy - 10, 4, cx, cy - 10, W * 0.5);
    gl.addColorStop(0, 'rgba(255,150,50,0.55)'); gl.addColorStop(1, 'rgba(255,150,50,0)');
    ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ff8a1e'; ctx.beginPath(); ctx.moveTo(cx - 12, cy); ctx.quadraticCurveTo(cx, cy - 46 * fl, cx + 12, cy); ctx.fill();
    ctx.fillStyle = '#ffd34a'; ctx.beginPath(); ctx.moveTo(cx - 6, cy); ctx.quadraticCurveTo(cx, cy - 26 * fl, cx + 6, cy); ctx.fill();
    ctx.fillStyle = '#000'; ctx.fillRect(cx + 34, cy - 40, 14, 30); ctx.beginPath(); ctx.arc(cx + 41, cy - 48, 8, 0, 7); ctx.fill();
    ctx.fillRect(cx + 30, cy - 36, 4, 22); // tay cầm rìu
  }
  // Căn cứ + cờ (khung 5)
  if (sc === 4) {
    ctx.fillStyle = '#10150d';
    for (let i = 0; i < 9; i++) { ctx.fillRect(W * 0.12 + i * W * 0.095, gy - 26, 10, 36); ctx.beginPath(); ctx.moveTo(W * 0.12 + i * W * 0.095, gy - 26); ctx.lineTo(W * 0.12 + i * W * 0.095 + 5, gy - 38); ctx.lineTo(W * 0.12 + i * W * 0.095 + 10, gy - 26); ctx.fill(); }
    ctx.fillRect(W * 0.46, gy - 90, 6, 100);
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(W * 0.46 + 6, gy - 90); ctx.lineTo(W * 0.46 + 46 + Math.sin(t * 6) * 4, gy - 78); ctx.lineTo(W * 0.46 + 6, gy - 66); ctx.fill();
  }
  // Hạt tro rơi
  if (sc >= 1 && sc <= 3) {
    ctx.fillStyle = 'rgba(255,200,150,.5)';
    for (let i = 0; i < 30; i++) ctx.fillRect(((i * 71 + t * 14) % 100) / 100 * W, ((i * 37 + t * 40) % 100) / 100 * H, 2, 2);
  }
  // Mờ dần vào/ra mỗi khung + tối viền
  const local = SCENES[sc].at, end = sc === 4 ? DURATION : SCENES[sc + 1].at;
  const fade = Math.min((t - local) / 0.6, (end - t) / 0.6, 1);
  ctx.fillStyle = `rgba(0,0,0,${1 - Math.max(0, Math.min(1, fade))})`; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, H * 0.7);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  // Chữ
  const a = Math.max(0, Math.min(1, Math.min((t - local - 0.4) / 0.7, (end - t - 0.2) / 0.5)));
  ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
  const big = sc === 4;
  ctx.font = `800 ${big ? W * 0.095 : W * 0.065}px system-ui, sans-serif`;
  ctx.fillText(SCENES[sc].text, W / 2, H * (big ? 0.2 : 0.14), W * 0.92);
  ctx.font = `500 ${W * 0.04}px system-ui, sans-serif`; ctx.fillStyle = '#e8ddc4';
  ctx.fillText(SCENES[sc].sub ?? '', W / 2, H * (big ? 0.2 : 0.14) + W * 0.075, W * 0.92);
  ctx.globalAlpha = 1; ctx.shadowBlur = 0;
}

/** Đoạn mở đầu ~19s: 5 khung hình động vẽ bằng Canvas + chữ + nhạc tạo bằng Web Audio. */
export function Intro({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!;
    const stopMusic = startIntroMusic(DURATION);
    const start = performance.now();
    let raf = 0, done = false;
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, r.width, r.height, Math.min(t, DURATION - 0.01));
      if (t >= DURATION) { if (!done) { done = true; onDone(); } return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); stopMusic(); };
  }, [onDone]);
  return (
    <div className="gate intro">
      <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block' }} />
      <button className="btn sm ghost intro-skip" onClick={onDone}>Bỏ qua ›</button>
    </div>
  );
}
