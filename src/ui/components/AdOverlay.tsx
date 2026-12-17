import { useEffect, useState, useSyncExternalStore } from 'react';
import { setAdPlaying } from '@/audio/audio';
import { AD_DEFS } from '@/data/shop';
import { adService } from '@/services';

/** Màn quảng cáo mô phỏng: đếm ngược rồi cho nhận thưởng. Bỏ qua sớm = không có thưởng. */
export function AdOverlay() {
  const req = useSyncExternalStore(adService.subscribe, adService.getSnapshot);
  const [timer, setTimer] = useState<{ req: typeof req; left: number }>({ req: null, left: 0 });

  useEffect(() => {
    if (!req) return;
    const durationMs = Math.max(0, req.durationSec * 1000);
    const endsAt = Date.now() + durationMs;
    setTimer({ req, left: durationMs });
    const t = window.setInterval(() => {
      const remaining = Math.max(0, endsAt - Date.now());
      setTimer({ req, left: remaining });
      if (remaining === 0) {
        window.clearInterval(t);
        if (req.placement === 'chest') req.resolve({ completed: true });
      }
    }, 100);
    return () => window.clearInterval(t);
  }, [req]);

  useEffect(() => { setAdPlaying(!!req); return () => setAdPlaying(false); }, [req]);

  if (!req) return null;
  const def = AD_DEFS[req.placement];
  const durationMs = Math.max(1, req.durationSec * 1000);
  const remainingMs = timer.req === req ? timer.left : durationMs;
  const progress = Math.min(1, Math.max(0, 1 - remainingMs / durationMs));
  return (
    <div className="ad-screen">
      <button className="btn ghost sm ad-x" onClick={() => req.resolve({ completed: false })}>
        ✕ Bỏ qua
      </button>
      <div className="muted">QUẢNG CÁO (MÔ PHỎNG)</div>
      <div className="ad-fake">📺</div>
      <div>Xem để nhận: <b>{def.title}</b></div>
      <div className="ad-progress" role="progressbar" aria-label="Thời gian quảng cáo" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
      {remainingMs > 0 ? (
        <div className="muted">Phần thưởng sau {Math.ceil(remainingMs / 1000)}s…</div>
      ) : req.placement === 'chest' ? (
        <div className="muted">Đang trao thưởng…</div>
      ) : (
        <button className="btn primary" onClick={() => req.resolve({ completed: true })}>
          🎁 Nhận thưởng
        </button>
      )}
    </div>
  );
}
