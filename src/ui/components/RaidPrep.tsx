import { useState } from 'react';
import { RAID, maxHpOf } from '@/core/balance';
import { RAIDS, type RaidKind } from '@/data/raids';
import { POI_KIND, type Poi } from '@/data/worldMap';
import { WEAPONS, getWeapon } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { raidItemsOf } from '@/systems/raid';
import { dangerOf, skullsOf } from '@/systems/worldmap';
import { RESOURCES } from '@/data/resources';
import { Modal } from './Modal';

/** Màn chuẩn bị trước khi vào công trình: vũ khí, giáp, tối đa 3 vật phẩm, mức nguy hiểm + gợi ý điểm yếu. */
export function RaidPrep({ poi, onStart, onCancel }: { poi: Poi; onStart: (items: string[]) => void; onCancel: () => void }) {
  const act = useActions();
  const g = useGame((s) => s);
  const id = poi.kind as RaidKind, kind = POI_KIND[id], def = RAIDS[id];
  const owned = (slots: string[]) => WEAPONS.filter((w) => slots.includes(w.slot) && (g.weapons[w.id] ?? 0) > 0);
  const items = raidItemsOf(g);
  const [sel, setSel] = useState<string[]>(() => items.slice(0, RAID.maxItems));
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < RAID.maxItems ? [...s, id] : s));
  const skulls = skullsOf(dangerOf(poi, g.day));
  const ready = g.energy >= RAID.energy && g.day >= kind.minDay;
  return (
    <Modal title={`${kind.icon} ${poi.name}: chuẩn bị`} onClose={onCancel}>
      <p>Mức nguy hiểm (Ngày {g.day}): <span className="danger-skulls">{'☠'.repeat(skulls)}</span> · Đã chinh phục: <b>{g.raidClears[id] ?? 0}</b> lần</p>
      <div className="raid-prep-stages">
        {def.rooms.map((r, i) => <div key={i}><b>Ải {i + 1}/{def.rooms.length}</b> · {r.name} <span className="muted">· {r.zombies} quái · 🎁 {r.gift.res.map((e) => RESOURCES[e.resource].icon).join('')}🪙</span></div>)}
        <div><b>👑 Ải cuối</b> · {def.boss.icon} {def.boss.name} <span className="muted">· Rương kho báu 💎</span></div>
      </div>
      <div className="small muted" style={{ marginBottom: 6 }}>{def.weakness.map((t, i) => <div key={i}>💡 {t}</div>)}</div>

      <b>Vũ khí</b>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '4px 0 8px' }}>
        {owned(['melee', 'ranged']).map((w) => (
          <button key={w.id} className={`btn sm ${g.equipped === w.id ? 'primary' : ''}`} onClick={() => act.equip(w.id)}>{w.icon} {w.name} · ATK {w.atk}</button>
        ))}
      </div>
      <b>Giáp</b>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '4px 0 8px' }}>
        <button className={`btn sm ${!g.gear.slots.armor ? 'primary' : ''}`} onClick={() => act.unequip('armor')}>Không mặc</button>
        {owned(['armor']).map((w) => (
          <button key={w.id} className={`btn sm ${g.gear.slots.armor === w.id ? 'primary' : ''}`} onClick={() => act.equip(w.id)}>{w.icon} {w.name} · 🛡️{Math.round(w.def * 100)}%</button>
        ))}
      </div>
      <b>Vật phẩm ({sel.length}/{RAID.maxItems})</b>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, margin: '4px 0 10px' }}>
        {items.length === 0 && <span className="muted small">Chưa có băng gạc / lựu đạn (chế tạo ở Căn cứ).</span>}
        {items.map((id) => (
          <button key={id} className={`btn sm ${sel.includes(id) ? 'primary' : ''}`} onClick={() => toggle(id)}>{getWeapon(id).icon} {getWeapon(id).name} ×{g.weapons[id]}</button>
        ))}
      </div>
      <p className="small">❤️ {g.hp}/{maxHpOf(g.day)} · Tốn <b>⚡{RAID.energy}</b>. Thua sẽ mất {Math.round(RAID.deathLossPct * 100)}% đồ đang cầm (đồ đã cất ở điểm thoát được giữ).</p>
      <button className="btn primary block" disabled={!ready} onClick={() => { if (act.raidStart(id)) onStart(sel); }}>
        {ready ? `⚔️ Vào công trình  ⚡−${RAID.energy}` : 'Hết năng lượng'}
      </button>
    </Modal>
  );
}
