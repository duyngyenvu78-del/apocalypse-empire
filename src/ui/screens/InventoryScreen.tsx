import { GearIcon } from '../components/Icon';
import { useEffect, useRef, useState } from 'react';
import { GEAR, WEAR_SLOTS, maxHpOf } from '@/core/balance';
import type { GearSlot, WeaponTier, WeaponType, WearSlot } from '@/core/types';
import { RESOURCE_IDS, RESOURCES } from '@/data/resources';
import { SLOT_ORDER, TIER_INFO, WEAPONS, getWeapon, gearStatParts, isWeaponSlot } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { activeSets, combatOf, gearDur, gearLevel, upgradeCap, upgradeCost } from '@/systems/gear';
import { hasResources } from '@/core/stateUtils';
import { CostList } from '../components/CostList';
import { TierBadge, WeaponStats } from '../components/WeaponStats';

const BONUS: Record<string, string> = { atkPct: 'ATK', crit: 'Chí mạng', dodge: 'Né', def: 'Giáp', regen: 'Hồi/kill', fire: 'Cháy', bleed: 'Chảy máu', stun: 'Choáng' };

type SlotKey = 'main' | WearSlot;
const SLOT_LAYOUT: { key: SlotKey; label: string; icon: string }[] = [
  { key: 'main', label: 'Vũ khí chính', icon: '⚔️' }, { key: 'helmet', label: 'Mũ bảo hộ', icon: '⛑️' },
  { key: 'sidearm', label: 'Vũ khí phụ', icon: '🔪' }, { key: 'armor', label: 'Áo giáp', icon: '🦺' },
  { key: 'boots', label: 'Giày chiến thuật', icon: '🥾' }, { key: 'accessory', label: 'Phụ kiện sinh tồn', icon: '💍' },
];
const matches = (key: SlotKey | null, slot: GearSlot) => (key === null ? true : key === 'main' ? isWeaponSlot(slot) : key === slot);


const TIER_RANK: WeaponTier[] = ['basic', 'intermediate', 'advanced', 'rare', 'mythic'];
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

interface Look { rim: string; weapon: WeaponType | null; weaponC: string; hood: string | null; armor: string | null; boots: string | null; acc: string | null; side: string | null }

