import { useEffect, useState } from 'react';
import { AD_DEFS, FREE_CHEST, GEM_OFFERS, GOLD_OFFERS, type ShopOffer } from '@/data/shop';
import { useActions, useGame } from '@/store/gameStore';
import { chestStatus } from '@/systems/ads';
import { fmt } from '../format';

function OfferRow({ o }: { o: ShopOffer }) {
  const gold = useGame((g) => g.gold);
  const gems = useGame((g) => g.gems);
  const owned = useGame((g) => (o.reward.kind === 'weapon' ? g.weapons[o.reward.weaponId] ?? 0 : 0));
  const act = useActions();
  const can = (o.currency === 'gold' ? gold : gems) >= o.price;
  return (
    <div className="item">
      <div className="icon-lg">{o.icon}</div>
      <div className="grow">
        <b>{o.name}</b> {owned > 0 && <span className="muted">· có {owned}</span>}
        <div className="muted">{o.desc}</div>
      </div>
      <button className={`btn sm ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => act.buy(o)}>
        {o.currency === 'gold' ? '🪙' : '💎'} {fmt(o.price)}
      </button>
    </div>
  );
}

function AdsTab() {
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const def = AD_DEFS.chest;
  const { left, waitMs } = chestStatus(g, now);
  const wait = Math.ceil(waitMs / 1000);
  return (
    <>
      <p className="muted">Quảng cáo đang ở chế độ mô phỏng (xem đủ 3 giây mới nhận thưởng).</p>
      <div className="card" style={{ padding: '4px 12px' }}>
        <div className="item">
          <div className="icon-lg">{def.icon}</div>
          <div className="grow">
            <b>{def.title}</b>
            <div className="muted">{def.desc} · còn {left}/{FREE_CHEST.dailyLimit} lượt hôm nay</div>
          </div>
          <button className="btn ad sm" disabled={left <= 0 || wait > 0} onClick={() => void act.watchAd('chest')}>
            {left <= 0 ? 'Hết lượt' : wait > 0 ? `⏳ ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : '📺 Mở'}
          </button>
        </div>
      </div>
    </>
  );
}

export function ShopScreen() {
  const [tab, setTab] = useState<'gold' | 'gems' | 'ads'>('gold');
  return (
    <>
      <div className="seg">
        <button className={tab === 'gold' ? 'on' : ''} onClick={() => setTab('gold')}>🪙 Vàng</button>
        <button className={tab === 'gems' ? 'on' : ''} onClick={() => setTab('gems')}>💎 Kim cương</button>
        <button className={tab === 'ads' ? 'on' : ''} onClick={() => setTab('ads')}>🎁 Rương miễn phí</button>
      </div>
      {tab === 'ads' ? (
        <AdsTab />
      ) : (
        <div className="card" style={{ padding: '4px 12px' }}>
          {(tab === 'gold' ? GOLD_OFFERS : GEM_OFFERS).map((o) => (
            <OfferRow key={o.id} o={o} />
          ))}
        </div>
      )}
    </>
  );
}
