import { useEffect } from 'react';
import { levelOfXp } from '@/core/balance';
import { rewardOfLevel, unlocksAt } from '@/systems/progress';
import { useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';

/** Thanh KN gọn ở header: chạm để mở màn Chọn nhân vật. */
export function XpBar() {
  const xp = useGame((g) => g.xp);
  const setCharOpen = useUiStore((s) => s.setCharOpen);
  const { level, into, need } = levelOfXp(xp);
  return (
    <button className="xp-bar" title={`Cấp ${level} · ${into}/${need} KN`} aria-label={`Cấp ${level}, ${into}/${need} KN. Mở chọn nhân vật`} onClick={() => setCharOpen(true)}>
      <b>Cấp {level}</b>
      <span className="xp-track"><i style={{ width: `${(into / need) * 100}%` }} /></span>
      <small>{into}/{need}</small>
    </button>
  );
}

/** Hiệu ứng lên cấp: hào quang + thưởng + mục vừa mở khóa. Tự tắt sau vài giây, chạm để đóng. */
export function LevelUpOverlay() {
  const lu = useUiStore((s) => s.levelUp);
  const close = useUiStore((s) => s.closeLevelUp);
  useEffect(() => {
    if (!lu) return;
    const t = setTimeout(close, 3600);
    return () => clearTimeout(t);
  }, [lu, close]);
  if (!lu) return null;
  const r = rewardOfLevel(lu.level), unlocks = Array.from({ length: lu.n }, (_, i) => unlocksAt(lu.level - lu.n + 1 + i)).flat();
  return (
    <div className="levelup" key={lu.seq} onClick={close}>
      <div className="levelup-card">
        <div className="levelup-rays" aria-hidden />
        <div className="levelup-tag">LÊN CẤP!</div>
        <div className="levelup-num">{lu.level}</div>
        <div className="levelup-rw">+{r.gold} 🪙 · +{r.mat} 🪵 · +{r.mat} 🔩</div>
        {unlocks.map((u) => <div key={u} className="levelup-un">🔓 {u}</div>)}
      </div>
    </div>
  );
}