/** Nhân vật toàn thân: áo choàng trùm đầu, mặt nạ phòng độc mắt hổ phách, giáp theo phẩm chất. */
function Figure({ L }: { L: Look }) {
  const rim = L.rim, armor = L.armor ?? '#3a4332', trim = L.hood ?? '#3b2a20', boot = L.boots ?? '#15110d';
  return (
    <svg className="hero-svg inv-fig" viewBox="0 0 200 380" aria-hidden="true">
      <defs>
        <linearGradient id="ivCloak" x1="0" x2="1"><stop offset="0" stopColor="#252a22" /><stop offset="1" stopColor="#0d100c" /></linearGradient>
        <linearGradient id="ivArm" x1="0" x2="1"><stop offset="0" stopColor={armor} /><stop offset="1" stopColor="#10130e" /></linearGradient>
        <radialGradient id="ivEye"><stop offset="0" stopColor="#fff2b0" /><stop offset="1" stopColor="#ffa31a" /></radialGradient>
      </defs>
      <ellipse cx="100" cy="368" rx="64" ry="8" fill="#000" opacity=".55" />
      <g className="hero-breath">
        {/* chân + giày */}
        <path d="M72 238 L70 352 L94 352 L99 252 Z" fill="#14171a" />
        <path d="M101 252 L106 352 L130 352 L128 238 Z" fill="#0e1013" />
        <path d="M66 340 L96 340 L98 360 L62 360 Z" fill={boot} stroke={L.boots ? rim : 'none'} strokeWidth="1" />
        <path d="M104 340 L134 340 L138 360 L102 360 Z" fill={boot} stroke={L.boots ? rim : 'none'} strokeWidth="1" />
        {/* áo choàng sau */}
        <path d="M58 128 Q100 108 142 128 L158 330 Q100 350 42 330 Z" fill="url(#ivCloak)" />
        <path d="M142 128 L158 330" stroke={rim} strokeWidth="2" opacity=".75" fill="none" />
        {/* giáp thân */}
        <path d="M68 132 Q100 118 132 132 L138 238 Q100 250 62 238 Z" fill="url(#ivArm)" stroke={L.armor ? rim : 'none'} strokeWidth="1.2" strokeOpacity=".7" />
        <path d="M100 124 L100 246" stroke="#050605" strokeWidth="2" />
        <path d="M72 160 L128 160 M70 190 L130 190" stroke="#050605" strokeWidth="1.5" opacity=".55" />
        <rect x="58" y="232" width="84" height="9" rx="3" fill="#0a0b08" />
        <circle cx="100" cy="236" r="4" fill={L.acc ?? '#2a2a24'} />
        {L.acc && <circle cx="100" cy="236" r="9" fill={dim(L.acc, 0.3)} className="inv-pulse" />}
        {/* vũ khí phụ ở hông */}
        {L.side && <rect x="116" y="238" width="8" height="26" rx="2" fill={L.side} stroke="#050605" strokeWidth=".8" />}
        {/* vai áo choàng */}
        <path d="M52 128 Q70 112 100 114 Q130 112 148 128 L140 150 Q100 134 60 150 Z" fill="#171b15" />
        <path d="M52 128 Q70 112 100 114 Q130 112 148 128" stroke={rim} strokeWidth="2" fill="none" opacity=".85" />
        {/* tay sau + vũ khí chính */}
        <path d="M66 140 L50 200 L68 208 L82 156 Z" fill="#161b14" />
        <g className="inv-wpn">
          {L.weapon === 'gun' && <g transform="rotate(-12 100 205)"><rect x="46" y="198" width="118" height="9" rx="3" fill="#0a0b0d" stroke={L.weaponC} strokeWidth="1" /><rect x="128" y="190" width="30" height="8" rx="2" fill="#15171b" /><rect x="84" y="206" width="8" height="16" rx="2" fill="#0a0b0d" /></g>}
          {L.weapon === 'sword' && <g transform="rotate(18 148 200)"><rect x="143" y="206" width="10" height="20" rx="3" fill="#2b1b10" /><rect x="132" y="200" width="32" height="6" rx="2" fill={L.weaponC} /><path d="M148 200 L145 100 L148 90 L151 100 Z" fill="#cfd6dc" stroke={L.weaponC} strokeWidth="1" /></g>}
          {L.weapon === 'knife' && <g transform="rotate(25 148 200)"><rect x="144" y="204" width="8" height="16" rx="2" fill="#2b1b10" /><path d="M148 204 L144 160 L148 150 L152 160 Z" fill="#cfd6dc" stroke={L.weaponC} strokeWidth="1" /></g>}
          {L.weapon === 'club' && <g transform="rotate(14 148 200)"><rect x="143" y="110" width="12" height="108" rx="5" fill="#4a3320" stroke={L.weaponC} strokeWidth="1.2" /><circle cx="149" cy="112" r="13" fill="#3a2819" stroke={L.weaponC} strokeWidth="1.2" /></g>}
        </g>
        <path d="M134 138 L156 196 L140 208 L122 164 Z" fill="#1f261c" />
        <circle cx="148" cy="204" r="8" fill="#6f5a48" />
      </g>
      {/* đầu: mũ trùm + mặt nạ phòng độc */}
      <g className="hero-look">
        <path d="M66 112 Q64 44 100 42 Q136 44 134 112 Q100 128 66 112 Z" fill="#161b15" stroke={trim} strokeWidth="2" />
        <path d="M74 98 Q72 60 100 56 Q128 60 126 98 Q100 112 74 98 Z" fill="#070807" />
        <path d="M78 86 Q100 74 122 86 L120 102 Q100 112 80 102 Z" fill="#1f2520" stroke="#0a0c0a" />
        <circle cx="90" cy="92" r="6.5" fill="#0a0c0a" stroke={trim} strokeWidth="1" />
        <circle cx="110" cy="92" r="6.5" fill="#0a0c0a" stroke={trim} strokeWidth="1" />
        <circle cx="90" cy="92" r="3.6" fill="url(#ivEye)" className="inv-eye" />
        <circle cx="110" cy="92" r="3.6" fill="url(#ivEye)" className="inv-eye" />
        <path d="M94 104 L106 104 L103 118 L97 118 Z" fill="#0e110e" stroke="#222922" />
        <path d="M134 108 Q136 56 100 42" stroke={rim} strokeWidth="2.6" fill="none" opacity=".9" />
      </g>
    </svg>
  );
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
  const stat = (icon: string, label: string, v: string) => <div className="inv-stat" key={label}><span>{icon} {label}</span><b>{v}</b></div>;
  const cell = (k: (typeof SLOT_LAYOUT)[number]) => {
    const id = idOf(k.key), w = id && weapons[id] ? getWeapon(id) : null, on = sel === k.key;
    return (
      <button key={k.key} className={`card inv-slot${on ? ' on' : ''}`} onClick={() => setSel(on ? null : k.key)} title={k.label}
        style={{ ['--tc' as string]: w ? TIER_INFO[w.tier].color : 'var(--line)' }}>
        <div style={{ fontSize: 26, lineHeight: 1 }}>{w ? <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={34} /> : k.icon}</div>
        <div className="small inv-slot-name">{w ? w.name : k.label}</div>
      </button>
    );
  };
  const slotW = (k: SlotKey) => { const id = idOf(k); return id && weapons[id] ? getWeapon(id) : null; };
  const tc = (k: SlotKey) => { const w = slotW(k); return w ? TIER_INFO[w.tier].color : null; };
  const wornW = SLOT_LAYOUT.map((x) => slotW(x.key)).filter((w): w is NonNullable<typeof w> => !!w);
  const top = wornW.reduce<WeaponTier | null>((m, w) => (m === null || TIER_RANK.indexOf(w.tier) > TIER_RANK.indexOf(m) ? w.tier : m), null);
  const mainW = slotW('main');
  const look: Look = { rim: top ? TIER_INFO[top].color : '#ff7a3a', weapon: mainW ? mainW.type : null, weaponC: tc('main') ?? '#555', hood: tc('helmet'), armor: tc('armor'), boots: tc('boots'), acc: tc('accessory'), side: tc('sidearm') };
  const byKey = (ks: SlotKey[]) => ks.map((k) => SLOT_LAYOUT.find((x) => x.key === k)!);
  const left = byKey(['main', 'sidearm', 'boots']), right = byKey(['helmet', 'armor', 'accessory']);

  const openW = open && weapons[open] ? getWeapon(open) : null;
  const closeBtn = () => setOpen(null);
  const modal = openW && (() => {
    const w = openW, worn = isWorn(w.id), count = weapons[w.id], slot = w.slot;
    const L = gearLevel(g, w.id), cap = upgradeCap(g), up = upgradeCost(g, w.id), canUp = w.durability > 0 && L < cap;
    return (
      <div className="overlay" onClick={closeBtn}>
        <div className="modal inv-modal" onClick={(e) => e.stopPropagation()} style={{ ['--tc' as string]: TIER_INFO[w.tier].color }}>
          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
            <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={48} />
            <div className="grow"><b>{w.name}</b> <TierBadge tier={w.tier} />{count > 1 && <span className="muted"> ×{count}</span>}<WeaponStats w={w} /></div>
            <button className="btn sm ghost" aria-label="Đóng" onClick={closeBtn}>✕</button>
          </div>
          <div className="inv-detail">{gearStatParts(w).map((x) => <span className="badge" key={x}>{x}</span>)}</div>
          {w.durability > 0 && <div className="small">Cấp +{L}/{cap} · 🛠️ Độ bền {gearDur(g, w.id)}/{w.durability}</div>}
          {canUp && <><CostList cost={up} have={resources} /><div style={{ height: 6 }} /></>}
          {w.durability > 0 && !canUp && <div className="small muted">{L >= GEAR.upgrade.max ? 'Đã nâng tối đa.' : 'Nâng Xưởng vũ khí để nâng tiếp.'}</div>}
          <div className="inv-modal-actions">
            {slot === 'consumable'
              ? <button className="btn primary" disabled={w.heal <= 0} onClick={() => { act.useItem(w.id); if (count <= 1) closeBtn(); }}>{w.heal > 0 ? 'Dùng' : 'Ném khi đánh'}</button>
              : worn && !isWeaponSlot(slot)
                ? <button className="btn" disabled={!!g.run} onClick={() => { act.unequip(slot as WearSlot); closeBtn(); }}>Tháo</button>
                : <button className="btn primary" disabled={worn || !!g.run} onClick={() => { act.equip(w.id); closeBtn(); }}>{worn ? 'Đang cầm' : 'Mặc'}</button>}
            {w.durability > 0 && <button className="btn gold" disabled={!canUp || !hasResources(resources, up)} onClick={() => act.upgradeGear(w.id)}>⬆️ Nâng cấp</button>}
            <button className="btn" disabled={worn && count === 1} onClick={() => { act.sellWeapon(w.id); if (count <= 1) closeBtn(); }}>Bán 🪙{w.sellPrice}</button>
          </div>
        </div>
      </div>
    );
  })();

  return (
    <div className="inv">
      <div className="card inv-panel">
        <div className="inv-equip">
          <div className="inv-col">{left.map(cell)}</div>
          <div className="inv-center">
            <div className="inv-stage" style={{ ['--rim' as string]: look.rim }}>
              <Dust color={look.rim} />
              <div className="inv-glow" />
              <Figure L={look} />
              <div className="inv-pedestal" />
            </div>
          </div>
          <div className="inv-col">{right.map(cell)}</div>
        </div>
        <div className="inv-stats">
          {stat('❤️', 'Máu', `${maxHpOf(g.day)}`)}
          {stat('⚔️', 'ATK', `${cb.weapon.atk}`)}
          {stat('🛡️', 'Giáp', `${pc(cb.def)}${cb.dodge > 0 ? ` · né ${pc(cb.dodge)}` : ''}`)}
          {stat('👟', 'Tốc', `${100 + Math.round(cb.move * 100)}%`)}
          {stat('💥', 'Chí mạng', pc(cb.weapon.critRate))}
        </div>
        {sets.map((st) => <div className="small" key={st.key} style={{ color: 'var(--ok)', marginTop: 6 }}>✨ Bộ {st.name} {st.count}/{st.total}: {Object.entries(st.bonus).map(([k, v]) => `${BONUS[k] ?? k} +${pc(v)}`).join(', ')}</div>)}
      </div>

      <div className="inv-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'gear'} className={`btn ${tab === 'gear' ? 'primary' : 'ghost'}`} onClick={() => setTab('gear')}>⚔️ Trang bị</button>
        <button role="tab" aria-selected={tab === 'items'} className={`btn ${tab === 'items' ? 'primary' : 'ghost'}`} onClick={() => setTab('items')}>🎒 Vật phẩm & Nguyên liệu</button>
      </div>

      {tab === 'gear' && (
        <>
          <div className="inv-filter">
            <button className={`btn sm ${sel === null ? 'primary' : 'ghost'}`} onClick={() => setSel(null)}>Tất cả</button>
            <span className="small muted">{sel ? `Lọc: ${SLOT_LAYOUT.find((x) => x.key === sel)!.label}` : 'Chạm ô trang bị để lọc.'}</span>
          </div>
          {SLOT_ORDER.filter((slot) => slot !== 'consumable' && matches(sel, slot)).map((slot) => {
            const list = WEAPONS.filter((w) => w.slot === slot && weapons[w.id]);
            if (list.length === 0) return sel ? <div className="muted small" key={slot} style={{ padding: 8 }}>Chưa có món {GEAR.slots[slot].label.toLowerCase()} nào — mua ở Cửa hàng hoặc chế tạo ở Xưởng.</div> : null;
            return (
              <div key={slot}>
                <h2 className="section">{GEAR.slots[slot].icon} {GEAR.slots[slot].label} ({list.length})</h2>
                <div className="inv-grid">
                  {list.map((w) => {
                    const worn = isWorn(w.id), count = weapons[w.id];
                    return (
                      <div className="card inv-item" key={w.id} role="button" tabIndex={0} onClick={() => setOpen(w.id)} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(w.id); }} style={{ ['--tc' as string]: TIER_INFO[w.tier].color }}>
                        <div className="icon-lg"><GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={36} /></div>
                        <div className="grow inv-info">
                          <b className="inv-name">{w.name}</b> <TierBadge tier={w.tier} />{count > 1 && <span className="muted"> ×{count}</span>}
                          <div className="small muted">{gearStatParts(w)[0] ?? ''}{w.durability > 0 ? ` · +${gearLevel(g, w.id)}` : ''}</div>
                        </div>
                        {worn && isWeaponSlot(slot)
                          ? <span className="badge" style={{ color: 'var(--ok)' }}>Đang cầm</span>
                          : worn
                            ? <button className="btn ghost sm" disabled={!!g.run} onClick={(e) => { e.stopPropagation(); act.unequip(slot as WearSlot); }}>Tháo</button>
                            : <button className="btn primary sm" disabled={!!g.run} onClick={(e) => { e.stopPropagation(); act.equip(w.id); }}>Mặc</button>}
                      </div>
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
              <div className="card inv-item" key={w.id} role="button" tabIndex={0} onClick={() => setOpen(w.id)} onKeyDown={(e) => { if (e.key === 'Enter') setOpen(w.id); }} style={{ ['--tc' as string]: TIER_INFO[w.tier].color }}>
                <div className="icon-lg"><GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={36} /></div>
                <div className="grow inv-info"><b className="inv-name">{w.name}</b> <span className="muted">×{weapons[w.id]}</span><div className="small muted">{gearStatParts(w)[0] ?? ''}</div></div>
                <button className="btn primary sm" disabled={w.heal <= 0} onClick={(e) => { e.stopPropagation(); act.useItem(w.id); }}>{w.heal > 0 ? 'Dùng' : 'Ném'}</button>
              </div>
            ))}
          </div>
          <h2 className="section">📦 Nguyên liệu</h2>
          <div className="inv-grid">
            {RESOURCE_IDS.map((id) => {
              const r = RESOURCES[id], n = resources[id];
              return (
                <div className="card inv-item" key={id}>
                  <div className="icon-lg">{r.icon}</div>
                  <div className="grow inv-info"><b>{r.name}</b> <span className="muted">×{n}</span></div>
                  <button className="btn gold sm" disabled={n < 1} onClick={() => act.sellResource(id, n)}>Bán hết</button>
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
