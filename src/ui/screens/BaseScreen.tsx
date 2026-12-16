import { useEffect, useState } from 'react';
import { BALANCE, BUILDING, BUILDINGS, GEAR, STRUCT, STRUCT_SKINS, fenceArmorOf, fenceMaxOf, houseCapOf, houseEnergyOf, houseHealOf, structCost, bLv, buildingCost, foodNeedOf, maxHpOf, nightPlan, sideNeed, slotSide } from '@/core/balance';
import type { GearSlot } from '@/core/types';
import { adsUsedToday, fenceMax, fenceTotal, isNightAt, repairCost } from '@/systems/clock';
import { MACHINES, MACHINE_LIST, machineUpgradeCost, machineUpgradeGold } from '@/data/machines';
import { STATUS_LABEL, isSlotOpen, machineViews, nextSlotCost, sidePower } from '@/systems/machines';
import { AD_DEFS } from '@/data/shop';
import { adsLeft, isCritical } from '@/systems/ads';
import { CROP_LIST, CROPS } from '@/data/crops';
import { RECIPES } from '@/data/recipes';
import { RESOURCES } from '@/data/resources';
import { SLOT_ORDER, WEAPONS, gearStatParts, getWeapon } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { nextPlotCost, plotStatus } from '@/systems/farming';
import { hasResources } from '@/core/stateUtils';
import { BaseCanvas } from '../components/BaseCanvas';
import { CostList } from '../components/CostList';
import { Modal } from '../components/Modal';
import { fmt } from '../format';
import { upgradeSec } from '@/core/balance';
import { ObjectiveTracker } from '../components/ObjectiveTracker';
import { guideOf } from '@/systems/onboarding';
import { isUnlocked, skinGemPrice } from '@/systems/buildings';
import { gearDur, gearLevel, repairCost as gearRepairCost, upgradeCap, upgradeCost } from '@/systems/gear';
import { recipeCost, requiredArmory } from '@/systems/crafting';
import { ProgressBar } from '../components/ProgressBar';
import { TierBadge } from '../components/WeaponStats';
import { idleSurvivors, survivorCap, towerCount } from '@/systems/survivors';

