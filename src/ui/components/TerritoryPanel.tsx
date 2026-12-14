import { useEffect, useState } from 'react';
import { TERRITORY } from '@/core/balance';
import type { ResourceId } from '@/core/types';
import { RESOURCES } from '@/data/resources';
import { STRATEGIC_POINTS, TERRITORIES, type Poi } from '@/data/worldMap';
import { territoryService } from '@/services';
import type { BotScore } from '@/services/remote/types';
import { useActions, useGame } from '@/store/gameStore';
import { myAllianceName, standingsOf, supplyLeft, weekEndsAt, weekIdAt } from '@/systems/territory';

const countdown = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d} ngày ${h} giờ` : `${h} giờ ${m % 60} phút`;
};

/** Đồng hồ + điểm bot của tuần hiện tại (làm mới mỗi vài giây). */
function useBoard() {
  const [now, setNow] = useState(Date.now());
  const [board, setBoard] = useState<Record<string, BotScore[]>>({});
  useEffect(() => {
    let alive = true;
    const tick = () => { const n = Date.now(); setNow(n); void territoryService.board(weekIdAt(n), n).then((b) => alive && setBoard(b)); };
    tick();
    const t = setInterval(tick, 5000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return { now, board, weekId: weekIdAt(now) };
}

function Standings({ pointId, board }: { pointId: string; board: Record<string, BotScore[]> }) {
  const t = useGame((g) => g.territory);
  const rows = standingsOf(t, board[pointId] ?? [], pointId);
  const max = Math.max(1, rows[0]?.score ?? 1);
  return (
    <div>
      {rows.map((r, i) => (
        <div key={r.id} className="small" style={{ margin: '3px 0' }}>
          <div className="row between">
            <span>{i + 1}. {r.mine ? <b style={{ color: 'var(--accent)' }}>{r.name} (bạn)</b> : r.name}</span>
            <b>{r.score}</b>
          </div>
          <div style={{ height: 4, borderRadius: 2, background: 'rgba(255,255,255,.08)' }}>
            <div style={{ height: 4, borderRadius: 2, width: `${(r.score / max) * 100}%`, background: r.mine ? 'var(--accent)' : '#8a7be0' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Chú thích liên minh + đồng hồ tuần + xếp hạng đóng góp của mọi điểm chiến lược. */
export function TerritoryPanel({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const t = useGame((g) => g.territory);
  const { now, board, weekId } = useBoard();
  return (
    <div className="wm-sheet">
      <div className="row between"><b>🏛️ Lãnh thổ & điểm chiến lược</b><button className="btn" aria-label="Đóng" onClick={onClose}>✕</button></div>
      <p>⏳ Chốt tuần sau <b>{countdown(weekEndsAt(weekId) - now)}</b> · Liên minh bạn: <b>{myAllianceName(t)}</b></p>
      {t.last && <p className="small muted">{t.last.message}</p>}
      <h2 className="section">Chú thích liên minh</h2>
      {TERRITORIES.map((x) => {
        const mine = x.allianceId === 'mine' || x.allianceId === t.allianceId;
        return (
          <div className="small" key={x.flag.id} style={{ margin: '3px 0' }}>
            <span style={{ color: x.color }}>■</span> {x.flag.id === 'alliance-mine' ? myAllianceName(t) : x.flag.name}{mine && ' 🛡️ (đi & hồi nhanh hơn)'}
          </div>
        );
      })}
      <h2 className="section">Điểm chiến lược · xếp hạng đóng góp</h2>
      {STRATEGIC_POINTS.map((p) => (
        <div key={p.id} style={{ margin: '8px 0' }}>
          <div className="row between">
            <b>{p.icon} {p.name}</b>
            <span className="small muted">{t.last?.holders[p.id] ? `Chủ tuần trước: ${t.last.holders[p.id].name}` : 'Chưa có chủ'}</span>
          </div>
          <Standings pointId={p.id} board={board} />
          <button className="btn sm" style={{ marginTop: 4 }} onClick={() => onPick(p.id)}>Xem điểm</button>
        </div>
      ))}
      <p className="small muted">Góp điểm: dọn tổ quái trong {TERRITORY.nearNest} ô quanh điểm và tiếp tế tại điểm. Không có PvP giữa người chơi. Thưởng là tài nguyên, mảnh và khung giới hạn.</p>
    </div>
  );
}

/** Thông tin một điểm chiến lược + nút tiếp tế. */
export function StrategicSheet({ poi, explored, onClose }: { poi: Poi; explored: boolean; onClose: () => void }) {
  const t = useGame((g) => g.territory);
  const res = useGame((g) => g.resources);
  const act = useActions();
  const { now, board, weekId } = useBoard();
  const def = TERRITORY.points.find((p) => p.id === poi.id)!;
  const left = supplyLeft(t, poi.id);
  return (
    <div className="wm-sheet">
      <div className="row between"><b>{poi.icon} {poi.name}</b><button className="btn" aria-label="Đóng" onClick={onClose}>✕</button></div>
      <p className="small">⏳ Chốt tuần sau <b>{countdown(weekEndsAt(weekId) - now)}</b> · Điểm của bạn: <b>{t.contrib[poi.id] ?? 0}</b> (cần ≥ {TERRITORY.minContribToReward} để nhận thưởng)</p>
      <Standings pointId={poi.id} board={board} />
      <p className="small">Thưởng tuần: {Object.entries(def.reward).map(([id, n]) => `${RESOURCES[id as ResourceId].icon}${n}`).join(' ')} · 🪙{def.gold} · 🚩 khung giới hạn</p>
      <p className="small muted">Tiếp tế còn nhận: {left}/{TERRITORY.supplyCap} điểm</p>
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        {(Object.entries(TERRITORY.supplyPoints) as [ResourceId, number][]).map(([id, per]) => (
          <button key={id} className="btn sm" disabled={!explored || left <= 0 || res[id] < TERRITORY.supplyBatch} onClick={() => act.supplyPoint(poi.id, id)}>
            {RESOURCES[id].icon} −{TERRITORY.supplyBatch} → +{TERRITORY.supplyBatch * per}
          </button>
        ))}
      </div>
      {!explored && <p className="small" style={{ color: 'var(--warn)' }}>Khám phá khu vực này trước khi tiếp tế.</p>}
    </div>
  );
}
