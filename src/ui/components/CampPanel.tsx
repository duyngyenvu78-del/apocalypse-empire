import { useEffect, useState } from 'react';
import { CAMP } from '@/core/balance';
import { useActions, useGame } from '@/store/gameStore';
import { crateCount, crateDoubleLeft, crateReward, crateWaitMs, crewFree, expDoubleLeft, expGemsLeft, expLeftMs, expPois, expReady } from '@/systems/camp';
import { idlePoiOf } from '@/systems/idle';
import { fmtDur } from '../format';
import { IdleRewardChips } from './IdleReward';
import { Modal } from './Modal';

const useNow = (ms = 1000): number => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
};

/** Hộp tiếp tế miễn phí (đặt đầu tab Nhiệm vụ): không cần quảng cáo; quảng cáo chỉ để nhân đôi. */
export function CrateCard() {
  const g = useGame((s) => s), act = useActions(), now = useNow();
  const n = crateCount(g, now), wait = crateWaitMs(g, now), left = crateDoubleLeft(g, now);
  return (
    <div className={`card ${n > 0 ? 'ready' : ''}`} style={{ marginBottom: 12 }}>
      <div className="row between">
        <h2 className="section" style={{ margin: 0 }}>📦 Hộp tiếp tế {n > 0 && <i className="dot" />}</h2>
        <span className="muted">{n}/{CAMP.crate.max} · {wait === null ? 'Đã đầy' : `hộp kế sau ${fmtDur(wait)}`}</span>
      </div>
      <p className="muted small">Mỗi {CAMP.crate.intervalMs / 3600_000} giờ có 1 hộp, tích tối đa {CAMP.crate.max} hộp khi vắng mặt.</p>
      <IdleRewardChips r={crateReward(g)} />
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <button className="btn primary grow" disabled={n <= 0} onClick={() => void act.claimCrate(false)}>🎁 Nhận</button>
        <button className="btn ad grow" disabled={n <= 0 || left <= 0} onClick={() => void act.claimCrate(true)}>📺 ×2 · còn {left}/{CAMP.crate.doubleAdsPerDay}</button>
      </div>
    </div>
  );
}

/** Thám hiểm hẹn giờ: chọn điểm đã mở + thời lượng + số dân đi cùng; rương nằm lại tới khi nhận. */
export function ExpeditionModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s), act = useActions(), now = useNow();
  const pois = expPois(g), E = CAMP.exp;
  const [poiId, setPoiId] = useState(pois[0]?.id ?? '');
  const [tier, setTier] = useState(0);
  const [crew, setCrew] = useState(0);
  const free = crewFree(g), dblLeft = expDoubleLeft(g, now), full = g.camp.exps.length >= E.maxConcurrent;
  const T = E.tiers[tier];
  return (
    <Modal title="🧭 Thám hiểm hẹn giờ" onClose={onClose}>
      <p className="muted small">Chuyến rời rạc: xong thì để lại rương cho tới khi bạn nhận. Chuyến càng dài thưởng càng tốt. Tối đa {E.maxConcurrent} chuyến cùng lúc.</p>
      {g.camp.exps.map((e) => {
        const poi = idlePoiOf(e.poiId), done = expReady(e, now);
        return (
          <div key={e.id} className={`card ${done ? 'ready' : ''}`} style={{ marginBottom: 8 }}>
            <div className="row between"><b>{poi?.name ?? 'Điểm'} · {E.tiers[e.tier].label}</b><span className="muted">{done ? '🎁 Rương sẵn sàng' : `⏳ ${fmtDur(expLeftMs(e, now))}`}</span></div>
            {done && (
              <>
                <IdleRewardChips r={e.reward} />
                <div className="row" style={{ gap: 8, marginTop: 8 }}>
                  <button className="btn primary grow" onClick={() => void act.claimExp(e.id, false)}>🎁 Mở rương</button>
                  <button className="btn ad grow" disabled={dblLeft <= 0} onClick={() => void act.claimExp(e.id, true)}>📺 ×2 · còn {dblLeft}/{E.doubleAdsPerDay}</button>
                </div>
              </>
            )}
          </div>
        );
      })}
      {pois.length === 0 ? <p className="muted">Chưa có điểm nào đã mở để thám hiểm. Hãy khám phá thêm trên bản đồ.</p> : (
        <div className="col" style={{ gap: 8 }}>
          <select value={poiId} onChange={(e) => setPoiId(e.target.value)} aria-label="Điểm đến">
            {pois.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="seg">
            {E.tiers.map((t, i) => <button key={t.label} className={tier === i ? 'on' : ''} onClick={() => setTier(i)}>{t.label} · ⚡{t.energy}</button>)}
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="muted small grow">👥 Dân đi cùng (+{Math.round(E.crewBonus * 100)}%/người) · rảnh: {free}</span>
            <button className="btn sm" disabled={crew <= 0} onClick={() => setCrew(crew - 1)}>−</button>
            <b>{Math.min(crew, free)}</b>
            <button className="btn sm" disabled={crew >= free} onClick={() => setCrew(crew + 1)}>＋</button>
          </div>
          {T.gems > 0 && <span className="muted small">💎 Rương có thể có {T.gems} kim cương · còn {expGemsLeft(g, now)}/{E.gemDailyCap} hôm nay</span>}
          <button className="btn primary block" disabled={full || !poiId || g.energy < T.energy} onClick={() => { act.startExp(poiId, tier, Math.min(crew, free)); setCrew(0); }}>
            {full ? 'Đã đủ số chuyến' : g.energy < T.energy ? 'Hết năng lượng' : `🧭 Xuất phát · ⚡−${T.energy}`}
          </button>
        </div>
      )}
      <button className="btn ghost block" style={{ marginTop: 8 }} onClick={onClose}>Đóng</button>
    </Modal>
  );
}
