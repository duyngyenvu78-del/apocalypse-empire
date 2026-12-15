import { OUTFITS, getCharacter, outfitCost, outfitMinLevel } from '@/data/characters';
import { featureLockError, playerLevel } from '@/systems/progress';
import { GEAR, TIERS, TIER_ORDER } from '@/core/balance';
import type { GearSlot, WeaponTier } from '@/core/types';
import { useEffect, useState } from 'react';
import { COSMETIC_PRICE } from '@/core/balance';
import { byKind, priceOf, type Cosmetic } from '@/data/cosmetics';
import { Avatar } from '../components/Avatar';
import { Character3D } from '../components/Character3D';
import { AD_DEFS, FREE_CHEST, GEAR_OFFERS, GEM_OFFERS, GOLD_OFFERS, type ShopOffer } from '@/data/shop';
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
  const lvl = useGame((g) => playerLevel(g));
  const lock = o.gear && lvl < o.gear.minLevel ? o.gear.minLevel : 0;
  const can = !lock && (o.currency === 'gold' ? gold : gems) >= price;
  return (
    <div className="item">
      <div className="icon-lg"><Glyph g={o.icon} /></div>
      <div className="grow">
        <b>{o.name}</b> {owned > 0 && <span className="muted">· có {owned}</span>}
        <div className="muted">{o.desc}</div>
      </div>
      <button className={`btn sm ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => act.buy(o)}>
        {lock ? `🔒 Cấp ${lock}` : <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />}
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

function Chips<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[] }) {
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', margin: '6px 0' }}>
      {items.map((x) => <button key={x.id} className={`btn sm ${value === x.id ? 'primary' : 'ghost'}`} onClick={() => onChange(x.id)}>{x.label}</button>)}
    </div>
  );
}
const TIER_CHIPS = [{ id: 'all' as const, label: 'Mọi bậc' }, ...TIER_ORDER.map((t) => ({ id: t, label: TIERS[t].label }))];

/** Cửa hàng trang bị: lọc theo loại & bậc. Vàng cho bậc thấp, Kim cương (đường tắt) cho bậc cao; mọi món đều cày miễn phí được. */
function GearShop() {
  const [slot, setSlot] = useState<GearSlot | 'all'>('all');
  const [tier, setTier] = useState<WeaponTier | 'all'>('all');
  const slotChips = [{ id: 'all' as const, label: 'Mọi loại' }, ...(['melee', 'ranged', 'helmet', 'armor', 'boots', 'accessory', 'sidearm', 'consumable'] as GearSlot[]).map((k) => ({ id: k, label: GEAR.slots[k].label }))];
  const list = GEAR_OFFERS.filter((o) => (slot === 'all' || o.gear!.slot === slot) && (tier === 'all' || o.gear!.tier === tier));
  return (
    <>
      <p className="muted small">Bậc Thường/Hiếm mua bằng Vàng, bậc cao mua bằng Kim cương (đường tắt – mọi món đều có thể cày miễn phí). Giá ×{GEAR.shopPriceMult} mỗi bậc; bậc cao cần cấp người chơi tối thiểu.</p>
      <Chips value={slot} onChange={setSlot} items={slotChips} />
      <Chips value={tier} onChange={setTier} items={TIER_CHIPS} />
      <div className="card list">{list.map((o) => <OfferRow key={o.id} o={o} />)}{list.length === 0 && <div className="muted">Không có món phù hợp.</div>}</div>
    </>
  );
}

/** Thời trang theo bậc: chỉ hào quang, dấu chân, hiệu ứng hạ gục/đánh – KHÔNG có chỉ số. Lọc theo nhân vật & bậc, xem trước trước khi mua. */
function OutfitShelf() {
  const g = useGame((s) => s);
  const act = useActions();
  const lock = featureLockError(g, 'outfits');
  const [tier, setTier] = useState<WeaponTier | 'all'>('all');
  const [prev, setPrev] = useState('');
  const list = OUTFITS.filter((o) => tier === 'all' || o.tier === tier);
  const pv = OUTFITS.find((o) => o.id === prev);
  return (
    <>
      <h2 className="section">✨ Thời trang</h2>
      <p className="muted small">Chỉ thẩm mỹ: hào quang, dấu chân, hiệu ứng hạ gục & đòn đánh. Không tăng chỉ số. Giá ×3 mỗi bậc; bậc thấp mua bằng Vàng, bậc cao bằng Kim cương.</p>
      <Chips value={tier} onChange={setTier} items={TIER_CHIPS} />
      {pv && (
        <div className="card row" style={{ gap: 12, alignItems: 'center' }}>
          <div style={{ width: 120, flexShrink: 0 }}><Character3D characterId={pv.char ?? g.equippedCharacter} outfitId={pv.id} frameId={g.cosmetics.equipped.frame} height={170} /></div>
          <div className="grow"><b>{pv.icon} {pv.name}</b><div className="muted small">{pv.desc}</div></div>
          <button className="btn sm ghost" onClick={() => setPrev('')}>Đóng</button>
        </div>
      )}
      <div className="card list">
        {list.map((o) => {
          const owned = g.ownedOutfits.includes(o.id), worn = g.equippedOutfit === o.id, { currency, price } = outfitCost(o.id), need = outfitMinLevel(o.id);
          const short = playerLevel(g) < need ? `🔒 Cấp ${need}` : lock;
          return (
            <div className="item" key={o.id}>
              <Avatar characterId={o.char ?? g.equippedCharacter} outfitId={o.id} size={48} />
              <div className="grow"><b>{o.icon} {o.name}</b> <span className="badge" style={{ color: TIERS[o.tier].color }}>{TIERS[o.tier].label}</span>{worn && <span className="muted"> · đang mặc</span>}<div className="muted small">{o.char ? `Thiết kế cho ${getCharacter(o.char)?.name}` : 'Dùng chung'} · {o.desc}</div></div>
              <button className="btn sm ghost" onClick={() => setPrev(prev === o.id ? '' : o.id)}>👁</button>
              {owned ? (
                <button className="btn sm primary" onClick={() => act.equipOutfit(worn ? '' : o.id)}>{worn ? 'Cởi' : 'Mặc'}</button>
              ) : short ? (
                <span className="badge muted">{short}</span>
              ) : (
                <button className={`btn sm ${currency === 'gold' ? 'gold' : 'gem'}`} disabled={(currency === 'gold' ? g.gold : g.gems) < price} onClick={() => act.buyOutfit(o.id)}><Money kind={currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} /></button>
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
  const [tab, setTab] = useState<'gold' | 'gems' | 'gear' | 'decor' | 'ads'>('gold');
  return (
    <>
      <div className="seg">
        <button className={tab === 'gold' ? 'on' : ''} onClick={() => setTab('gold')}><Icon name="gold" size={15} /> Vàng</button>
        <button className={tab === 'gems' ? 'on' : ''} onClick={() => setTab('gems')}><Icon name="gem" size={15} /> Kim cương</button>
        <button className={tab === 'gear' ? 'on' : ''} onClick={() => setTab('gear')}>⚔️ Trang bị</button>
        <button className={tab === 'decor' ? 'on' : ''} onClick={() => setTab('decor')}>🎨 Trang trí</button>
        <button className={tab === 'ads' ? 'on' : ''} onClick={() => setTab('ads')}>🎁 Rương</button>
      </div>
      {tab === 'ads' ? (
        <AdsTab />
      ) : tab === 'gear' ? (
        <GearShop />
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
