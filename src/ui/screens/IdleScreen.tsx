import { useEffect, useMemo, useState } from 'react';
import { BALANCE, IDLE, WEAR_SLOTS, bLv, levelOfXp } from '@/core/balance';
import { RESOURCES } from '@/data/resources';
import { POI_KIND, zoneAt } from '@/data/worldMap';
import { getWeapon } from '@/data/weapons';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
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
      <div className="card idle-hero">
        <div className="row between" style={{ marginBottom: 8 }}>
          <b>🕰️ Treo thu hoạch</b>
          <span className="badge muted">⭐ Cấp {xp.level} · {xp.into}/{xp.need}</span>
        </div>
        <IdleScene
          poiIcon={poi ? (poi.icon ?? POI_KIND[poi.kind].icon) : '⛺'} poiName={poi?.name ?? 'Trại'} active={!!g.idle} full={full} eff={g.idle?.eff ?? 0}
          icons={resRates.length ? resRates.map(([id]) => RESOURCES[id].icon).concat('🪙') : ['🪙', '⭐']} boosted={boostMs > 0}
        />
        {g.idle && poi ? (
          <>
            <div className="row" style={{ gap: 8, margin: '10px 0 4px' }}>
              <div className="grow"><b>{poi.name}</b> <span className="muted small">· {zoneAt(poi.x, poi.y).name} · Lv{poi.level}</span></div>
              {boostMs > 0 && <span className="badge" style={{ color: 'var(--accent)' }}>⏱️ ×2 · {fmtDur(boostMs)}</span>}
            </div>

            <div className="rate-grid">
              <div className="rate-tile"><span className="ico">🪙</span><b>{fmt(cur!.gold * mult)}</b><small>/giờ</small></div>
              <div className="rate-tile"><span className="ico">⭐</span><b>{fmt(cur!.xp * mult)}</b><small>KN/giờ</small></div>
              {resRates.map(([id, v]) => (
                <div className="rate-tile" key={id}><span className="ico">{RESOURCES[id].icon}</span><b>{Math.round(v * mult * 10) / 10}</b><small>{RESOURCES[id].name}/giờ</small></div>
              ))}
            </div>

            <div className="stor">
              <div className="row between small"><span>📦 Kho tích lũy</span><span className="muted">{full ? 'ĐẦY' : `đầy sau ${fmtDur(etaMs)}`}</span></div>
              <ProgressBar kind="grow" value={banked} max={cap} label={`⏳ ${fmtDur(banked)} / ${fmtDur(cap)}`} />
            </div>
            {pending && <IdleRewardChips r={pending} />}

            <button className="btn primary block claim-big" disabled={!canClaim} onClick={() => void act.claimIdle(false)}>⚡ Nhận nhanh</button>
            <div className="grid2" style={{ marginTop: 8 }}>
              <button className="btn ad block" disabled={!canClaim || left <= 0} onClick={() => void act.claimIdle(true)}>📺 Nhân đôi ×{IDLE.doubleMult} <small>({left}/{IDLE.doubleAdsPerDay})</small></button>
              <button className="btn ghost block" disabled={canClaim} onClick={() => act.stopIdle()}>⏹ Dừng treo</button>
            </div>
          </>
        ) : (
          <p className="empty">Chưa treo. Chọn một khu vực bên dưới để đội xuất phát.</p>
        )}
      </div>

      <div className="grid-cards">
        <div className="card mini">
          <b>📦 Nâng cấp Kho</b>
          <div className="muted small">Kho cấp {storageLv}: trần tích lũy <b>{fmtDur(cap)}</b> (+{IDLE.capPerStorageLv} giờ mỗi cấp).</div>
          <button className="btn sm" onClick={() => { setBaseSub('bld'); setTab('base'); }}>Nâng cấp ›</button>
        </div>
        <div className="card mini">
          <b>⏱️ Thẻ tăng tốc ×2</b>
          <div className="muted small">{boostMs > 0 ? `Đang chạy – còn ${fmtDur(boostMs)}` : 'Nhân đôi tốc độ tích lũy khi Treo.'}</div>
          <button className="btn sm gem" onClick={() => setTab('shop')}>Mua thẻ ›</button>
        </div>
        <div className="card mini" style={{ gridColumn: '1 / -1' }}>
          <div className="row between"><b>🎒 Đội hình & trang bị</b><button className="btn sm" onClick={() => setTab('inventory')}>Đổi</button></div>
          <p className="muted small" style={{ margin: '4px 0' }}>Hiệu suất lấy từ trang bị đang mặc (chụp lại khi bắt đầu treo và sau mỗi lần nhận). Không có kim cương.</p>
          <div className="chips">{worn.map((w) => <span key={w.id} className="chip">{w.icon} {w.name}</span>)}</div>
        </div>
      </div>

      <h2 className="section">Chọn khu vực treo</h2>
      {list.length === 0 && <p className="empty">Chưa có địa điểm nào để treo. Hãy khám phá bản đồ (Trinh sát) trước.</p>}
      <div className="grid-cards">
        {list.map(({ p, eff, r }) => {
          const on = g.idle?.poiId === p.id;
          const parts = (Object.entries(r.res) as [ResourceId, number][]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, 3);
          return (
            <div className={`card poi-card ${on ? 'on' : ''}`} key={p.id}>
              <div className="row" style={{ gap: 8 }}>
                <div className="icon-lg">{p.icon ?? POI_KIND[p.kind].icon}</div>
                <div className="grow" style={{ minWidth: 0 }}><b>{p.name}</b><div className="muted small">Lv{p.level} · {zoneAt(p.x, p.y).name}</div></div>
              </div>
              <div className="chips" style={{ marginTop: 6 }}>
                <span className="chip">🪙 {fmt(r.gold)}/g</span>
                {parts.map(([id, v]) => <span className="chip" key={id}>{RESOURCES[id].icon} {Math.round(v * 10) / 10}</span>)}
              </div>
              <div className="muted small" style={{ margin: '6px 0' }}>Hiệu suất {Math.round(eff * 100)}%{eff < 0.6 ? ' ⚠️ trang bị yếu' : ''} · tối đa {fmt((r.gold * cap) / 3600_000)} 🪙</div>
              <button className={`btn sm block ${on ? '' : 'primary'}`} disabled={on} onClick={() => act.startIdle(p.id)}>{on ? '✔ Đang treo' : 'Treo ở đây'}</button>
            </div>
          );
        })}
      </div>
      <p className="muted small">Cần Ngày ≥ mở khóa loại điểm. Mỗi cấp điểm +{Math.round(BALANCE.world.levelReward * 100)}% thưởng.</p>
    </>
  );
}