function Farm() {
  const plots = useGame((g) => g.plots);
  const gold = useGame((g) => g.gold);
  const state = useGame((g) => g);
  const act = useActions();
  const [picking, setPicking] = useState<number | null>(null);
  const unlockCost = nextPlotCost(state);
  const guide = useGame((g) => guideOf(g).target === 'plot');
  const guideIdx = guide ? plots.findIndex((p) => !p.cropId) : -1;

  return (
    <>
      <div className="plots">
        {plots.map((p, i) => {
          const st = plotStatus(p);
          if (st.status === 'empty')
            return (
              <button key={i} className={`plot ${i === guideIdx ? 'guide-pulse' : ''}`} onClick={() => setPicking(i)}>
                <span className="big">➕</span>
                <span className="small muted">Gieo hạt</span>
              </button>
            );
          const crop = CROPS[p.cropId!];
          if (st.status === 'ready')
            return (
              <button key={i} className="plot ready" onClick={() => act.harvest(i)}>
                <span className="big">{crop.icon}</span>
                <b className="small">Thu hoạch</b>
              </button>
            );
          return (
            <div key={i} className="plot">
              <span className="big" style={{ opacity: 0.6 }}>🌱</span>
              <span className="small">{crop.name}</span>
              <span className="small muted">còn {mmss(st.secLeft * 1000)}</span>
            </div>
          );
        })}
        {unlockCost !== null && (
          <button className="plot locked" disabled={gold < unlockCost} onClick={act.buyPlot}>
            <span className="big">🔒</span>
            <span className="small">Mở ô đất</span>
            <b className="small" style={{ color: 'var(--gold)' }}>🪙 {fmt(unlockCost)}</b>
          </button>
        )}
      </div>
      <p className="muted" style={{ marginTop: 8 }}>Cây chỉ lớn vào ban ngày của đồng hồ game (☀️). Thu hoạch xong ô đất trống lại.</p>

      {picking !== null && (
        <Modal title="Chọn hạt giống" onClose={() => setPicking(null)}>
          {CROP_LIST.map((c) => (
            <div className="item" key={c.id}>
              <div className="icon-lg">{c.icon}</div>
              <div className="grow">
                <b>{c.name}</b>
                <div className="muted">
                  {Math.round(c.growDays * BALANCE.cycle.growSecPerDay / 60 * 10) / 10} phút ban ngày → {Object.entries(c.yield).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`).join(' ')}
                </div>
              </div>
              <button
                className="btn gold sm"
                disabled={gold < c.seedCost}
                onClick={() => {
                  act.plant(picking, c.id);
                  setPicking(null);
                }}
              >
                🪙 {c.seedCost}
              </button>
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}

const SIDES = [{ icon: '⬆️', name: 'Trên' }, { icon: '➡️', name: 'Phải' }, { icon: '⬇️', name: 'Dưới' }, { icon: '⬅️', name: 'Trái' }];

function BuildModal({ slot, onClose }: { slot: number; onClose: () => void }) {
  const state = useGame((g) => g);
  const { gold, resources: res } = state;
  const act = useActions();
  const side = SIDES[slotSide(slot)];
  if (!isSlotOpen(state, slot)) {
    const c = nextSlotCost(state);
    return (
      <Modal title={`Mở ô cạnh ${side.name} ${side.icon}`} onClose={onClose}>
        <p className="muted">Ô máy ở cạnh này chỉ bắn quái đến từ hướng {side.name.toLowerCase()}. {c === 0 ? `Bạn còn ${BALANCE.machines.slotsInitial - state.machines.open.length} ô miễn phí.` : ''}</p>
        {c === null ? <p>Đã mở hết ô.</p> : (
          <button className="btn gold block" disabled={gold < c} onClick={() => { act.openSlot(slot); onClose(); }}>{c === 0 ? '🔓 Mở ô miễn phí' : `🔓 Mở ô 🪙 ${fmt(c)}`}</button>
        )}
      </Modal>
    );
  }
  return (
    <Modal title={`Đặt máy · cạnh ${side.name} ${side.icon} · ô ${slot + 1}`} onClose={onClose}>
      {state.machines.stock.map((m) => (
        <div className="item" key={m.id}>
          <div className="icon-lg">{MACHINES[m.kind].icon}</div>
          <div className="grow"><b>{MACHINES[m.kind].name}</b> <span className="badge" style={{ color: 'var(--gold)' }}>Cấp {m.level}</span><div className="muted">Máy trong kho · gắn miễn phí</div></div>
          <button className="btn primary sm" onClick={() => { act.placeStock(m.id, slot); onClose(); }}>Gắn</button>
        </div>
      ))}
      {MACHINE_LIST.map((d) => (
        <div className="item" key={d.id}>
          <div className="icon-lg">{d.icon}</div>
          <div className="grow">
            <b>{d.name}</b>
            <div className="muted">{d.desc}</div>
            <CostList cost={d.buildCost} have={res} />
          </div>
          <button className="btn gold sm" disabled={gold < d.buildGold || !hasResources(res, d.buildCost)} onClick={() => { act.buildMachine(d.id, slot); onClose(); }}>🪙 {d.buildGold}</button>
        </div>
      ))}
    </Modal>
  );
}

const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}g ${Math.floor((s % 3600) / 60)}p` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** Bảng Máy móc: liệt kê máy, cấp, trạng thái; xây/nâng cấp/tiếp tế/rút ngắn bằng quảng cáo. */
function Machines({ onBuild }: { onBuild: (slot: number) => void }) {
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const views = machineViews(g);
  const free = g.machines.open.find((i) => !g.machines.list.some((m) => m.slot === i));
  const slotCost = nextSlotCost(g);
  const plan = g.cycle.night?.dirTotal ?? nightPlan(g.day), power = sidePower(g);
  const wave = plan.reduce((a, b) => a + b, 0);
  const guideTarget = useGame((s) => guideOf(s).target);
  const openEmpty = g.machines.open.filter((i) => !g.machines.list.some((m) => m.slot === i)).length;
  const speedLeft = (AD_DEFS.speedUp.dailyLimit ?? 0) - (adsUsedToday(g).speedUp ?? 0);

  return (
    <>
      <div className="card">
        <b>Đêm nay: ~{wave} quái</b>
        {wave <= 0 ? <div className="muted">Đêm nay yên tĩnh.</div> : (
          <div style={{ marginTop: 6 }}>
            {SIDES.map((sd, i) => {
              if (plan[i] <= 0 && power[i] <= 0) return null;
              const need = sideNeed(g.day, plan[i]), low = plan[i] > 0 && power[i] < need;
              return (
                <div key={i} className="small row between" style={{ padding: '2px 0', color: low ? 'var(--warn)' : undefined }}>
                  <span>{sd.icon} {sd.name}: 🧟 ~{plan[i]}</span>
                  <span>{low ? '⚠️ ' : plan[i] > 0 ? '✅ ' : ''}sức máy {Math.round(power[i])}{plan[i] > 0 ? `/${need}` : ''}</span>
                </div>
              );
            })}
          </div>
        )}
        <div className="muted" style={{ marginTop: 4 }}>Máy chỉ bắn quái đến từ cạnh của nó. ⚠️ = hướng đó sức máy thấp: đặt thêm máy hoặc nâng cấp. Máy cần đạn/nhiên liệu/điện!</div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className={`btn primary grow ${guideTarget === 'slot' ? 'guide-pulse' : ''}`} disabled={free === undefined} onClick={() => free !== undefined && onBuild(free)}>➕ Đặt máy ({g.machines.list.length}/{g.machines.slots})</button>
          {slotCost !== null && <span className="small muted grow" style={{ alignSelf: 'center' }}>🔓 Ô 🔒 mở thêm 🪙 {fmt(slotCost)}</span>}
        </div>
        <div className="slot-map">
          {SIDES.map((sd, side) => (
            <div key={side} className="slot-row">
              <span className="small muted">{sd.icon} {sd.name}</span>
              {[0, 1, 2].map((k) => {
                const slot = side * BALANCE.machines.sideSlots + k;
                const m = g.machines.list.find((x) => x.slot === slot);
                const open = g.machines.open.includes(slot);
                return (
                  <button
                    key={slot}
                    className={`slot-chip ${m ? 'used' : open ? 'open' : 'locked'} ${open && !m && guideTarget === 'slot' ? 'guide-pulse' : ''}`}
                    onClick={() => (open && !m ? onBuild(slot) : !open ? onBuild(slot) : undefined)}
                  >
                    {m ? MACHINES[m.kind].icon : open ? '✅ Trống' : '🔒'}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="small muted">✅ = ô đã mở, sẵn sàng đặt máy ({openEmpty} ô trống). Cả 3 ô miễn phí đã mở sẵn cho bạn.</div>
        </div>
      </div>
      <div className="card" style={{ padding: '4px 12px', marginTop: 10 }}>
        {views.length === 0 && <div className="empty">Chưa có máy nào. Đặt máy vào ô quanh rào!</div>}
        {views.map(({ m, status }) => {
          const d = MACHINES[m.kind];
          const up = machineUpgradeCost(d, m.level), gold = machineUpgradeGold(d, m.level);
          const max = m.level >= BALANCE.machines.maxLevel;
          const sup = d.supply;
          return (
            <div className="item" key={m.id} style={{ alignItems: 'flex-start' }}>
              <div className="icon-lg">{d.icon}</div>
              <div className="grow">
                <b>{d.name}</b> <span className="badge" style={{ color: 'var(--gold)' }}>Cấp {m.level}/{BALANCE.machines.maxLevel}</span>
                <div className="small" style={{ color: status === 'ok' ? 'var(--ok)' : 'var(--warn)' }}>
                  {STATUS_LABEL[status]}{m.upgrade ? ` · còn ${mmss(m.upgrade.endsAt - now)}` : ''} · cạnh {SIDES[slotSide(m.slot)].name} {SIDES[slotSide(m.slot)].icon}
                </div>
                {sup && (
                  <div className="row" style={{ marginTop: 4, gap: 6 }}>
                    <span className="small muted grow">{RESOURCES[sup.resource].icon} {m.supply}/{sup.cap} · kho {g.resources[sup.resource]}</span>
                    <button className="btn sm" disabled={m.supply >= sup.cap || g.resources[sup.resource] < 1} onClick={() => act.refillMachine(m.id)}>Nạp</button>
                  </div>
                )}
                {!max && !m.upgrade && (
                  <>
                    <CostList cost={up} have={g.resources} />
                    <button className={`btn gold sm ${guideTarget === 'upgrade' && m.level < 2 ? 'guide-pulse' : ''}`} style={{ marginTop: 4 }} disabled={g.gold < gold || !hasResources(g.resources, up)} onClick={() => act.upgradeMachine(m.id)}>
                      ⬆️ Nâng cấp 🪙 {fmt(gold)} · ⏱ {mmss(upgradeSec(m.level) * 1000)}
                    </button>
                  </>
                )}
                {m.upgrade && (
                  <button className="btn ad sm" style={{ marginTop: 4 }} disabled={speedLeft <= 0} onClick={() => void act.speedUpMachine(m.id)}>
                    📺 Xem quảng cáo rút ngắn ({Math.max(0, speedLeft)}/{AD_DEFS.speedUp.dailyLimit})
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="muted" style={{ marginTop: 8 }}>Máy dừng khi hết đạn/nhiên liệu/điện. Nhặt ⛽ và 🟡 ở Bản đồ. Bẫy gai cần Máy phát điện.</p>
    </>
  );
}

function Workshop() {
  const g = useGame((s) => s);
  const act = useActions();
  const [slot, setSlot] = useState<GearSlot>('melee');
  const [mode, setMode] = useState<'craft' | 'upgrade'>('craft');
  const armory = bLv(g, 'armory');
  const row = (r: (typeof RECIPES)[number]) => {
    const cost = recipeCost(g, r), need = requiredArmory(r), locked = armory < need;
    const w = r.output.kind === 'weapon' ? getWeapon(r.output.weaponId) : null;
    return (
      <div className="item" key={r.id}>
        <div className="icon-lg">{r.icon}</div>
        <div className="grow">
          <b>{r.name}</b> {w && <TierBadge tier={w.tier} />}
          {w && g.weapons[w.id] > 0 && <span className="muted"> · đang có {g.weapons[w.id]}</span>}
          {w && <div className="muted">{gearStatParts(w).join(' · ')}</div>}
          {locked ? <div className="small" style={{ color: 'var(--warn)' }}>🔒 Cần Xưởng vũ khí cấp {need}</div> : <CostList cost={cost} have={g.resources} />}
        </div>
        <button className="btn primary sm" disabled={locked || !hasResources(g.resources, cost)} onClick={() => act.craft(r.id)}>{r.group === 'fragment' ? 'Ghép' : 'Chế tạo'}</button>
      </div>
    );
  };
  const inSlot = (r: (typeof RECIPES)[number]) => r.output.kind === 'weapon' && getWeapon(r.output.weaponId).slot === slot;
  const owned = WEAPONS.filter((w) => g.weapons[w.id] > 0 && w.slot === slot && w.durability > 0);
  const chips = (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
      {SLOT_ORDER.map((k) => <button key={k} className={`btn sm ${slot === k ? 'primary' : ''}`} onClick={() => setSlot(k)}>{GEAR.slots[k].icon} {GEAR.slots[k].label}</button>)}
    </div>
  );
  return (
    <>
      <h2 className="section">Vật tư</h2>
      <div className="card" style={{ padding: '4px 12px' }}>{RECIPES.filter((r) => r.group === 'supply').map(row)}</div>
      <h2 className="section">Trang bị · Xưởng vũ khí cấp {armory}</h2>
      <div className="seg" style={{ marginBottom: 8 }}>
        <button className={mode === 'craft' ? 'on' : ''} onClick={() => setMode('craft')}>🔨 Chế tạo / Ghép mảnh</button>
        <button className={mode === 'upgrade' ? 'on' : ''} onClick={() => setMode('upgrade')}>⬆️ Nâng cấp / Sửa</button>
      </div>
      {chips}
      {mode === 'craft' ? (
        <div className="card" style={{ padding: '4px 12px' }}>
          {RECIPES.filter((r) => r.group !== 'supply' && inSlot(r)).map(row)}
          <div className="small muted" style={{ padding: '6px 0' }}>Bậc Hiếm trở lên cần nâng Xưởng vũ khí (ở tab 🏗️ Công trình). Mọi món đều kiếm được miễn phí từ công trình, trùm và mảnh ghép.</div>
        </div>
      ) : (
        <div className="card" style={{ padding: '4px 12px' }}>
          {owned.length === 0 && <div className="empty">Chưa có món nào ở ô này.</div>}
          {owned.map((w) => {
            const L = gearLevel(g, w.id), dur = gearDur(g, w.id), up = upgradeCost(g, w.id), fix = gearRepairCost(g, w.id);
            const atCap = L >= upgradeCap(g);
            return (
              <div className="item" key={w.id} style={{ alignItems: 'flex-start' }}>
                <div className="icon-lg">{w.icon}</div>
                <div className="grow">
                  <b>{w.name}</b> <TierBadge tier={w.tier} /> <span className="badge" style={{ color: 'var(--gold)' }}>+{L}/{upgradeCap(g)}</span>
                  <div className="small" style={{ color: dur <= 0 ? 'var(--warn)' : undefined }}>🛠️ Độ bền {dur}/{w.durability}{dur <= 0 ? ' · HỎNG' : ''}</div>
                  {!atCap && <CostList cost={up} have={g.resources} />}
                  {atCap && <div className="small muted">{L >= GEAR.upgrade.max ? 'Đã tối đa.' : 'Nâng Xưởng vũ khí để nâng tiếp.'}</div>}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <button className="btn gold sm" disabled={atCap || !hasResources(g.resources, up)} onClick={() => act.upgradeGear(w.id)}>⬆️ Nâng</button>
                  <button className="btn sm" disabled={!fix.scrap || g.resources.scrap < fix.scrap} onClick={() => act.repairGear(w.id)}>🔧 Sửa {fix.scrap ? `🔩${fix.scrap}` : ''}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Nâng cấp Tường rào / Nhà ở (chỉ số theo CẤP) + skin thẩm mỹ (không chỉ số). */
function Structures() {
  const g = useGame((s) => s);
  const act = useActions();
  const rows = [
    { k: 'fence' as const, icon: '🧱', name: 'Tường rào', lv: g.fenceLv, fx: (l: number) => `Máu tối đa ×${(fenceMaxOf(1, l) / fenceMaxOf(1, 1)).toFixed(2)} · giáp −${Math.round(fenceArmorOf(l) * 100)}% sát thương` },
    { k: 'house' as const, icon: '🏠', name: 'Nhà ở', lv: g.houseLv, fx: (l: number) => `Dân +${houseCapOf(l)} · hồi máu khi nghỉ +${Math.round(houseHealOf(l) * 100)}% · tốc độ hồi năng lượng +${Math.round(houseEnergyOf(l) * 100)}%` },
  ];
  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <b>🏰 Tường rào & Nhà ở</b>
      {rows.map((r) => {
        const max = r.lv >= STRUCT[r.k].maxLevel, c = structCost(r.k, r.lv + 1);
        const can = !max && g.gold >= c.gold && hasResources(g.resources, c.res);
        return (
          <div className="item" key={r.k} style={{ alignItems: 'flex-start' }}>
            <div className="icon-lg">{r.icon}</div>
            <div className="grow">
              <b>{r.name}</b> <span className="badge" style={{ color: 'var(--gold)' }}>Cấp {r.lv}/{STRUCT[r.k].maxLevel}</span>
              <div className="small" style={{ color: 'var(--ok)' }}>{r.fx(r.lv)}</div>
              {!max && <><div className="small">Cấp {r.lv + 1}: {r.fx(r.lv + 1)}</div><CostList cost={c.res} have={g.resources} /><div className="small muted">🪙 {fmt(c.gold)}</div></>}
            </div>
            <button className="btn gold sm" disabled={!can} onClick={() => act.upgradeStruct(r.k)}>{max ? 'Tối đa' : '⬆️ Nâng'}</button>
          </div>
        );
      })}
      <b style={{ display: 'block', marginTop: 8 }}>🎨 Skin (thuần thẩm mỹ, không có chỉ số)</b>
      {STRUCT_SKINS.map((s) => {
        const owned = g.ownedSkins.includes(s.id), on = (s.kind === 'fence' ? g.equippedFenceSkin : g.equippedHouseSkin) === s.id;
        return (
          <div className="item" key={s.id}>
            <div className="icon-lg">{s.icon}</div>
            <div className="grow"><b>{s.name}</b><div className="small muted">{s.kind === 'fence' ? 'Tường rào' : 'Nhà ở'}</div></div>
            {owned
              ? <button className="btn sm" disabled={on} onClick={() => act.equipSkin(s.id)}>{on ? 'Đang dùng' : 'Mặc'}</button>
              : <span className="row" style={{ gap: 4 }}>
                  <button className="btn gold sm" disabled={g.gold < s.gold} onClick={() => act.buySkin(s.id, 'gold')}>🪙 {fmt(s.gold)}</button>
                  <button className="btn sm" disabled={g.gems < skinGemPrice(s.id)} onClick={() => act.buySkin(s.id, 'gems')}>💎 {skinGemPrice(s.id)}</button>
                </span>}
          </div>
        );
      })}
    </div>
  );
}

function Buildings() {
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const q = g.buildings.queue;
  const speedLeft = (AD_DEFS.speedUp.dailyLimit ?? 0) - (adsUsedToday(g).speedUp ?? 0);
  return (
    <>
      <Structures />
      <div className="card">
        <b>🏗️ Hàng đợi xây dựng (1 việc một lúc)</b>
        {q ? (
          <>
            <div className="small" style={{ marginTop: 4 }}>{BUILDING[q.id].icon} {BUILDING[q.id].name} → cấp {q.to} · còn {mmss(q.endsAt - now)}</div>
            <ProgressBar value={now - q.startedAt} max={Math.max(1, q.endsAt - q.startedAt)} kind="grow" />
            <button className="btn ad sm" style={{ marginTop: 6 }} disabled={speedLeft <= 0} onClick={() => void act.speedUpBuilding()}>
              📺 Xem quảng cáo rút ngắn ({Math.max(0, speedLeft)}/{AD_DEFS.speedUp.dailyLimit})
            </button>
          </>
        ) : <div className="muted">Đang rảnh. Chọn công trình để xây hoặc nâng cấp. Công trình hiện trên căn cứ ở hai bên rào.</div>}
      </div>
      <div className="card" style={{ padding: '4px 12px', marginTop: 10 }}>
        {BUILDINGS.map((b) => {
          const lv = bLv(g, b.id), unlocked = isUnlocked(g, b.id), max = lv >= b.maxLevel, c = buildingCost(b, lv + 1);
          const can = unlocked && !max && !q && g.gold >= c.gold && hasResources(g.resources, c.res);
          return (
            <div className="item" key={b.id} style={{ alignItems: 'flex-start', opacity: unlocked ? 1 : 0.55 }}>
              <div className="icon-lg">{b.icon}</div>
              <div className="grow">
                <b>{b.name}</b> <span className="badge" style={{ color: 'var(--gold)' }}>Cấp {lv}/{b.maxLevel}</span>
                <div className="muted">{b.desc}</div>
                {lv > 0 && <div className="small" style={{ color: 'var(--ok)' }}>Hiện tại: {b.fx(lv)}</div>}
                {!max && unlocked && <div className="small">Cấp {lv + 1}: {b.fx(lv + 1)}</div>}
                {!unlocked && <div className="small" style={{ color: 'var(--warn)' }}>🔒 Mở khóa ngày sinh tồn {b.unlockDay}</div>}
                {unlocked && !max && <><CostList cost={c.res} have={g.resources} /><div className="small muted">🪙 {fmt(c.gold)} · ⏱ {mmss(c.sec * 1000)}</div></>}
              </div>
              <button className="btn gold sm" disabled={!can} onClick={() => act.build(b.id)}>{max ? 'Tối đa' : lv ? '⬆️ Nâng' : '🏗️ Xây'}</button>
            </div>
          );
        })}
      </div>
    </>
  );
}

function Survivors() {
  const g = useGame((s) => s);
  const act = useActions();
  const sv = g.survivors, cap = survivorCap(g), idle = idleSurvivors(g), towers = towerCount(g), S = BALANCE.survivors;
  const row = (role: 'workers' | 'guards', label: string, max: number) => (
    <div className="row between" style={{ marginTop: 4 }}>
      <span className="small">{label}</span>
      <span className="row" style={{ gap: 6 }}>
        <button className="btn sm" disabled={sv[role] <= 0} onClick={() => act.assignSurvivor(role, -1)}>−</button>
        <b>{sv[role]}{max >= 0 ? `/${max}` : ''}</b>
        <button className="btn sm" disabled={idle <= 0 || (max >= 0 && sv[role] >= max)} onClick={() => act.assignSurvivor(role, 1)}>＋</button>
      </span>
    </div>
  );
  return (
    <div style={{ marginTop: 10, borderTop: '1px solid var(--line)', paddingTop: 8 }}>
      <div className="row between">
        <b>👥 Dân sống sót {sv.count}/{cap}</b>
        <span className="small muted">Rảnh: {idle} · ăn {S.foodPerNight}🥫/người/đêm</span>
      </div>
      {row('workers', `🧑‍🌾 Trồng trọt/nhặt đồ (+${S.workerFood}🥫 +${S.workerScrap}🔩 mỗi đêm)`, -1)}
      {row('guards', `🛡️ Lính canh Tháp súng (+${Math.round(S.guardBonus * 100)}% sát thương)`, towers)}
      <div className="small muted" style={{ marginTop: 4 }}>Mở thêm ô máy & nâng Tháp quan sát để tăng chỗ ở.</div>
    </div>
  );
}

export function BaseScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const sub = useUiStore((s) => s.baseSub);
  const setSub = useUiStore((s) => s.setBaseSub);
  const guideSub = useGame((s) => guideOf(s).sub);
  const guideTarget = useGame((s) => guideOf(s).target);
  const [buildSlot, setBuildSlot] = useState<number | null>(null);
  const need = foodNeedOf(g.day);
  const short = g.resources.food < need;
  const weapon = getWeapon(g.equipped);

  return (
    <>
    <ObjectiveTracker />
    <div className="base-layout">
      <BaseCanvas guideSlot={guideTarget === 'slot'} onSlot={(i) => { setBuildSlot(i); }} />
      {buildSlot !== null && <BuildModal slot={buildSlot} onClose={() => setBuildSlot(null)} />}
      <div className="base-panel">
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn grow" onClick={() => useUiStore.getState().setTab('map')}>🗺️ Quay lại bản đồ</button>
        <button className="btn grow" onClick={() => useUiStore.getState().setTab('idle')}>🕰️ Treo</button>
      </div>
      <div className="card">
        <div className="row between">
          <div>
            <b>Sinh tồn · Kỷ lục Ngày {g.bestDay}</b>
            <div className="muted">
              Hết mỗi đêm cần ăn <b>{need}</b> 🥫 (có {g.resources.food}). Trang bị: {weapon.icon} {weapon.name}
            </div>
            <div className="small" style={{ marginTop: 4, color: fenceTotal(g) < fenceMax(g) * 0.4 ? 'var(--warn)' : undefined }}>
              🧱 Rào {Math.round(fenceTotal(g))}/{fenceMax(g)} · {isNightAt(g.cycle.t) ? '🌙 đang đêm' : '☀️ ban ngày (rào tự sửa chậm)'}
            </div>
            {short && <div className="small" style={{ color: 'var(--warn)' }}>⚠️ Thiếu thực phẩm – bạn sẽ bị đói!</div>}
          </div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn grow" disabled={g.resources.medicine < 1 || g.hp >= maxHpOf(g.day)} onClick={act.healAtBase}>
            💊 Dùng thuốc ({g.resources.medicine})
          </button>
          <button className="btn primary grow" disabled={fenceTotal(g) >= fenceMax(g) - 1 || g.gold < 1} onClick={() => act.repairFence()}>
            🧱 Sửa rào (🪙 {fmt(Math.min(repairCost(g), g.gold))})
          </button>
        </div>
        <Survivors />
        {isCritical(g) && (
          <button className="btn ad block" style={{ marginTop: 8 }} disabled={adsLeft(g, 'heal') <= 0} onClick={() => void act.watchAd('heal')}>
            📺 Máu nguy kịch – xem quảng cáo hồi đầy máu ({adsLeft(g, 'heal')}/{AD_DEFS.heal.dailyLimit})
          </button>
        )}
      </div>

      <div className="seg">
        <button type="button" className={`${sub === 'farm' ? 'on' : ''} ${guideSub === 'farm' && sub !== 'farm' ? 'guide-pulse' : ''}`} onClick={() => setSub('farm')}>🌱 Nông trại</button>
        <button type="button" className={`${sub === 'mach' ? 'on' : ''} ${guideSub === 'mach' && sub !== 'mach' ? 'guide-pulse' : ''}`} onClick={() => setSub('mach')}>⚙️ Máy móc</button>
        <button type="button" className={sub === 'bld' ? 'on' : ''} onClick={() => setSub('bld')}>🏗️ Công trình</button>
        <button type="button" className={sub === 'work' ? 'on' : ''} onClick={() => setSub('work')}>🔨 Xưởng</button>
      </div>
      {(() => {
        switch (sub) {
          case 'mach': return <Machines key="mach" onBuild={setBuildSlot} />;
          case 'bld': return <Buildings key="bld" />;
          case 'work': return <Workshop key="work" />;
          default: return <Farm key="farm" />;
        }
      })()}
      </div>
    </div>
    </>
  );
}
