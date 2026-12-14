import { RESOURCE_IDS, RESOURCES } from '@/data/resources';
import { WEAPONS, getWeapon } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { TierBadge, WeaponStats } from '../components/WeaponStats';

export function InventoryScreen() {
  const weapons = useGame((g) => g.weapons);
  const equipped = useGame((g) => g.equipped);
  const resources = useGame((g) => g.resources);
  const act = useActions();
  const owned = WEAPONS.filter((w) => weapons[w.id]);
  const eq = getWeapon(equipped);

  return (
    <>
      <h2 className="section">Đang trang bị</h2>
      <div className="card row">
        <div className="icon-lg">{eq.icon}</div>
        <div className="grow">
          <b>{eq.name}</b> <TierBadge tier={eq.tier} />
          <WeaponStats w={eq} />
        </div>
      </div>

      <h2 className="section">Vũ khí ({owned.length})</h2>
      <div className="card" style={{ padding: '4px 12px' }}>
        {owned.map((w) => {
          const isEq = w.id === equipped;
          const count = weapons[w.id];
          return (
            <div className="item" key={w.id}>
              <div className="icon-lg">{w.icon}</div>
              <div className="grow">
                <b>{w.name}</b> <TierBadge tier={w.tier} /> {count > 1 && <span className="muted">×{count}</span>}
                <WeaponStats w={w} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button className="btn primary sm" disabled={isEq} onClick={() => act.equip(w.id)}>{isEq ? 'Đang dùng' : 'Trang bị'}</button>
                <button className="btn gold sm" disabled={isEq && count === 1} onClick={() => act.sellWeapon(w.id)}>Bán 🪙{w.sellPrice}</button>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="section">Nguyên liệu</h2>
      <div className="card" style={{ padding: '4px 12px' }}>
        {RESOURCE_IDS.map((id) => {
          const r = RESOURCES[id];
          const n = resources[id];
          return (
            <div className="item" key={id}>
              <div className="icon-lg">{r.icon}</div>
              <div className="grow">
                <b>{r.name}</b> <span className="muted">×{n}</span>
              </div>
              <button className="btn ghost sm" disabled={n < 1} onClick={() => act.sellResource(id, 1)}>Bán 1</button>
              <button className="btn gold sm" disabled={n < 1} onClick={() => act.sellResource(id, n)}>Bán hết</button>
            </div>
          );
        })}
      </div>
    </>
  );
}
