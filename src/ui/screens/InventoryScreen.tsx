import { GearIcon } from '../components/Icon';
import { useEffect, useRef, useState } from 'react';
import { GEAR, WEAR_SLOTS, maxHpOf } from '@/core/balance';
import type { GearSlot, WearSlot } from '@/core/types';
import { RESOURCE_IDS, RESOURCES } from '@/data/resources';
import { SLOT_ORDER, TIER_INFO, WEAPONS, getWeapon, gearStatParts, isWeaponSlot } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { activeSets, combatOf, gearDur, gearLevel, upgradeCap, upgradeCost } from '@/systems/gear';
import { hasResources } from '@/core/stateUtils';
import { CostList } from '../components/CostList';
import { TierBadge, WeaponStats } from '../components/WeaponStats';
import { CharacterCanvas } from '../components/CharacterCanvas';
import { appearanceOf } from '@/systems/appearance';
import { BottomSheet } from '../components/BottomSheet';
import type { WeaponDef } from '@/core/types';

const CMP: { k: 'atk' | 'def' | 'dodge' | 'critRate' | 'move' | 'regen'; label: string; pct: boolean }[] = [
  { k: 'atk', label: 'ATK', pct: false }, { k: 'def', label: 'Giáp', pct: true }, { k: 'dodge', label: 'Né', pct: true },
  { k: 'critRate', label: 'Chí mạng', pct: true }, { k: 'move', label: 'Tốc chạy', pct: true }, { k: 'regen', label: 'Hồi/kill', pct: true },
];

/** So sánh với món đang mặc cùng ô: chỉ hiện chỉ số có ở một trong hai món. */
function Compare({ w, cur }: { w: WeaponDef; cur: WeaponDef | null }) {
  const fmtV = (v: number, pct: boolean) => (pct ? `${Math.round(v * 100)}%` : `${v}`);
  const rows = CMP.filter((c) => w[c.k] || (cur && cur[c.k]));
  if (!rows.length) return null;
  return (
    <div className="cmp">
      <div className="cmp-h"><span /><b>{cur ? 'Đang mặc' : 'Trống'}</b><b>Món này</b><b /></div>
      {rows.map((c) => {
        const a = cur ? cur[c.k] : 0, b = w[c.k], d = b - a;
        return (
          <div className="cmp-r" key={c.k}>
            <span>{c.label}</span><span>{fmtV(a, c.pct)}</span><span>{fmtV(b, c.pct)}</span>
            <em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d === 0 ? '=' : `${d > 0 ? '▲' : '▼'} ${fmtV(Math.abs(Math.round(d * 1000) / 1000), c.pct)}`}</em>
          </div>
        );
      })}
    </div>
  );
}

const BONUS: Record<string, string> = { atkPct: 'ATK', crit: 'Chí mạng', dodge: 'Né', def: 'Giáp', regen: 'Hồi/kill', fire: 'Cháy', bleed: 'Chảy máu', stun: 'Choáng' };

type SlotKey = 'main' | WearSlot;
const SLOT_LAYOUT: { key: SlotKey; label: string; icon: string }[] = [
  { key: 'main', label: 'Vũ khí chính', icon: '⚔️' }, { key: 'helmet', label: 'Mũ bảo hộ', icon: '⛑️' },
  { key: 'sidearm', label: 'Vũ khí phụ', icon: '🔪' }, { key: 'armor', label: 'Áo giáp', icon: '🦺' },
  { key: 'boots', label: 'Giày chiến thuật', icon: '🥾' }, { key: 'accessory', label: 'Phụ kiện sinh tồn', icon: '💍' },
];
const matches = (key: SlotKey | null, slot: GearSlot) => (key === null ? true : key === 'main' ? isWeaponSlot(slot) : key === slot);


