import { getCharacter } from '@/data/characters';
import { baseOf, characterOf, getCosmetic, type Cosmetic } from '@/data/cosmetics';
import { useActions, useGame } from '@/store/gameStore';
import { Avatar } from '../components/Avatar';
import { fmt } from '../format';

/** Hồ sơ người chơi: avatar + khung + skin đang mặc, đổi tên, đổi trang phục đã sở hữu. */
export function ProfileScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const eq = g.cosmetics.equipped;
  const b = baseOf(eq.base), c = characterOf(g.equippedCharacter);
  const owned = (k: Cosmetic['kind']) => g.cosmetics.owned.map(getCosmetic).filter((x): x is Cosmetic => !!x && x.kind === k);

  return (
    <>
      <div className="card pf-hero">
        <div className="pf-halo"><Avatar frameId={eq.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={132} /></div>
        <b className="pf-name">{g.profile.name}</b>
        <div className="muted">{getCharacter(g.equippedCharacter)?.name}</div>
        <div className="chips pf-stats">
          <span className="chip">📅 Ngày {g.bestDay}</span>
          <span className="chip">⚔️ {fmt(g.stats.kills)}</span>
          <span className="chip">🗺️ {g.stats.expeditions}</span>
          <span className="chip">☠️ {g.stats.deaths}</span>
        </div>
        <span className="swatch">
          {[c.body, c.skin, c.hair, c.accent, b.tent, b.fenceTop].map((col, i) => <b key={i} style={{ background: col }} />)}
        </span>
      </div>
      {(['base', 'frame'] as const).map((k) => (
        <div key={k}>
          <h2 className="section">{k === 'base' ? 'Skin căn cứ' : 'Khung avatar'}</h2>
          <div className="card" style={{ padding: '4px 12px' }}>
            {owned(k).map((x) => (
              <div className="item" key={x.id}>
                <div className="icon-lg">{x.icon}</div>
                <div className="grow"><b>{x.name}</b></div>
                <button className="btn sm primary" disabled={eq[k] === x.id} onClick={() => act.equipCosmetic(x.id)}>{eq[k] === x.id ? 'Đang mặc' : 'Mặc'}</button>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="muted small">Thêm trang phục: Cửa hàng → 🎨.</p>
    </>
  );
}
