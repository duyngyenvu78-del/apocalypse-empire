import { BALANCE, IDLE, levelOfXp } from '@/core/balance';
import { WEAR_SLOTS } from '@/core/balance';
import { POI_KIND } from '@/data/worldMap';
import { getWeapon } from '@/data/weapons';
import { zoneAt } from '@/data/worldMap';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { efficiencyOf, idleCapMs, idleDoubleLeft, idlePending, idlePoiOf, idlePois, idleRatePerHour, idleFull, rewardParts } from '@/systems/idle';
import { fmtDur } from '../format';
import { IdleRewardChips } from '../components/IdleReward';
import { ProgressBar } from '../components/ProgressBar';

export function IdleScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const setTab = useUiStore((s) => s.setTab);
  const cap = idleCapMs(g), poi = g.idle && idlePoiOf(g.idle.poiId), pending = idlePending(g), full = idleFull(g);
  const xp = levelOfXp(g.xp), left = idleDoubleLeft(g);
  const worn = [g.equipped, ...WEAR_SLOTS.map((k) => g.gear.slots[k])].filter(Boolean).map((id) => getWeapon(id));
  const list = idlePois(g)
    .map((p) => { const eff = efficiencyOf(g, p), r = idleRatePerHour(g, p, eff); return { p, eff, r }; })
    .sort((a, b) => b.r.gold - a.r.gold);
  const canClaim = !!g.idle && g.idle.banked >= IDLE.claimMinSec * 1000;
  return (
    <>
      <div className="card">
        <div className="row between">
          <b>🕰️ Treo thu hoạch</b>
          <span className="badge muted">⭐ Cấp {xp.level} · {xp.into}/{xp.need}</span>
        </div>
        <p className="muted small">Đội ra ngoài tự thu hoạch dù bạn thoát game. Thưởng tính theo công thức/giờ (không mô phỏng từng trận). Trần tích lũy {fmtDur(cap)} (+{IDLE.capPerStorageLv} giờ mỗi cấp 📦 Kho). Không có kim cương.</p>
        {g.idle && poi ? (
          <>
            <div className="row" style={{ gap: 8 }}>
              <div className="icon-lg">{poi.icon ?? POI_KIND[poi.kind].icon}</div>
              <div className="grow"><b>{poi.name}</b> <span className="muted small">· {zoneAt(poi.x, poi.y).name} · hiệu suất {Math.round(g.idle.eff * 100)}%</span></div>
              {full && <span className="badge" style={{ color: 'var(--danger)' }}>ĐẦY</span>}
            </div>
            <div style={{ margin: '8px 0' }}>
              <ProgressBar kind="grow" value={g.idle.banked} max={cap} label={`⏳ ${fmtDur(g.idle.banked)} / ${fmtDur(cap)}`} />
            </div>
            {pending && <IdleRewardChips r={pending} />}
            <div className="col" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn primary block" disabled={!canClaim} onClick={() => void act.claimIdle(false)}>🎁 Nhận thưởng</button>
              <button className="btn ad block" disabled={!canClaim || left <= 0} onClick={() => void act.claimIdle(true)}>📺 Nhân đôi ×{IDLE.doubleMult} · còn {left}/{IDLE.doubleAdsPerDay} lượt hôm nay</button>
              <button className="btn ghost block" disabled={canClaim} onClick={() => act.stopIdle()}>⏹ Dừng treo{canClaim ? ' (nhận thưởng trước)' : ''}</button>
            </div>
          </>
        ) : (
          <p className="empty">Chưa treo. Chọn một địa điểm đã mở bên dưới.</p>
        )}
      </div>

      <div className="card">
        <div className="row between"><b>🎒 Đội hình & trang bị</b><button className="btn sm" onClick={() => setTab('inventory')}>Đổi</button></div>
        <p className="muted small" style={{ margin: '4px 0' }}>Hiệu suất lấy từ trang bị đang mặc (chụp lại khi bắt đầu treo và sau mỗi lần nhận).</p>
        <div className="chips">{worn.map((w) => <span key={w.id} className="chip">{w.icon} {w.name}</span>)}</div>
      </div>

      <h2 className="section">Địa điểm đã mở</h2>
      {list.length === 0 && <p className="empty">Chưa có địa điểm nào để treo. Hãy khám phá bản đồ (Trinh sát) trước.</p>}
      <div className="card" style={{ padding: '4px 12px' }}>
        {list.map(({ p, eff, r }) => {
          const on = g.idle?.poiId === p.id;
          return (
            <div className="item" key={p.id}>
              <div className="icon-lg">{p.icon ?? POI_KIND[p.kind].icon}</div>
              <div className="grow">
                <b>{p.name}</b> <span className="muted small">Lv{p.level} · {zoneAt(p.x, p.y).name}</span>
                <div className="muted small">/giờ: {rewardParts({ gold: Math.round(r.gold), xp: Math.round(r.xp), res: Object.fromEntries(Object.entries(r.res).map(([k, v]) => [k, Math.round((v ?? 0) * 10) / 10]).filter(([, v]) => (v as number) >= 0.5)) }).join(' · ')}</div>
                <div className="muted small">Hiệu suất {Math.round(eff * 100)}%{eff < 0.6 ? ' ⚠️ trang bị yếu' : ''} · tối đa {Math.round((r.gold * cap) / 3600_000)} 🪙 / {fmtDur(cap)}</div>
              </div>
              <button className={`btn sm ${on ? '' : 'primary'}`} disabled={on} onClick={() => act.startIdle(p.id)}>{on ? 'Đang treo' : 'Treo'}</button>
            </div>
          );
        })}
      </div>
      <p className="muted small">Cần Ngày ≥ mở khóa loại điểm. Mỗi cấp điểm +{Math.round(BALANCE.world.levelReward * 100)}% thưởng.</p>
    </>
  );
}
