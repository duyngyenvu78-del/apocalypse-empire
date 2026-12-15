import { OUTFITS, outfitPrice } from '@/data/characters';
import { featureLockError } from '@/systems/progress';
import { useEffect, useState } from 'react';
import { COSMETIC_PRICE } from '@/core/balance';
import { byKind, priceOf, type Cosmetic } from '@/data/cosmetics';
import { Avatar } from '../components/Avatar';
import { AD_DEFS, FREE_CHEST, GEM_OFFERS, GOLD_OFFERS, type ShopOffer } from '@/data/shop';
import { useActions, useGame } from '@/store/gameStore';
import { chestStatus } from '@/systems/ads';
import { fmt } from '../format';
import { Glyph, Icon, Money } from '../components/Icon';
import { gemOfferPrice } from '@/systems/energy';

function OfferRow({ o }: { o: ShopOffer }) {
  const gold = useGame((g) => g.gold);
  const gems = useGame((g) => g.gems);
  const owned = useGame((g) => (o.reward.kind === 'weapon' ? g.weapons[o.reward.weaponId] ?? 0 : 0));
  const act = useActions();
  const price = useGame((g) => (o.currency === 'gems' ? gemOfferPrice(g, o) : o.price));
  const can = (o.currency === 'gold' ? gold : gems) >= price;
  return (
    <div className="item">
      <div className="icon-lg"><Glyph g={o.icon} /></div>
      <div className="grow">
        <b>{o.name}</b> {owned > 0 && <span className="muted">· có {owned}</span>}
        <div className="muted">{o.desc}</div>
      </div>
      <button className={`btn sm ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => act.buy(o)}>
        <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />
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
      <div className="card list">
        <div className="item">
          <div className="icon-lg"><Glyph g={def.icon} /></div>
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

/** Bộ đồ Sử thi (kim cương): chỉ hào quang, dấu chân, hiệu ứng hạ gục/đánh – KHÔNG có chỉ số. Xem trước trên nhân vật đang chọn. */
function OutfitShelf() {
  const g = useGame((s) => s);
  const act = useActions();
  const lock = featureLockError(g, 'outfits');
  return (
    <>
      <h2 className="section">✨ Bộ đồ Sử thi</h2>
      <p className="muted small">Chỉ thẩm mỹ: hào quang, dấu chân, hiệu ứng hạ gục & đòn đánh. Không tăng chỉ số.</p>
      <div className="card list">
        {OUTFITS.map((o) => {
          const owned = g.ownedOutfits.includes(o.id), worn = g.equippedOutfit === o.id, price = outfitPrice(o.id);
          return (
            <div className="item" key={o.id}>
              <Avatar characterId={g.equippedCharacter} outfitId={o.id} size={48} />
              <div className="grow"><b>{o.icon} {o.name}</b>{worn && <span className="muted"> · đang mặc</span>}<div className="muted small">{o.desc}</div></div>
              {owned ? (
                <button className="btn sm primary" onClick={() => act.equipOutfit(worn ? '' : o.id)}>{worn ? 'Cởi' : 'Mặc'}</button>
              ) : lock ? (
                <span className="badge muted">{lock}</span>
              ) : (
                <button className="btn sm gem" disabled={g.gems < price} onClick={() => act.buyOutfit(o.id)}><Money kind="gem" value={fmt(price)} /></button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function DecorTab() {
  const g = useGame((s) => s);
  const act = useActions();
  const eq = g.cosmetics.equipped;
  const row = (c: Cosmetic) => {
    const owned = g.cosmetics.owned.includes(c.id);
    const price = priceOf(c.id);
    // Xem trước: avatar với món này, các món còn lại giữ nguyên đang mặc.
    const preview = <Avatar frameId={c.kind === 'frame' ? c.id : eq.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} size={44} />;
    return (
      <div className="item" key={c.id}>
        {preview}
        <div className="grow"><b>{c.icon} {c.name}</b>{owned && eq[c.kind] === c.id && <span className="muted"> · đang mặc</span>}</div>
        {owned ? (
          <button className="btn sm primary" disabled={eq[c.kind] === c.id} onClick={() => act.equipCosmetic(c.id)}>{eq[c.kind] === c.id ? 'Đang mặc' : 'Mặc'}</button>
        ) : !(c.id in COSMETIC_PRICE) ? (
          <span className="badge muted">🚩 Phần thưởng tuần</span>
        ) : (
          <button className="btn sm gem" disabled={g.gems < price} onClick={() => act.buyCosmetic(c.id)}><Money kind="gem" value={fmt(price)} /></button>
        )}
      </div>
    );
  };
  return (
    <>
      <p className="muted">Thuần thẩm mỹ – không tăng sức mạnh. Hiển thị ở căn cứ, hồ sơ và bảng xếp hạng.</p>
      <OutfitShelf />
      {([['base', 'Skin căn cứ'], ['frame', 'Khung avatar']] as const).map(([k, title]) => (
        <div key={k}>
          <h2 className="section">{title}</h2>
          <div className="card list">{byKind(k).map(row)}</div>
        </div>
      ))}
    </>
  );
}

export function ShopScreen() {
  const [tab, setTab] = useState<'gold' | 'gems' | 'decor' | 'ads'>('gold');
  return (
    <>
      <div className="seg">
        <button className={tab === 'gold' ? 'on' : ''} onClick={() => setTab('gold')}><Icon name="gold" size={15} /> Vàng</button>
        <button className={tab === 'gems' ? 'on' : ''} onClick={() => setTab('gems')}><Icon name="gem" size={15} /> Kim cương</button>
        <button className={tab === 'decor' ? 'on' : ''} onClick={() => setTab('decor')}>🎨 Trang trí</button>
        <button className={tab === 'ads' ? 'on' : ''} onClick={() => setTab('ads')}>🎁 Rương</button>
      </div>
      {tab === 'ads' ? (
        <AdsTab />
      ) : tab === 'decor' ? (
        <DecorTab />
      ) : (
        <div className="card list">
          {(tab === 'gold' ? GOLD_OFFERS : GEM_OFFERS).map((o) => (
            <OfferRow key={o.id} o={o} />
          ))}
        </div>
      )}
    </>
  );
}
