import { GEAR, WEAR_SLOTS } from '@/core/balance';
import { RESOURCE_IDS, RESOURCES } from '@/data/resources';
import { SLOT_ORDER, WEAPONS, getWeapon, isWeaponSlot } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { activeSets, combatOf, gearDur, gearLevel } from '@/systems/gear';
import { TierBadge, WeaponStats } from '../components/WeaponStats';

const BONUS: Record<string, string> = { atkPct: 'ATK', crit: 'Chí mạng', dodge: 'Né', def: 'Giáp', regen: 'Hồi/kill', fire: 'Cháy', bleed: 'Chảy máu', stun: 'Choáng' };

export function InventoryScreen() {
  const g = useGame((s) => s);
  const { weapons, equipped, resources } = g;
  const act = useActions();
  const cb = combatOf(g), sets = activeSets(g);
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  const isWorn = (id: string) => id === equipped || WEAR_SLOTS.some((k) => g.gear.slots[k] === id);
  const tile = (label: string, id: string, onOff?: () => void) => {
    const w = id && weapons[id] ? getWeapon(id) : null;
    return (
      <div className="item" key={label}>
        <div className="icon-lg">{w ? w.icon : '▫️'}</div>
        <div className="grow">
          <span className="muted">{label}: </span>{w ? <><b>{w.name}</b> <TierBadge tier={w.tier} /> <span className="badge" style={{ color: 'var(--gold)' }}>+{gearLevel(g, w.id)}</span>{w.durability > 0 && <span className="small" style={{ color: gearDur(g, w.id) <= 0 ? 'var(--warn)' : undefined }}> 🛠️{gearDur(g, w.id)}/{w.durability}</span>}</> : <span className="muted">Trống</span>}
        </div>
        {w && onOff && <button className="btn ghost sm" onClick={onOff}>Tháo</button>}
      </div>
    );
  };

  return (
    <>
      <h2 className="section">Đang trang bị</h2>
      <div className="card" style={{ padding: '4px 12px' }}>
        {tile('Vũ khí', equipped)}
        {WEAR_SLOTS.map((k) => tile(GEAR.slots[k].label, g.gear.slots[k], () => act.unequip(k)))}
        <div className="small" style={{ padding: '6px 0' }}>
          ⚔️ ATK {cb.weapon.atk} · 🛡️ Giáp {pc(cb.def)} · 💨 Né {pc(cb.dodge)} · 💥 Chí mạng {pc(cb.weapon.critRate)}{cb.regen > 0 ? ` · 📿 Hồi ${pc(cb.regen)}/kill` : ''}
          {sets.map((st) => <div key={st.key} style={{ color: 'var(--ok)' }}>✨ Bộ {st.name} {st.count}/{st.total}: {Object.entries(st.bonus).map(([k, v]) => `${BONUS[k] ?? k} +${pc(v)}`).join(', ')}</div>)}
        </div>
      </div>

      {SLOT_ORDER.map((slot) => {
        const list = WEAPONS.filter((w) => w.slot === slot && weapons[w.id]);
        if (list.length === 0) return null;
        return (
          <div key={slot}>
            <h2 className="section">{GEAR.slots[slot].icon} {GEAR.slots[slot].label} ({list.length})</h2>
            <div className="card" style={{ padding: '4px 12px' }}>
              {list.map((w) => {
                const worn = isWorn(w.id), count = weapons[w.id];
                return (
                  <div className="item" key={w.id}>
                    <div className="icon-lg">{w.icon}</div>
                    <div className="grow">
                      <b>{w.name}</b> <TierBadge tier={w.tier} /> {count > 1 && <span className="muted">×{count}</span>}
                      <WeaponStats w={w} />
                      {w.durability > 0 && <div className="small">+{gearLevel(g, w.id)} · 🛠️ {gearDur(g, w.id)}/{w.durability}</div>}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {slot === 'consumable'
                        ? <button className="btn primary sm" disabled={w.heal <= 0} onClick={() => act.useItem(w.id)}>{w.heal > 0 ? 'Dùng' : 'Ném khi đánh'}</button>
                        : <button className="btn primary sm" disabled={worn || !!g.run} onClick={() => act.equip(w.id)}>{worn ? 'Đang dùng' : isWeaponSlot(slot) ? 'Cầm' : 'Mặc'}</button>}
                      <button className="btn gold sm" disabled={worn && count === 1} onClick={() => act.sellWeapon(w.id)}>Bán 🪙{w.sellPrice}</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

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
