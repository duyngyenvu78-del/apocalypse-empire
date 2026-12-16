import { useEffect, useRef } from 'react';
import { BUST, PORTRAIT_BOX, drawCharacterRegion, type Pose } from '@/game/characterRenderer';
import { appearanceKey, type Appearance } from '@/systems/appearance';

/**
 * Chân dung nhân vật (Hồ sơ, Túi đồ, Cửa hàng xem thử, Chọn nhân vật, avatar) — gọi CHUNG CharacterRenderer.
 * crop 'full' = toàn thân chính diện; 'bust' = đầu + vai (avatar). Lấp đầy khung chứa; thở/chớp mắt nhờ cache khung.
 */
export function CharacterCanvas({ A, crop = 'full', pose = 'idle', className = '', animate = true, flip = false }: { A: Appearance; crop?: 'full' | 'bust'; pose?: Pose; className?: string; animate?: boolean; flip?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = appearanceKey(A) + A.pal.skin + A.pal.hair + A.pal.body + A.pal.legs + A.pal.accent;
  const live = useRef({ A, crop, pose, flip });
  live.current = { A, crop, pose, flip };
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    let raf = 0, last = 0, seen = true, w = 0, h = 0;
    const draw = (now: number) => {
      const { A: a, crop: cr, pose: ps, flip: fl } = live.current;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const t = now / 1000;
      if (cr === 'bust') drawCharacterRegion(ctx, a, BUST, 0, 0, cv.width, cv.height, { t, pose: ps });
      else {
        const R = PORTRAIT_BOX, ux = cv.width / (R.x1 - R.x0), uy = cv.height / (R.y1 - R.y0), u = Math.min(ux, uy);
        const dw = (R.x1 - R.x0) * u, dh = (R.y1 - R.y0) * u;
        if (fl) { ctx.save(); ctx.translate(cv.width, 0); ctx.scale(-1, 1); }
        drawCharacterRegion(ctx, a, R, (cv.width - dw) / 2, cv.height - dh, dw, dh, { t, pose: ps });
        if (fl) ctx.restore();
      }
    };
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, Math.round(cv.clientWidth * dpr)); h = Math.max(1, Math.round(cv.clientHeight * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      draw(performance.now());
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!seen || document.hidden || now - last < 40) return;
      last = now; draw(now);
    };
    size();
    const ro = new ResizeObserver(size); ro.observe(cv);
    const io = new IntersectionObserver((e) => { seen = !!e[0]?.isIntersecting; }); io.observe(cv);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (animate && !still) raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [key, crop, pose, animate, flip]);
  return <canvas ref={ref} className={`char-cv ${className}`} aria-hidden="true" />;
}
