import { useEffect, useMemo, useState } from 'react';
import { IDLE, WEAR_SLOTS, bLv, levelOfXp } from '@/core/balance';
import { RESOURCES } from '@/data/resources';
import { POI_KIND, zoneAt } from '@/data/worldMap';
import { getWeapon } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { EmptyState } from '../components/ui';
import type { ResourceId } from '@/core/types';
import { efficiencyOf, idleBoostLeft, idleCapMs, idleDoubleLeft, idlePoiOf, idlePois, idleRatePerHour, idleReward, idleSync } from '@/systems/idle';
import { fmt, fmtDur } from '../format';
import { IdleRewardChips } from '../components/IdleReward';
import { IdleScene } from '../components/IdleScene';
import { ProgressBar } from '../components/ProgressBar';

export function IdleScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const setTab = useUiStore((s) => s.setTab);
  const setBaseSub = useUiStore((s) => s.setBaseSub);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const cap = idleCapMs(g), poi = g.idle && idlePoiOf(g.idle.poiId);
  const live = g.idle ? idleSync(g, now).state.idle : null; // số liệu chạy theo thời gian thực
  const banked = live?.banked ?? 0, full = !!g.idle && banked >= cap - 1000;
  const pending = live && poi ? idleReward(g, poi, live.banked, live.eff) : null;
  const xp = levelOfXp(g.xp), left = idleDoubleLeft(g, now), boostMs = idleBoostLeft(g, now);
  const worn = [g.equipped, ...WEAR_SLOTS.map((k) => g.gear.slots[k])].filter(Boolean).map((id) => getWeapon(id));
  const list = idlePois(g)
    .map((p) => { const eff = efficiencyOf(g, p), r = idleRatePerHour(g, p, eff); return { p, eff, r }; })
    .sort((a, b) => b.r.gold - a.r.gold);
  const canClaim = !!g.idle && banked >= IDLE.claimMinSec * 1000;
  const cur = useMemo(() => (poi && g.idle ? idleRatePerHour(g, poi, g.idle.eff) : null), [g, poi]);
  const mult = boostMs > 0 ? 2 : 1;
  const resRates = cur ? (Object.entries(cur.res) as [ResourceId, number][]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]) : [];
  const etaMs = cur ? Math.max(0, (cap - banked) / mult) : 0;
  const storageLv = bLv(g, 'storage');

  return (
    <>
      <div className={`card idle-hero${g.idle ? ' live' : ''}`}>
        <div className="row between">
          <b className="idle-state">{g.idle ? <><i className="live-dot" /> Đang treo</> : 'Chưa treo'}</b>
          <span className="chip">⭐ Cấp {xp.level}</span>
        </div>
        <div className="idle-radar">
          <span className="radar-ring" /><span className="radar-sweep" />
          <IdleScene
            poiIcon={poi ? (poi.icon ?? POI_KIND[poi.kind].icon) : '⛺'} poiName={poi?.name ?? 'Trại'} active={!!g.idle} full={full} eff={g.idle?.eff ?? 0}
            icons={resRates.length ? resRates.map(([id]) => RESOURCES[id].icon).concat('🪙') : ['🪙', '⭐']} boosted={boostMs > 0}
          />
        </div>
        {g.idle && poi ? (
          <>
            <div className="idle-time">
              <b>{fmtDur(banked)}</b>
              <span>{full ? 'KHO ĐẦY' : `/ ${fmtDur(cap)}`}</span>
            </div>
            <ProgressBar kind="grow" value={banked} max={cap} />
            <div className="chips idle-rates">
              <span className="chip">📍 {poi.name}</span>
              <span className="chip">🪙 {fmt(cur!.gold * mult)}/g</span>
              <span className="chip">⭐ {fmt(cur!.xp * mult)}/g</span>
              {boostMs > 0 && <span className="chip">⏱️ ×2 · {fmtDur(boostMs)}</span>}
              <span className="chip" title={`Đầy sau ${fmtDur(etaMs)}`}>📦 Kho {storageLv}</span>
            </div>
            {pending && <IdleRewardChips r={pending} />}
            <button className="btn primary block claim-big" disabled={!canClaim} onClick={() => void act.claimIdle(false)}>⚡ Nhận</button>
            <div className="grid2" style={{ marginTop: 8 }}>
              <button className="btn ad block" disabled={!canClaim || left <= 0} onClick={() => void act.claimIdle(true)}>📺 ×{IDLE.doubleMult} <small>({left}/{IDLE.doubleAdsPerDay})</small></button>
              <button className="btn ghost block" disabled={canClaim} onClick={() => act.stopIdle()}>⏹ Dừng</button>
            </div>
          </>
        ) : (
          <p className="empty">Chọn một khu vực bên dưới.</p>
        )}
        <div className="idle-links">
          <button className="btn sm" onClick={() => { setBaseSub('bld'); setTab('base'); }}>📦 Nâng Kho</button>
          <button className="btn sm gem" onClick={() => setTab('shop')}>⏱️ Thẻ ×2</button>
          <button className="btn sm" onClick={() => setTab('inventory')}>🎒 Đổi đồ ({worn.length})</button>
        </div>
      </div>

      <h2 className="section">Chọn khu vực</h2>
      {list.length === 0 && <EmptyState text="Chưa có địa điểm. Hãy trinh sát bản đồ." action={{ label: 'Mở bản đồ', onClick: () => setTab('map') }} />}
      <div className="idle-rail">
        {list.map(({ p, eff, r }) => {
          const on = g.idle?.poiId === p.id;
          return (
            <div className={`poi-card${on ? ' on' : ''}`} key={p.id}>
              <div className="icon-lg">{p.icon ?? POI_KIND[p.kind].icon}</div>
              <b className="pc-name">{p.name}</b>
              <div className="chips">
                <span className="chip">🪙 {fmt(r.gold)}/g</span>
                <span className={`chip${eff < 0.6 ? ' warn' : ''}`} title={`${zoneAt(p.x, p.y).name} · Lv${p.level}`}>⚙ {Math.round(eff * 100)}%{eff < 0.6 ? ' ⚠️' : ''}</span>
              </div>
              <button className={`btn sm block ${on ? '' : 'primary'}`} disabled={on} onClick={() => act.startIdle(p.id)}>{on ? '✔ Đang treo' : 'Treo'}</button>
            </div>
          );
        })}
      </div>
    </>
  );
}
