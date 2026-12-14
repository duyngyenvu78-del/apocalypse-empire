import { useState } from 'react';
import { baseOf, characterOf, getCosmetic, priceOf, type Cosmetic } from '@/data/cosmetics';
import { useActions, useGame } from '@/store/gameStore';
import { Avatar } from '../components/Avatar';
import { fmt } from '../format';

/** Hồ sơ người chơi: avatar + khung + skin đang mặc, đổi tên, đổi trang phục đã sở hữu. */
export function ProfileScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const [name, setName] = useState(g.profile.name);
  const eq = g.cosmetics.equipped;
  const b = baseOf(eq.base), c = characterOf(eq.character);
  const owned = (k: Cosmetic['kind']) => g.cosmetics.owned.map(getCosmetic).filter((x): x is Cosmetic => !!x && x.kind === k);

  return (
    <>
      <div className="card">
        <div className="who">
          <Avatar frameId={eq.frame} characterId={eq.character} size={76} />
          <div className="grow">
            <div className="row">
              <input className="input" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} onBlur={() => act.rename(name)} />
            </div>
            <div className="muted" style={{ marginTop: 4 }}>Kỷ lục Ngày {g.bestDay} · ⚔️ {fmt(g.stats.kills)} · 🗺️ {g.stats.expeditions} chuyến · ☠️ {g.stats.deaths}</div>
            <div className="muted">
              {getCosmetic(eq.character)?.name} · {getCosmetic(eq.base)?.name} · {getCosmetic(eq.frame)?.name}
            </div>
            <span className="swatch">
              {[c.body, c.skin, c.hair, c.accent, b.tent, b.fenceTop].map((col, i) => <b key={i} style={{ background: col }} />)}
            </span>
          </div>
        </div>
      </div>
      {(['character', 'base', 'frame'] as const).map((k) => (
        <div key={k}>
          <h2 className="section">{k === 'character' ? 'Skin nhân vật' : k === 'base' ? 'Skin căn cứ' : 'Khung avatar'}</h2>
          <div className="card" style={{ padding: '4px 12px' }}>
            {owned(k).map((x) => (
              <div className="item" key={x.id}>
                <div className="icon-lg">{x.icon}</div>
                <div className="grow"><b>{x.name}</b>{priceOf(x.id) === 0 && <span className="muted"> · mặc định</span>}</div>
                <button className="btn sm primary" disabled={eq[k] === x.id} onClick={() => act.equipCosmetic(x.id)}>{eq[k] === x.id ? 'Đang mặc' : 'Mặc'}</button>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="muted">Muốn thêm trang phục? Vào Cửa hàng → 🎨 Trang trí.</p>
    </>
  );
}

