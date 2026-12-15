import { Glyph, Money } from '../components/Icon';
import { useEffect, useState } from 'react';
import { fmt } from '../format';
import { RESOURCES } from '@/data/resources';
import { useActions, useGame } from '@/store/gameStore';
import { questViews } from '@/systems/quests';
import { ProgressBar } from '../components/ProgressBar';

/** Hook: số lượng nhiệm vụ đã xong chưa nhận (chấm đỏ trên tab). */
export function useClaimableQuests(): number {
  const g = useGame((s) => s);
  return questViews(g).filter((q) => q.done && !q.claimed).length;
}

export function QuestsScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000); // tự làm mới khi qua ngày
    return () => clearInterval(t);
  }, []);
  const views = questViews(g, now);
  const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
  const leftMin = Math.max(0, Math.ceil((midnight.getTime() - now) / 60_000));

  return (
    <>
      <h2 className="section">Nhiệm vụ hằng ngày</h2>
      <p className="muted" style={{ marginTop: -4 }}>Làm mới sau {Math.floor(leftMin / 60)}g {leftMin % 60}p (0h hằng ngày).</p>
      <div className="card" style={{ padding: '4px 12px' }}>
        {views.map(({ def, progress, done, claimed }) => {
          const r = def.reward;
          const rest = Object.entries(r.resources ?? {}).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`).join(' ');
          const rewards = <>{r.gold ? <Money kind="gold" value={fmt(r.gold)} size={16} /> : null} {r.gems ? <Money kind="gem" value={r.gems} size={16} /> : null} {rest}</>;
          return (
            <div className="item" key={def.id}>
              <div className="icon-lg"><Glyph g={def.icon} size={34} /></div>
              <div className="grow">
                <b>{def.title}</b>
                <div className="muted">Thưởng: {rewards}</div>
                <div className="quest-bar"><ProgressBar value={progress} max={def.target} kind="grow" label={`${progress}/${def.target}`} /></div>
              </div>
              <button className={`btn sm ${done && !claimed ? 'primary' : 'ghost'}`} disabled={!done || claimed} onClick={() => act.claimQuest(def.id)}>
                {claimed ? '✔ Đã nhận' : done ? 'Nhận' : 'Chưa xong'}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
