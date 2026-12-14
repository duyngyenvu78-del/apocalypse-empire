import { ALLIANCE_ITEMS } from '@/data/allianceShop';
import { useActions, useGame } from '@/store/gameStore';
import { boughtThisWeek, spendablePoints } from '@/systems/allianceShop';
import { fmt } from '../format';

/** Chợ Liên minh: tiêu Điểm đóng góp, giới hạn lượt mua mỗi tuần, không pay-to-win. */
export function AllianceMarket() {
  const g = useGame((s) => s);
  const act = useActions();
  const points = spendablePoints(g);
  return (
    <>
      <div className="card">
        <b>🚩 Điểm đóng góp: {fmt(points)}</b>
        <div className="muted">Kiếm bằng cách dọn tổ quái trên bản đồ. Chỉ đổi được bằng điểm này (không mua bằng tiền/kim cương). Lượt mua reset mỗi thứ Hai.</div>
      </div>
      <div className="card" style={{ padding: '4px 12px' }}>
        {ALLIANCE_ITEMS.map((it) => {
          const used = boughtThisWeek(g, it.id), left = it.weeklyLimit - used;
          const owned = it.reward.kind === 'cosmetic' && g.cosmetics.owned.includes(it.reward.id);
          const canBuy = left > 0 && points >= it.cost && !owned;
          return (
            <div className="item" key={it.id}>
              <div className="icon-lg">{it.icon}</div>
              <div className="grow">
                <b>{it.name}</b>
                <div className="muted">{it.desc} · còn {left}/{it.weeklyLimit} lượt tuần này</div>
              </div>
              <button className="btn sm primary" disabled={!canBuy} onClick={() => act.buyAllianceItem(it.id)}>
                {owned ? 'Đã có' : left <= 0 ? 'Hết lượt' : `🚩 ${fmt(it.cost)}`}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
