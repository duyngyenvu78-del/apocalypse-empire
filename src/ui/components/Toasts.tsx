import { useEffect, useRef, useState } from 'react';
import { getAudioSettings, isMuted, playSfx } from '@/audio/audio';
import { useGameStore } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';

export function Toasts() {
  const toasts = useUiStore((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast de-toast ${t.kind === 'error' ? 'error' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

const calm = () => document.documentElement.dataset.motion === 'reduce';
const lowGfx = () => document.documentElement.dataset.gfx === 'low';

/** Số đếm tăng dần tới giá trị mới (không animate khi giảm / giảm chuyển động). */
export function useCountUp(value: number, ms = 700): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (value <= from.current || calm()) { from.current = value; setShown(value); return; }
    const a = from.current, t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const v = Math.round(a + (value - a) * (1 - (1 - k) * (1 - k)));
      from.current = v; setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

interface Fly { id: number; icon: string; x0: number; y0: number; dx: number; dy: number; delay: number; spark: boolean }
let flyId = 0;
const KINDS = [{ key: 'gold' as const, icon: '🪙', sel: '.cur-gold', sfx: 'coin' as const }, { key: 'gems' as const, icon: '💎', sel: '.cur-gem', sfx: 'gem' as const }];

/** Biểu tượng Vàng / Kim cương bay từ chỗ vừa chạm về ô tiền tệ ở thanh trên, kèm vài hạt lấp lánh nhỏ. Chỉ phản ứng khi số tăng. */
export function RewardFx() {
  const [flies, setFlies] = useState<Fly[]>([]);
  const last = useRef({ x: window.innerWidth / 2, y: window.innerHeight * 0.6 });
  useEffect(() => {
    const mv = (e: PointerEvent) => { last.current = { x: e.clientX, y: e.clientY }; };
    window.addEventListener('pointerdown', mv, true);
    let prev = { gold: useGameStore.getState().game.gold, gems: useGameStore.getState().game.gems };
    const unsub = useGameStore.subscribe((s) => {
      const g = s.game;
      for (const k of KINDS) {
        const d = g[k.key] - prev[k.key];
        if (d <= 0 || document.hidden) continue;
        const target = document.querySelector(k.sel)?.getBoundingClientRect();
        if (!target || calm()) { if (!calm()) playSfx(k.sfx); continue; }
        const n = lowGfx() ? 2 : Math.min(6, 2 + Math.floor(Math.log10(d + 1)));
        const { x, y } = last.current, tx = target.left + target.width / 2, ty = target.top + target.height / 2;
        const add: Fly[] = Array.from({ length: n }, (_, i) => ({
          id: ++flyId, icon: k.icon, x0: x + (i - n / 2) * 10, y0: y, dx: tx - x, dy: ty - y, delay: i * 70, spark: i % 2 === 0 && !lowGfx(),
        }));
        setFlies((f) => [...f.slice(-12), ...add]);
        setTimeout(() => { setFlies((f) => f.filter((a) => !add.includes(a))); }, 1000 + n * 70);
        setTimeout(() => {
          if (!isMuted() || getAudioSettings().sfx > 0) playSfx(k.sfx);
          const el = document.querySelector(k.sel); el?.classList.remove('cur-pop'); void (el as HTMLElement | null)?.offsetWidth; el?.classList.add('cur-pop');
        }, 650);
      }
      prev = { gold: g.gold, gems: g.gems };
    });
    return () => { window.removeEventListener('pointerdown', mv, true); unsub(); };
  }, []);
  if (!flies.length) return null;
  return (
    <div className="reward-fx" aria-hidden="true">
      {flies.map((f) => (
        <span key={f.id} className="reward-fly" style={{ left: f.x0, top: f.y0, animationDelay: `${f.delay}ms`, ['--dx' as string]: `${f.dx}px`, ['--dy' as string]: `${f.dy}px` }}>
          {f.icon}{f.spark && <i className="reward-spark" style={{ animationDelay: `${f.delay}ms` }} />}
        </span>
      ))}
    </div>
  );
}
