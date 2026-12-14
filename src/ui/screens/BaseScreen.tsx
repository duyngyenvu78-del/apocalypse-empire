import { useState } from 'react';
import { foodNeedOf, maxHpOf } from '@/core/balance';
import { AD_DEFS } from '@/data/shop';
import { adsLeft, isCritical } from '@/systems/ads';
import { CROP_LIST, CROPS } from '@/data/crops';
import { RECIPES } from '@/data/recipes';
import { RESOURCES } from '@/data/resources';
import { getWeapon } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { nextPlotCost, plotStatus } from '@/systems/farming';
import { hasResources } from '@/core/stateUtils';
import { BaseCanvas } from '../components/BaseCanvas';
import { CostList } from '../components/CostList';
import { Modal } from '../components/Modal';
import { fmt } from '../format';

function Farm() {
  const plots = useGame((g) => g.plots);
  const day = useGame((g) => g.day);
  const gold = useGame((g) => g.gold);
  const state = useGame((g) => g);
  const act = useActions();
  const [picking, setPicking] = useState<number | null>(null);
  const unlockCost = nextPlotCost(state);

  return (
    <>
      <div className="plots">
        {plots.map((p, i) => {
          const st = plotStatus(p, day);
          if (st.status === 'empty')
            return (
              <button key={i} className="plot" onClick={() => setPicking(i)}>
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
              <span className="small muted">còn {st.daysLeft} ngày</span>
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
      <p className="muted" style={{ marginTop: 8 }}>Cây lớn lên khi bạn kết thúc ngày. Thu hoạch xong ô đất trống lại.</p>

      {picking !== null && (
        <Modal title="Chọn hạt giống" onClose={() => setPicking(null)}>
          {CROP_LIST.map((c) => (
            <div className="item" key={c.id}>
              <div className="icon-lg">{c.icon}</div>
              <div className="grow">
                <b>{c.name}</b>
                <div className="muted">
                  {c.growDays} ngày → {Object.entries(c.yield).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`).join(' ')}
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

function Workshop() {
  const resources = useGame((g) => g.resources);
  const weapons = useGame((g) => g.weapons);
  const act = useActions();

  const section = (group: 'supply' | 'weapon', title: string) => (
    <>
      <h2 className="section">{title}</h2>
      <div className="card" style={{ padding: '4px 12px' }}>
        {RECIPES.filter((r) => r.group === group).map((r) => {
          const can = hasResources(resources, r.cost);
          const owned = r.output.kind === 'weapon' ? weapons[r.output.weaponId] ?? 0 : 0;
          return (
            <div className="item" key={r.id}>
              <div className="icon-lg">{r.icon}</div>
              <div className="grow">
                <b>{r.name}</b>
                {owned > 0 && <span className="muted"> · đang có {owned}</span>}
                {r.output.kind === 'weapon' && (() => {
                  const w = getWeapon(r.output.weaponId);
                  return <div className="muted">ATK {w.atk} · {w.tier === 'basic' ? 'Sơ cấp' : w.tier === 'intermediate' ? 'Trung cấp' : 'Cao cấp'}</div>;
                })()}
                <CostList cost={r.cost} have={resources} />
              </div>
              <button className="btn primary sm" disabled={!can} onClick={() => act.craft(r.id)}>Chế tạo</button>
            </div>
          );
        })}
      </div>
    </>
  );

  return (
    <>
      {section('supply', 'Vật tư')}
      {section('weapon', 'Vũ khí')}
    </>
  );
}

export function BaseScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const [sub, setSub] = useState<'farm' | 'work'>('farm');
  const need = foodNeedOf(g.day);
  const short = g.resources.food < need;
  const weapon = getWeapon(g.equipped);

  return (
    <div className="base-layout">
      <BaseCanvas />
      <div className="base-panel">
      <div className="card">
        <div className="row between">
          <div>
            <b>Sinh tồn · Kỷ lục Ngày {g.bestDay}</b>
            <div className="muted">
              Cuối ngày cần ăn <b>{need}</b> 🥫 (có {g.resources.food}). Trang bị: {weapon.icon} {weapon.name}
            </div>
            {short && <div className="small" style={{ color: 'var(--warn)' }}>⚠️ Thiếu thực phẩm – bạn sẽ bị đói!</div>}
          </div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn grow" disabled={g.resources.medicine < 1 || g.hp >= maxHpOf(g.day)} onClick={act.healAtBase}>
            💊 Dùng thuốc ({g.resources.medicine})
          </button>
          <button className="btn primary grow" onClick={act.endDay}>🌙 Kết thúc ngày</button>
        </div>
        {isCritical(g) && (
          <button className="btn ad block" style={{ marginTop: 8 }} disabled={adsLeft(g, 'heal') <= 0} onClick={() => void act.watchAd('heal')}>
            📺 Máu nguy kịch – xem quảng cáo hồi đầy máu ({adsLeft(g, 'heal')}/{AD_DEFS.heal.dailyLimit})
          </button>
        )}
      </div>

      <div className="seg">
        <button className={sub === 'farm' ? 'on' : ''} onClick={() => setSub('farm')}>🌱 Nông trại</button>
        <button className={sub === 'work' ? 'on' : ''} onClick={() => setSub('work')}>🔨 Xưởng chế tạo</button>
      </div>
      {sub === 'farm' ? <Farm /> : <Workshop />}
      </div>
    </div>
  );
}
