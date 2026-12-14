import { useState } from 'react';
import { AD_DEFS, GEM_OFFERS, GOLD_OFFERS, SHOP_AD_LIST, type ShopOffer } from '@/data/shop';
import { useActions, useGame } from '@/store/gameStore';
import { adGoldReward, adsLeft } from '@/systems/ads';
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
  return (
    <>
      <p className="muted">Quảng cáo đang ở chế độ mô phỏng (chờ 3 giây). Giới hạn làm mới mỗi ngày sinh tồn.</p>
      <div className="card" style={{ padding: '4px 12px' }}>
        {SHOP_AD_LIST.map((id) => {
          const def = AD_DEFS[id];
          const left = adsLeft(g, id);
          const desc = id === 'gold' ? `+${adGoldReward(g.day)} 🪙 (tăng theo ngày)` : def.desc;
          return (
            <div className="item" key={id}>
              <div className="icon-lg">{def.icon}</div>
              <div className="grow">
                <b>{def.title}</b>
                <div className="muted">{desc} · còn {left}/{def.dailyLimit}</div>
              </div>
              <button className="btn ad sm" disabled={left <= 0} onClick={() => void act.watchAd(id)}>📺 Xem</button>
            </div>
          );
        })}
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
        <button className={tab === 'ads' ? 'on' : ''} onClick={() => setTab('ads')}>📺 Miễn phí</button>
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
