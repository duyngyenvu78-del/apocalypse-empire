import { useEffect, useRef } from 'react';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowEnd = () => {
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 2;
};

// 4 lớp toà nhà đổ nát: depth (0 xa → 1 gần), màu, cao tối đa. Hình dạng cố định theo chỉ số.
const LAYERS = [
  { d: 0.15, col: '#3a1418', h: 0.34, n: 9, haze: 0.5 },
  { d: 0.35, col: '#2a0f14', h: 0.4, n: 8, haze: 0.35 },
  { d: 0.65, col: '#1a0a0d', h: 0.48, n: 7, haze: 0.2 },
  { d: 1, col: '#0b0507', h: 0.55, n: 6, haze: 0 },
];
const rnd = (i: number, k: number) => ((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1 + 1) % 1;
const ease = (k: number) => 1 - Math.pow(1 - k, 3);

/** Nhân vật chính SVG nhiều lớp: balo, áo khoác tactical, súng; rim-light cam; thở + nhìn quanh bằng CSS. */
function Hero() {
  return (
    <svg className="hero-svg" viewBox="0 0 200 380" aria-hidden="true">
      <defs>
        <linearGradient id="hj" x1="0" x2="1"><stop offset="0" stopColor="#2b3328" /><stop offset="1" stopColor="#141a14" /></linearGradient>
        <linearGradient id="hp" x1="0" x2="1"><stop offset="0" stopColor="#1d2128" /><stop offset="1" stopColor="#0c0e12" /></linearGradient>
      </defs>
      <ellipse cx="100" cy="372" rx="62" ry="7" fill="#000" opacity=".5" />
      {/* balo (lớp sau) */}
      <g className="hero-breath">
        <rect x="52" y="120" width="60" height="96" rx="12" fill="#1c2118" />
        <rect x="58" y="164" width="48" height="36" rx="6" fill="#262d20" />
        <path d="M54 124 Q50 170 56 212" stroke="#ff7a3a" strokeWidth="1.5" fill="none" opacity=".55" />
        {/* chân */}
        <path d="M70 232 L68 360 L92 360 L98 250 Z" fill="url(#hp)" />
        <path d="M102 250 L110 360 L134 360 L128 232 Z" fill="url(#hp)" />
        <rect x="64" y="350" width="32" height="14" rx="4" fill="#07080a" />
        <rect x="106" y="350" width="32" height="14" rx="4" fill="#07080a" />
        <path d="M134 236 L137 356" stroke="#ff7a3a" strokeWidth="1.5" opacity=".6" />
        {/* thân: áo khoác */}
        <path d="M66 128 Q100 112 134 128 L142 244 Q100 258 60 244 Z" fill="url(#hj)" />
        <path d="M100 120 L100 250" stroke="#0a0d09" strokeWidth="2" />
        <rect x="70" y="190" width="22" height="26" rx="3" fill="#0f130e" />
        <rect x="108" y="190" width="22" height="26" rx="3" fill="#0f130e" />
        <path d="M66 128 Q100 112 134 128" stroke="#ff7a3a" strokeWidth="2" fill="none" opacity=".8" />
        <path d="M134 128 L142 244" stroke="#ff7a3a" strokeWidth="2" fill="none" opacity=".85" />
        <rect x="58" y="232" width="84" height="9" rx="3" fill="#0a0c08" />
        {/* tay + súng */}
        <path d="M134 134 L158 190 L142 204 L124 160 Z" fill="#232b20" />
        <path d="M66 136 L50 196 L70 204 L84 150 Z" fill="#1a2018" />
        <g transform="rotate(-14 100 205)">
          <rect x="40" y="198" width="124" height="9" rx="3" fill="#0a0b0d" />
          <rect x="132" y="192" width="30" height="7" rx="2" fill="#15171b" />
          <rect x="40" y="198" width="124" height="2" fill="#ff7a3a" opacity=".5" />
        </g>
        <circle cx="146" cy="200" r="8" fill="#c79a78" />
      </g>
      {/* đầu: mũ trùm + khăn */}
      <g className="hero-look">
        <rect x="90" y="98" width="20" height="22" rx="6" fill="#a97d5f" />
        <path d="M70 96 Q72 52 100 50 Q130 52 130 96 Q130 118 100 120 Q72 118 70 96 Z" fill="#1c241b" />
        <path d="M82 84 Q100 76 120 84 L118 100 Q100 106 84 100 Z" fill="#0b0d0a" />
        <rect x="88" y="88" width="9" height="4" rx="2" fill="#e8d9a0" opacity=".9" />
        <rect x="104" y="88" width="9" height="4" rx="2" fill="#e8d9a0" opacity=".9" />
        <path d="M74 104 Q100 124 128 104 L126 120 Q100 134 76 120 Z" fill="#5b2a22" />
        <path d="M130 90 Q130 56 100 50" stroke="#ff7a3a" strokeWidth="2.5" fill="none" opacity=".9" />
      </g>
    </svg>
  );
}

/**
 * Cảnh 2.5D nhẹ: bầu trời đỏ + sương, 4 lớp toà nhà parallax, đèn pha, tro bụi (Canvas 2D) và nhân vật SVG.
 * `from` = mức camera ban đầu (0 toàn cảnh → 1 cận nhân vật). Dừng khi ẩn tab; dọn sạch khi unmount.
 */
export function Backdrop({ from = 0, showHero = true }: { from?: number; showHero?: boolean }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cv = cvRef.current!, ctx = cv.getContext('2d')!;
    const still = reduced(), low = lowEnd();
    const dpr = low ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
    const N = still ? 0 : low ? 24 : 70;
    const parts = Array.from({ length: N }, (_, i) => ({ x: rnd(i, 1), y: rnd(i, 2), s: 0.6 + rnd(i, 3) * 1.8, v: 0.01 + rnd(i, 4) * 0.025, dr: 0.01 + rnd(i, 5) * 0.02 }));
    let W = 0, H = 0, raf = 0, last = 0, t = 0, cam = still ? 1 : from;
    const camStart = from, CAM_MS = 2600;
    let camT = 0;

    const resize = () => {
      const r = cv.getBoundingClientRect();
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    };
    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const gy = H * 0.8;
      const sky = ctx.createLinearGradient(0, 0, 0, gy);
      sky.addColorStop(0, '#1a0608'); sky.addColorStop(0.55, '#6a1a14'); sky.addColorStop(1, '#d4562a');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // đèn pha quét
      {
        for (let k = 0; k < 2; k++) {
          const on = still ? 0.12 : 0.1 + 0.08 * Math.max(0, Math.sin(t * (1.1 + k * 0.5) + k * 2)) * (Math.sin(t * 17 + k) > -0.85 ? 1 : 0.2);
          const bx = W * (0.22 + k * 0.56), ang = (still ? 0 : Math.sin(t * 0.5 + k * 3) * 0.35) + (k ? 0.2 : -0.2);
          ctx.save(); ctx.translate(bx, gy); ctx.rotate(ang);
          const g = ctx.createLinearGradient(0, 0, 0, -H * 0.9);
          g.addColorStop(0, `rgba(255,236,190,${on * 1.6})`); g.addColorStop(1, 'rgba(255,236,190,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(W * 0.14, -H * 0.9); ctx.lineTo(-W * 0.14, -H * 0.9); ctx.fill();
          ctx.restore();
        }
      }
      const e = ease(cam), fx = W * 0.5, fy = gy;
      LAYERS.forEach((L, li) => {
        const sc = 1 + e * (0.12 + L.d * 1.1);
        ctx.save();
        ctx.translate(fx, fy); ctx.scale(sc, sc); ctx.translate(-fx, -fy);
        ctx.translate(still ? 0 : Math.sin(t * 0.15) * 6 * L.d, 0);
        ctx.fillStyle = L.col;
        const bw = (W * 1.4) / L.n;
        for (let i = -1; i < L.n; i++) {
          const x = -W * 0.2 + i * bw, h = H * L.h * (0.45 + rnd(i + li * 9, 7) * 0.65), w = bw * (0.7 + rnd(i, li) * 0.35);
          ctx.beginPath();
          ctx.moveTo(x, gy + 40); ctx.lineTo(x, gy - h);
          // đỉnh gãy/nứt
          ctx.lineTo(x + w * 0.35, gy - h - H * 0.02 * rnd(i, 11)); ctx.lineTo(x + w * 0.6, gy - h + H * 0.03); ctx.lineTo(x + w, gy - h * (0.8 + rnd(i, 13) * 0.2));
          ctx.lineTo(x + w, gy + 40); ctx.fill();
          if (L.d >= 0.35 && L.d < 1) {
            ctx.fillStyle = 'rgba(255,170,80,.18)';
            for (let r = 0; r < 5; r++) if (rnd(i * 5 + r, li) > 0.7) ctx.fillRect(x + w * 0.2 + rnd(r, i) * w * 0.4, gy - h + 14 + r * 22, 5, 7);
            ctx.fillStyle = L.col;
          }
        }
        ctx.restore();
        // sương giữa các lớp
        if (L.haze) {
          const f = ctx.createLinearGradient(0, gy - H * 0.3, 0, gy + 20);
          f.addColorStop(0, 'rgba(160,50,40,0)'); f.addColorStop(1, `rgba(190,80,55,${L.haze})`);
          ctx.fillStyle = f; ctx.fillRect(0, gy - H * 0.3, W, H * 0.3 + 20);
        }
      });
      // mặt đất
      ctx.fillStyle = '#060304'; ctx.fillRect(0, gy + 6, W, H - gy);
      // tro bụi
      ctx.fillStyle = 'rgba(255,190,140,.55)';
      for (const p of parts) ctx.fillRect(p.x * W, p.y * H, p.s, p.s);
      const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.6)');
      ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      if (heroRef.current) {
        const k = 0.55 + 0.45 * e;
        heroRef.current.style.transform = `translate(-50%, ${(1 - e) * 8}%) scale(${k})`;
        heroRef.current.style.opacity = String(0.35 + 0.65 * e);
      }
    };
    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now; t += dt;
      if (cam < 1) { camT += dt * 1000; cam = Math.min(1, camStart + (1 - camStart) * (camT / CAM_MS)); }
      for (const p of parts) { p.y += p.v * dt; p.x += p.dr * dt; if (p.y > 1) p.y = 0; if (p.x > 1) p.x = 0; }
      draw();
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const onVis = () => (document.hidden ? stop() : start());

    resize(); draw();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);
    if (!still) start();
    return () => {
      stop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [from]);

  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={cvRef} />
      {showHero && <div className="hero" ref={heroRef}><Hero /></div>}
    </div>
  );
}
