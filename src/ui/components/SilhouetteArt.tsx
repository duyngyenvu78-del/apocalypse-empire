import { useEffect, useRef } from 'react';
import type { ArtKind } from '@/data/story';
import { getDpr } from '../format';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const lowEnd = () => {
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 2;
};
const rnd = (i: number, k: number) => ((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1 + 1) % 1;

const SKY: Record<ArtKind, [string, string, string]> = {
  entry: ['#150a14', '#5a1f26', '#e0702f'],
  outbreak: ['#1a0507', '#6d1a14', '#e8581f'],
  camp: ['#0a0d1a', '#2a2036', '#b8532a'],
  defense: ['#07080f', '#1c1a2c', '#7a3a2a'],
};
const FIRE: Record<ArtKind, { x: number; s: number } | null> = {
  entry: { x: 0.74, s: 0.8 }, outbreak: null, camp: { x: 0.5, s: 1.6 }, defense: { x: 0.18, s: 1.1 },
};

/**
 * Tranh bóng đen nhiều lớp bằng Canvas 2D: bầu trời, đường chân trời đổ nát, lửa trại, khói, đốm lửa.
 * Số hạt có hạn; dừng khi ẩn tab; prefers-reduced-motion chỉ vẽ 1 khung tĩnh. Không dùng backdrop-filter.
 */
export function SilhouetteArt({ kind, image, className }: { kind: ArtKind; image?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (image) return;
    const cv = ref.current!, c2 = cv.getContext('2d');
    if (!c2) return;
    const ctx: CanvasRenderingContext2D = c2;
    const still = reduced(), dpr = Math.min(getDpr(), 2);
    const NE = still ? 0 : lowEnd() ? 18 : 40, NS = still ? 0 : 5;
    const embers = Array.from({ length: NE }, (_, i) => ({ x: rnd(i, 1), y: rnd(i, 2), v: 0.05 + rnd(i, 3) * 0.12, s: 1 + rnd(i, 4) * 1.6, ph: rnd(i, 5) * 6 }));
    const fire = FIRE[kind];
    let W = 0, H = 0, raf = 0, last = 0, t = 0;

    const resize = () => {
      const r = cv.getBoundingClientRect();
      W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      draw();
    };
    const skyline = (gy: number, col: string, hMax: number, n: number, seed: number, ruin: number) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H);
      n = Math.max(n, Math.round(n * (W / 720))); const bw = W / n;
      for (let i = 0; i <= n; i++) {
        const h = H * hMax * (0.3 + rnd(i, seed) * 0.7), x = i * bw, w = bw * (0.75 + rnd(i, seed + 3) * 0.3);
        ctx.lineTo(x, gy - h * 0.2); ctx.lineTo(x, gy - h);
        ctx.lineTo(x + w * 0.4, gy - h - H * 0.02 * ruin * rnd(i, seed + 5)); ctx.lineTo(x + w * 0.62, gy - h * (1 - 0.18 * ruin * rnd(i, seed + 7))); ctx.lineTo(x + w, gy - h * (0.7 + rnd(i, seed + 9) * 0.3));
      }
      ctx.lineTo(W, H); ctx.fill();
    };
    const person = (x: number, y: number, s: number, lean = 0) => {
      ctx.fillRect(x - 2 * s, y - 14 * s, 4 * s, 9 * s); // thân
      ctx.beginPath(); ctx.arc(x + lean * s, y - 17 * s, 2.4 * s, 0, 6.3); ctx.fill();
      ctx.fillRect(x - 2 * s, y - 5 * s, 1.6 * s, 5 * s); ctx.fillRect(x + 0.4 * s, y - 5 * s, 1.6 * s, 5 * s);
    };
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gy = H * 0.78, sk = SKY[kind];
      const g = ctx.createLinearGradient(0, 0, 0, gy);
      g.addColorStop(0, sk[0]); g.addColorStop(0.6, sk[1]); g.addColorStop(1, sk[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // sao / trăng mờ
      if (kind === 'camp' || kind === 'defense') {
        ctx.fillStyle = 'rgba(255,240,220,.7)';
        for (let i = 0; i < 28; i++) ctx.fillRect(rnd(i, 21) * W, rnd(i, 22) * gy * 0.6, 1.2, 1.2);
        ctx.fillStyle = 'rgba(240,225,200,.85)'; ctx.beginPath(); ctx.arc(W * 0.8, H * 0.18, Math.min(W, H) * 0.05, 0, 6.3); ctx.fill();
      } else { // mặt trời thấp, đục
        ctx.fillStyle = 'rgba(255,170,90,.35)'; ctx.beginPath(); ctx.arc(W * 0.3, gy - H * 0.06, Math.min(W, H) * 0.12, 0, 6.3); ctx.fill();
      }
      const flick = fire && !still ? 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 5.3) : 1;
      // lớp xa → gần
      if (kind === 'camp') { skyline(gy, '#1d1624', 0.12, 5, 40, 0); skyline(gy + 6, '#120d18', 0.08, 6, 44, 0); }
      else if (kind === 'defense') { skyline(gy - 4, '#1a1624', 0.2, 10, 50, 1); skyline(gy + 2, '#110d18', 0.12, 8, 54, 1); }
      else { skyline(gy - H * 0.03, '#2c1018', 0.3, 14, 7, 1); skyline(gy, '#3a1519', kind === 'outbreak' ? 0.4 : 0.34, 11, 1, 1); skyline(gy + 4, '#240d11', 0.3, 8, 2, 1); skyline(gy + 8, '#150709', 0.22, 6, 3, 1); }
      // khói
      if (kind === 'outbreak' || kind === 'entry') {
        for (let k = 0; k < 3; k++) {
          const bx = W * (0.2 + k * 0.28 + (kind === 'entry' ? 0.05 : 0));
          for (let j = 0; j < NS + (still ? 5 : 0); j++) {
            const p = still ? j / 5 : ((t * 0.05 + j / NS + k * 0.3) % 1);
            ctx.fillStyle = `rgba(20,10,12,${0.32 * (1 - p)})`;
            ctx.beginPath(); ctx.arc(bx + Math.sin(p * 5 + k) * 14 + p * 30, gy - H * 0.1 - p * H * 0.5, 8 + p * 38, 0, 6.3); ctx.fill();
          }
        }
      }
      // mặt đất
      ctx.fillStyle = '#070406'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, gy + H * 0.04);
      for (let i = 0; i <= 8; i++) ctx.lineTo((W * i) / 8, gy + H * (0.02 + rnd(i, 60) * 0.04));
      ctx.lineTo(W, H); ctx.fill();
      // lửa trại
      if (fire) {
        const fx = W * fire.x, fy = gy + H * 0.045, r = Math.min(W, H) * 0.3 * fire.s * flick;
        const gl = ctx.createRadialGradient(fx, fy, 0, fx, fy, r);
        gl.addColorStop(0, 'rgba(255,170,70,.55)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = gl; ctx.fillRect(fx - r, fy - r, r * 2, r * 2);
        ctx.fillStyle = '#ffc060'; ctx.beginPath(); ctx.ellipse(fx, fy - 3, 3 * fire.s * flick, 7 * fire.s * flick, 0, 0, 6.3); ctx.fill();
      }
      ctx.fillStyle = '#050304';
      if (kind === 'camp' && fire) { // lều + người quanh lửa
        const fx = W * fire.x, b = gy + H * 0.06;
        [[-0.32, 1.1], [0.3, 1], [-0.16, 0.7]].forEach(([dx, s], i) => {
          const x = fx + W * dx, h = H * 0.1 * s;
          ctx.beginPath(); ctx.moveTo(x - h * 0.8, b + i * 4); ctx.lineTo(x, b - h + i * 4); ctx.lineTo(x + h * 0.8, b + i * 4); ctx.fill();
        });
        person(fx - 22, b + 6, 1.3, 1); person(fx + 20, b + 6, 1.2, -1); person(fx + 36, b + 8, 1, -1);
      }
      if (kind === 'defense') { // tường rào, tháp canh, lính gác, xác sống phía xa
        const b = gy + H * 0.08;
        ctx.fillRect(0, b - H * 0.06, W, H * 0.03);
        for (let x = 4; x < W; x += 16) { ctx.beginPath(); ctx.moveTo(x, b - H * 0.06); ctx.lineTo(x + 4, b - H * 0.11); ctx.lineTo(x + 8, b - H * 0.06); ctx.fill(); }
        ctx.fillRect(W * 0.32, b - H * 0.3, 5, H * 0.3); ctx.fillRect(W * 0.32 + 36, b - H * 0.3, 5, H * 0.3);
        ctx.fillRect(W * 0.32 - 8, b - H * 0.33, 62, 7); person(W * 0.32 + 20, b - H * 0.3, 1.5);
        person(W * 0.62, b - H * 0.03, 1.4); person(W * 0.7, b - H * 0.03, 1.3, 1);
        for (let i = 0; i < 9; i++) { const zx = W * (0.5 + rnd(i, 70) * 0.5) + (still ? 0 : Math.sin(t * 0.8 + i) * 3), zy = gy + 4 + rnd(i, 71) * H * 0.04; ctx.fillStyle = '#0a0709'; person(zx, zy, 0.9, 2); }
      }
      if (kind === 'entry') { // tháp canh + người sống sót gác + zombie lấp ló phía xa (dàn ngang)
        const b = gy + H * 0.07, tx = W * 0.14, th = H * 0.34;
        ctx.fillStyle = '#050304';
        ctx.fillRect(tx - 14, b - th, 4, th); ctx.fillRect(tx + 10, b - th, 4, th);
        ctx.fillRect(tx - 22, b - th - 6, 52, 6); ctx.fillRect(tx - 18, b - th - 28, 3, 22); ctx.fillRect(tx + 15, b - th - 28, 3, 22);
        ctx.beginPath(); ctx.moveTo(tx - 24, b - th - 28); ctx.lineTo(tx - 2, b - th - 44); ctx.lineTo(tx + 26, b - th - 28); ctx.fill();
        person(tx, b - th - 6, 1.5, 1);
        ctx.fillRect(0, b - H * 0.045, W * 0.4, H * 0.02); for (let x = 4; x < W * 0.4; x += 14) ctx.fillRect(x, b - H * 0.075, 3, H * 0.03);
        if (fire) { const fx = W * fire.x, fb = gy + H * 0.075; person(fx - 26, fb, 1.3, 1); person(fx + 24, fb + 2, 1.2, -1); }
        ctx.fillStyle = '#0a0608';
        for (let i = 0; i < 12; i++) person(W * (0.3 + rnd(i, 90) * 0.7) * (i % 3 === 0 ? 0.9 : 1) + (still ? 0 : Math.sin(t * 0.6 + i) * 3), gy + 2 + rnd(i, 91) * H * 0.03, 0.7 + rnd(i, 92) * 0.35, 2);
      }
      if (kind === 'outbreak') { ctx.fillStyle = '#050304'; for (let i = 0; i < 7; i++) person(W * (0.1 + rnd(i, 80) * 0.8) + (still ? 0 : Math.sin(t * 0.7 + i) * 4), gy + H * (0.06 + rnd(i, 81) * 0.05), 1 + rnd(i, 82) * 0.6, 2); }
      // đốm lửa bay lên
      ctx.fillStyle = 'rgba(255,170,80,.9)';
      for (const e of embers) { const a = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + e.ph)); ctx.globalAlpha = a * (1 - e.y * 0.7); ctx.fillRect(e.x * W, e.y * H, e.s, e.s); }
      ctx.globalAlpha = 1;
      const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    }
    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now; t += dt;
      for (const e of embers) { e.y -= e.v * dt; e.x += Math.sin(t + e.ph) * 0.01 * dt; if (e.y < 0) { e.y = 0.7 + rnd(Math.floor(t * 10), 9) * 0.3; e.x = fire ? fire.x + (rnd(Math.floor(t * 7), 8) - 0.5) * 0.3 : rnd(Math.floor(t * 7), 8); } }
      draw(); raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf && !still) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const onVis = () => (document.hidden ? stop() : start());
    resize(); start();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis); };
  }, [kind, image]);

  if (image) return <img className={`sil-art ${className ?? ''}`} src={image} alt="" />;
  return <canvas ref={ref} className={`sil-art ${className ?? ''}`} aria-hidden="true" />;
}
