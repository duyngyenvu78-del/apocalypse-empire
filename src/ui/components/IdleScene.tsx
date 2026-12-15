import { useEffect, useRef, useState } from 'react';
import { isNightAt } from '@/systems/clock';
import { RESOURCES } from '@/data/resources';
import { useGame } from '@/store/gameStore';
import { Avatar } from './Avatar';

interface Pop { id: number; icon: string; x: number }

/**
 * Cảnh minh họa Treo: đội thám hiểm tuần tra quanh điểm đang treo, thỉnh thoảng nhặt tài nguyên (bong bóng bay lên).
 * Tần suất nhặt tỉ lệ với sản lượng/giờ (giả lập thời gian thực – số liệu thật vẫn theo công thức Treo).
 */
export function IdleScene({ poiIcon, poiName, active, full, eff, icons, boosted }: { poiIcon: string; poiName: string; active: boolean; full: boolean; eff: number; icons: string[]; boosted: boolean }) {
  const g = useGame((s) => s);
  const [pops, setPops] = useState<Pop[]>([]);
  const seq = useRef(0);
  const night = isNightAt(g.cycle.t);
  useEffect(() => {
    if (!active || full) return;
    const t = setInterval(() => {
      const icon = icons[Math.floor(Math.random() * icons.length)] ?? RESOURCES.scrap.icon;
      const id = ++seq.current;
      setPops((p) => [...p.slice(-5), { id, icon, x: 54 + Math.random() * 30 }]);
      setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 2200);
    }, boosted ? 1100 : 2200);
    return () => clearInterval(t);
  }, [active, full, icons, boosted]);
  const squad = [g.equippedCharacter, g.equippedCharacter, g.equippedCharacter].slice(0, 3);
  return (
    <div className={`idle-scene ${night ? 'night' : 'day'} ${active ? 'on' : 'off'} ${full ? 'full' : ''}`} aria-label={`Cảnh treo ở ${poiName}`}>
      <div className="is-sky"><i className="is-sun" /><i className="is-cloud c1" /><i className="is-cloud c2" /></div>
      <div className="is-hills" />
      <div className="is-ground" />
      <div className="is-poi" title={poiName}><span>{poiIcon}</span>{boosted && <b className="is-boost">×2</b>}</div>
      <div className="is-squad">
        {squad.map((c, i) => (
          <div key={i} className="is-walker" style={{ animationDelay: `${i * -1.6}s`, animationPlayState: active && !full ? 'running' : 'paused' }}>
            <Avatar characterId={c} outfitId={g.equippedOutfit} frameId="" size={38} female={g.profile.gender === 'female'} />
          </div>
        ))}
      </div>
      {pops.map((p) => <span key={p.id} className="is-pop" style={{ left: `${p.x}%` }}>+{p.icon}</span>)}
      {!active && <div className="is-msg">Đội đang nghỉ tại trại. Chọn một khu vực để xuất phát.</div>}
      {full && <div className="is-msg warn">📦 Kho đầy – hãy nhận thưởng!</div>}
      <span className="is-eff">⚔️ Hiệu suất {Math.round(eff * 100)}%</span>
    </div>
  );
}
