import { useEffect } from 'react';
import { useUiStore } from '@/store/uiStore';

/** Màn "NGÀY X" khi mở game vào ngày thật mới: hiện dần rồi mờ trong ~2 giây, chạm để bỏ qua. */
export function DaySplash() {
  const day = useUiStore((s) => s.daySplash);
  const hide = useUiStore((s) => s.showDaySplash);
  useEffect(() => {
    if (day === null) return;
    const t = setTimeout(() => hide(null), 2200);
    return () => clearTimeout(t);
  }, [day, hide]);
  if (day === null) return null;
  return (
    <div className="day-splash" onClick={() => hide(null)}>
      <div className="day-splash-text">NGÀY {day}</div>
    </div>
  );
}