const dim = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, '0')}`;

/** Bụi/khói mờ bay nhẹ phía sau nhân vật. DPR <= 2, dừng khi ẩn tab. */
function Dust({ color }: { color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const col = useRef(color);
  col.current = color;
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0, H = 0, raf = 0;
    const ps = Array.from({ length: 28 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 1 + (i % 4), v: 0.015 + Math.random() * 0.03, ph: Math.random() * 6.28 }));
    const fit = () => { W = cv.clientWidth; H = cv.clientHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(cv);
    let last = performance.now();
    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        if (!reduce) { p.y -= p.v * dt; p.ph += dt; if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); } }
        const x = (p.x + Math.sin(p.ph) * 0.02) * W, y = p.y * H;
        const g = ctx.createRadialGradient(x, y, 0, x, y, p.r * 5);
        g.addColorStop(0, dim(col.current, 0.35)); g.addColorStop(1, dim(col.current, 0));
        ctx.fillStyle = g; ctx.fillRect(x - p.r * 5, y - p.r * 5, p.r * 10, p.r * 10);
      }
      if (!reduce && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const onVis = () => { if (!document.hidden && !raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    document.addEventListener('visibilitychange', onVis);
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="inv-dust" aria-hidden="true" />;
}

export function InventoryScreen() {
  const g = useGame((s) => s);
  const { weapons, equipped, resources } = g;
  const act = useActions();
  const [sel, setSel] = useState<SlotKey | null>(null);
  const [tab, setTab] = useState<'gear' | 'items'>('gear');
  const [open, setOpen] = useState<string | null>(null);
  const cb = combatOf(g), sets = activeSets(g);
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  const isWorn = (id: string) => id === equipped || WEAR_SLOTS.some((k) => g.gear.slots[k] === id);
  const idOf = (k: SlotKey) => (k === 'main' ? equipped : g.gear.slots[k]);
  const stat = (icon: string, label: string, v: string, sub?: string) => (
    <div className="inv-stat" key={label} role="group" aria-label={`${label}: ${v}${sub ? ` ${sub}` : ''}`}>
      <i className="inv-stat-ic" aria-hidden="true">{icon}</i>
      <b className="inv-stat-v">{v}</b>
      {sub && <em className="inv-stat-sub">{sub}</em>}
      <span className="inv-stat-l">{label}</span>
    </div>
  );
  const cell = (k: (typeof SLOT_LAYOUT)[number]) => {
    const id = idOf(k.key), w = id && weapons[id] ? getWeapon(id) : null, on = sel === k.key;
    return (
      <button key={k.key} className={`card inv-slot${on ? ' on' : ''}`} onClick={() => setSel(on ? null : k.key)} title={k.label}
        style={{ ['--tc' as string]: w ? TIER_INFO[w.tier].color : 'var(--line)' }}>
        <div style={{ fontSize: 26, lineHeight: 1 }}>{w ? <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={34} /> : k.icon}</div>
        <div className="small inv-slot-name">{w ? w.name : k.label}</div>
        {w && <span className="inv-slot-x" role="button" tabIndex={0} aria-label={`Tháo ${w.name}`} onClick={(e) => { e.stopPropagation(); if (!g.run) act.unequip(k.key); }} onKeyDown={(e) => { if (e.key === 'Enter' && !g.run) { e.stopPropagation(); act.unequip(k.key); } }}>Tháo</span>}
      </button>
    );
  };
  const A = appearanceOf(g);
  const byKey = (ks: SlotKey[]) => ks.map((k) => SLOT_LAYOUT.find((x) => x.key === k)!);
  const left = byKey(['main', 'sidearm', 'boots']), right = byKey(['helmet', 'armor', 'accessory']);

  const openW = open && weapons[open] ? getWeapon(open) : null;
  const closeBtn = () => setOpen(null);
  const modal = openW && (() => {
    const w = openW, worn = isWorn(w.id), count = weapons[w.id], slot = w.slot;
    const L = gearLevel(g, w.id), cap = upgradeCap(g), up = upgradeCost(g, w.id), canUp = w.durability > 0 && L < cap;
    const curId = slot === 'consumable' ? '' : isWeaponSlot(slot) ? equipped : g.gear.slots[slot as WearSlot];
    const cur = curId && curId !== w.id && weapons[curId] ? getWeapon(curId) : null;
    return (
      <BottomSheet key={w.id} defaultOpen onClose={closeBtn} title={w.name}
        compact={<span className="inv-sheet-c" style={{ ['--tc' as string]: TIER_INFO[w.tier].color }}><GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={28} /> <b>{w.name}</b> <TierBadge tier={w.tier} /></span>}>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={48} />
          <div className="grow"><TierBadge tier={w.tier} />{count > 1 && <span className="muted"> ×{count}</span>}<WeaponStats w={w} /></div>
        </div>
        <div className="inv-detail">{gearStatParts(w).map((x) => <span className="badge" key={x}>{x}</span>)}</div>
        {!worn && slot !== 'consumable' && <Compare w={w} cur={cur} />}
        {w.durability > 0 && <div className="small">Cấp +{L}/{cap} · 🛠️ Độ bền {gearDur(g, w.id)}/{w.durability}</div>}
        {canUp && <><CostList cost={up} have={resources} /><div style={{ height: 6 }} /></>}
        {w.durability > 0 && !canUp && <div className="small muted">{L >= GEAR.upgrade.max ? 'Đã nâng tối đa.' : 'Nâng Xưởng vũ khí để nâng tiếp.'}</div>}
        <div className="inv-modal-actions">
          {slot === 'consumable'
            ? <button className="btn primary" disabled={w.heal <= 0} onClick={() => { act.useItem(w.id); if (count <= 1) closeBtn(); }}>{w.heal > 0 ? 'Dùng' : 'Ném khi đánh'}</button>
            : worn
              ? <button className="btn" disabled={!!g.run} onClick={() => { act.unequip(isWeaponSlot(slot) ? 'main' : (slot as WearSlot)); closeBtn(); }}>Tháo</button>
              : <button className="btn primary" disabled={!!g.run} onClick={() => { act.equip(w.id); closeBtn(); }}>Mặc</button>}
          {w.durability > 0 && <button className="btn gold" disabled={!canUp || !hasResources(resources, up)} onClick={() => act.upgradeGear(w.id)}>⬆️ Nâng cấp</button>}
          <button className="btn" disabled={worn && count === 1} onClick={() => { act.sellWeapon(w.id); if (count <= 1) closeBtn(); }}>Bán 🪙{w.sellPrice}</button>
        </div>
      </BottomSheet>
    );
  })();

  return (
    <div className="inv">
      <div className="card inv-panel">
        <div className="inv-equip">
          <div className="inv-col">{left.map(cell)}</div>
          <div className="inv-center">
            <div className="inv-stage" style={{ ['--rim' as string]: A.rim }}>
              <Dust color={A.rim} />
              <div className="inv-glow" />
              <CharacterCanvas A={A} className="inv-fig" />
              <div className="inv-pedestal" />
            </div>
          </div>
          <div className="inv-col">{right.map(cell)}</div>
        </div>
        <div className="inv-stats">
          {stat('❤️', 'Máu', `${maxHpOf(g.day)}`)}
          {stat('⚔️', 'ATK', `${cb.weapon.atk}`)}
          {stat('🛡️', 'Giáp', pc(cb.def), cb.dodge > 0 ? `né ${pc(cb.dodge)}` : undefined)}
          {stat('👟', 'Tốc', `${100 + Math.round(cb.move * 100)}%`)}
          {stat('💥', 'Chí mạng', pc(cb.weapon.critRate))}
        </div>
        {sets.map((st) => <div className="small" key={st.key} style={{ color: 'var(--ok)', marginTop: 6 }}>✨ Bộ {st.name} {st.count}/{st.total}: {Object.entries(st.bonus).map(([k, v]) => `${BONUS[k] ?? k} +${pc(v)}`).join(', ')}</div>)}
      </div>

      <div className="inv-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'gear'} className={`btn ${tab === 'gear' ? 'primary' : 'ghost'}`} onClick={() => setTab('gear')}>⚔️ Trang bị</button>
        <button role="tab" aria-selected={tab === 'items'} className={`btn ${tab === 'items' ? 'primary' : 'ghost'}`} onClick={() => setTab('items')}>🎒 Vật phẩm</button>
      </div>

      {tab === 'gear' && (
        <>
          <div className="inv-filter">
            <button className={`btn sm ${sel === null ? 'primary' : 'ghost'}`} onClick={() => setSel(null)}>Tất cả</button>
            <span className="small muted">{sel ? SLOT_LAYOUT.find((x) => x.key === sel)!.label : 'Chạm ô để lọc'}</span>
          </div>
          {SLOT_ORDER.filter((slot) => slot !== 'consumable' && matches(sel, slot)).map((slot) => {
            const list = WEAPONS.filter((w) => w.slot === slot && weapons[w.id]);
            if (list.length === 0) return sel ? <div className="muted small" key={slot} style={{ padding: 8 }}>Chưa có {GEAR.slots[slot].label.toLowerCase()}.</div> : null;
            return (
              <div key={slot}>
                <h2 className="section">{GEAR.slots[slot].icon} {GEAR.slots[slot].label} ({list.length})</h2>
                <div className="inv-grid">
                  {list.map((w) => {
                    const worn = isWorn(w.id), count = weapons[w.id];
                    return (
                      <button className={`inv-tile${worn ? ' worn' : ''}`} key={w.id} onClick={() => setOpen(w.id)} style={{ ['--tc' as string]: TIER_INFO[w.tier].color }}>
                        <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={40} />
                        <b className="it-name">{w.name}</b>
                        {count > 1 && <span className="it-n">×{count}</span>}
                        {worn && <span className="it-on">Mặc</span>}
                        {w.durability > 0 && gearLevel(g, w.id) > 0 && <span className="it-lv">+{gearLevel(g, w.id)}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      )}

      {tab === 'items' && (
        <>
          {WEAPONS.some((w) => w.slot === 'consumable' && weapons[w.id]) && <h2 className="section">🧪 Vật phẩm dùng</h2>}
          <div className="inv-grid">
            {WEAPONS.filter((w) => w.slot === 'consumable' && weapons[w.id]).map((w) => (
              <button className="inv-tile" key={w.id} onClick={() => setOpen(w.id)} style={{ ['--tc' as string]: TIER_INFO[w.tier].color }}>
                <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={40} />
                <b className="it-name">{w.name}</b>
                <span className="it-n">×{weapons[w.id]}</span>
              </button>
            ))}
          </div>
          <h2 className="section">📦 Nguyên liệu</h2>
          <div className="inv-grid">
            {RESOURCE_IDS.map((id) => {
              const r = RESOURCES[id], n = resources[id];
              return (
                <div className="inv-tile res" key={id}>
                  <span className="it-ico">{r.icon}</span>
                  <b className="it-name">{r.name}</b>
                  <span className="it-n">×{n}</span>
                  <button className="it-sell" disabled={n < 1} aria-label={`Bán hết ${r.name}`} onClick={() => act.sellResource(id, n)}>Bán hết</button>
                </div>
              );
            })}
          </div>
        </>
      )}
      {modal}
    </div>
  );
}
