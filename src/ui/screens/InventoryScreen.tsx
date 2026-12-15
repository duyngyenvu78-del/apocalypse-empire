import { useState } from 'react';
import { GEAR, WEAR_SLOTS, maxHpOf } from '@/core/balance';
import type { GearSlot, WearSlot } from '@/core/types';
import { RESOURCE_IDS, RESOURCES } from '@/data/resources';
import { SLOT_ORDER, TIER_INFO, WEAPONS, getWeapon, isWeaponSlot } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { activeSets, combatOf, gearDur, gearLevel } from '@/systems/gear';
import { Avatar } from '../components/Avatar';
import { TierBadge, WeaponStats } from '../components/WeaponStats';

const BONUS: Record<string, string> = { atkPct: 'ATK', crit: 'Chí mạng', dodge: 'Né', def: 'Giáp', regen: 'Hồi/kill', fire: 'Cháy', bleed: 'Chảy máu', stun: 'Choáng' };

type SlotKey = 'main' | WearSlot;
const SLOT_LAYOUT: { key: SlotKey; label: string; icon: string }[] = [
  { key: 'main', label: 'Vũ khí chính', icon: '⚔️' }, { key: 'helmet', label: 'Mũ bảo hộ', icon: '⛑️' },
  { key: 'sidearm', label: 'Vũ khí phụ', icon: '🔪' }, { key: 'armor', label: 'Áo giáp', icon: '🦺' },
  { key: 'boots', label: 'Giày chiến thuật', icon: '🥾' }, { key: 'accessory', label: 'Phụ kiện sinh tồn', icon: '💍' },
];
const matches = (key: SlotKey | null, slot: GearSlot) => (key === null ? true : key === 'main' ? isWeaponSlot(slot) : key === slot);

export function InventoryScreen() {
  const g = useGame((s) => s);
  const { weapons, equipped, resources } = g;
  const act = useActions();
  const [sel, setSel] = useState<SlotKey | null>(null);
  const cb = combatOf(g), sets = activeSets(g);
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  const isWorn = (id: string) => id === equipped || WEAR_SLOTS.some((k) => g.gear.slots[k] === id);
  const idOf = (k: SlotKey) => (k === 'main' ? equipped : g.gear.slots[k]);
  const stat = (icon: string, label: string, v: string) => <div className="small" key={label}>{icon} {label}: <b>{v}</b></div>;
  const cell = (k: (typeof SLOT_LAYOUT)[number]) => {
    const id = idOf(k.key), w = id && weapons[id] ? getWeapon(id) : null, on = sel === k.key;
    return (
      <button key={k.key} className="card" onClick={() => setSel(on ? null : k.key)} title={k.label}
        style={{ padding: 6, minHeight: 76, textAlign: 'center', cursor: 'pointer', borderColor: on ? 'var(--gold)' : w ? TIER_INFO[w.tier].color : undefined, outline: on ? '2px solid var(--gold)' : undefined }}>
        <div style={{ fontSize: 26 }}>{w ? w.icon : k.icon}</div>
        <div className="small muted" style={{ fontSize: 10 }}>{k.label}</div>
        <div className="small" style={{ fontSize: 10 }}>{w ? <>{w.name} <span style={{ color: 'var(--gold)' }}>+{gearLevel(g, w.id)}</span></> : 'Trống'}</div>
      </button>
    );
  };
  const left = SLOT_LAYOUT.filter((_, i) => i % 2 === 0), right = SLOT_LAYOUT.filter((_, i) => i % 2 === 1);

  return (
    <>
      <h2 className="section">Nhân vật</h2>
      <div className="card" style={{ padding: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.3fr 1fr', gap: 8, alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 8 }}>{left.map(cell)}</div>
          <div style={{ textAlign: 'center' }}>
            <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.cosmetics.equipped.character} size={110} />
            <div style={{ marginTop: 6, textAlign: 'left', display: 'inline-block' }}>
              {stat('❤️', 'Máu tối đa', `${maxHpOf(g.day)}`)}
              {stat('⚔️', 'Tấn công', `${cb.weapon.atk}`)}
              {stat('🛡️', 'Phòng thủ', `${pc(cb.def)}${cb.dodge > 0 ? ` · né ${pc(cb.dodge)}` : ''}`)}
              {stat('👟', 'Tốc độ di chuyển', `${100 + Math.round(cb.move * 100)}%`)}
              {stat('💥', 'Tỉ lệ chí mạng', pc(cb.weapon.critRate))}
            </div>
          </div>
          <div style={{ display: 'grid', gap: 8 }}>{right.map(cell)}</div>
        </div>
        {sets.map((st) => <div className="small" key={st.key} style={{ color: 'var(--ok)', marginTop: 6 }}>✨ Bộ {st.name} {st.count}/{st.total}: {Object.entries(st.bonus).map(([k, v]) => `${BONUS[k] ?? k} +${pc(v)}`).join(', ')}</div>)}
        <div className="small muted" style={{ marginTop: 6 }}>{sel ? `Đang lọc: ${SLOT_LAYOUT.find((x) => x.key === sel)!.label} — bấm lại ô để bỏ lọc.` : 'Bấm vào một ô trang bị để lọc món cùng loại trong túi.'}</div>
      </div>

      {SLOT_ORDER.filter((slot) => matches(sel, slot)).map((slot) => {
        const list = WEAPONS.filter((w) => w.slot === slot && weapons[w.id]);
        if (list.length === 0) return sel ? <div className="muted small" key={slot} style={{ padding: 8 }}>Chưa có món {GEAR.slots[slot].label.toLowerCase()} nào — mua ở Cửa hàng hoặc chế tạo ở Xưởng.</div> : null;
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
                        : worn && !isWeaponSlot(slot)
                          ? <button className="btn ghost sm" disabled={!!g.run} onClick={() => act.unequip(slot as WearSlot)}>Tháo ra</button>
                          : <button className="btn primary sm" disabled={worn || !!g.run} onClick={() => act.equip(w.id)}>{worn ? 'Đang cầm' : 'Trang bị'}</button>}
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
