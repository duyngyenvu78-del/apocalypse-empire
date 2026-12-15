import { useEffect, useState, useSyncExternalStore } from 'react';
import { setAdPlaying } from '@/audio/audio';
import { AD_DEFS } from '@/data/shop';
import { adService } from '@/services';

/** Màn quảng cáo mô phỏng: đếm ngược rồi cho nhận thưởng. Bỏ qua sớm = không có thưởng. */
export function AdOverlay() {
  const req = useSyncExternalStore(adService.subscribe, adService.getSnapshot);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!req) return;
    setLeft(req.durationSec);
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [req]);

  useEffect(() => { setAdPlaying(!!req); return () => setAdPlaying(false); }, [req]);

  if (!req) return null;
  const def = AD_DEFS[req.placement];
  return (
    <div className="ad-screen">
      <button className="btn ghost sm ad-x" onClick={() => req.resolve({ completed: false })}>
        ✕ Bỏ qua
      </button>
      <div className="muted">QUẢNG CÁO (MÔ PHỎNG)</div>
      <div className="ad-fake">📺</div>
      <div>Xem để nhận: <b>{def.title}</b></div>
      {left > 0 ? (
        <div className="muted">Phần thưởng sau {left}s…</div>
      ) : (
        <button className="btn primary" onClick={() => req.resolve({ completed: true })}>
          🎁 Nhận thưởng
        </button>
      )}
    </div>
  );
}
