import { RESOURCES } from '@/data/resources';
import { OUTFITS, getCharacter, outfitCost, outfitMinLevel } from '@/data/characters';
import { featureLockError, playerLevel } from '@/systems/progress';
import { GEAR, TIERS, TIER_ORDER } from '@/core/balance';
import type { GearSlot, WeaponTier } from '@/core/types';
import { useEffect, useState } from 'react';
import { COSMETIC_PRICE } from '@/core/balance';
import { byKind, priceOf, type Cosmetic } from '@/data/cosmetics';
import { Avatar } from '../components/Avatar';
import { Character3D } from '../components/Character3D';
import { AD_DEFS, FEATURED_OFFERS, FREE_CHEST, GEAR_OFFERS, GEM_OFFERS, GOLD_OFFERS, type ShopOffer } from '@/data/shop';
import { CHESTS, IDLE_BOOST } from '@/core/balance';
import { GEM_PACKS } from '@/data/topup';
import { RAIDS, type RaidKind } from '@/data/raids';
import { POI_KIND } from '@/data/worldMap';
import { chestOdds, pityLeft } from '@/systems/chests';
import { idleBoostLeft } from '@/systems/idle';
import { limitLeft } from '@/systems/economy';
import { useUiStore } from '@/store/uiStore';
import { Modal } from '../components/Modal';
import { fmtDur } from '../format';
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

function OfferCard({ o, onPreview }: { o: ShopOffer; onPreview?: () => void }) {
  const g = useGame((s) => s);
  const act = useActions();
  const price = o.currency === 'gems' ? gemOfferPrice(g, o) : o.price;
  const left = limitLeft(g, o);
  const can = left > 0 && (o.currency === 'gold' ? g.gold : g.gems) >= price;
  const chest = o.reward.kind === 'chest' ? o.reward.chest : null;
  const money = <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />;
  return (
    <div className={`shop-card ${o.tag?.tone ?? ''}`} style={chest ? { borderColor: CHESTS[chest].color } : undefined}>
      {o.tag && <span className={`shop-tag ${o.tag.tone}`}>{o.tag.text}</span>}
      <div className="sc-ico" style={chest ? { filter: `drop-shadow(0 0 10px ${CHESTS[chest].color})` } : undefined}><Glyph g={o.icon} size={44} /></div>
      <b className="sc-name">{o.name}</b>
      <div className="muted small sc-desc">{o.desc}</div>
      {chest && <div className="small" style={{ color: 'var(--accent)' }}>🛡️ Bảo hiểm: chắc chắn đồ hiếm trong {pityLeft(g, chest)} lần mở</div>}
      {o.limit && <div className="muted small">{o.limit.per === 'once' ? (left > 0 ? 'Mua 1 lần duy nhất' : 'Đã mua') : `Còn ${left}/${o.limit.n} lượt hôm nay`}</div>}
      <div className="sc-foot">
        {onPreview && <button className="btn sm ghost" onClick={onPreview}>👁 Xem</button>}
        <button className={`btn sm grow ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => act.buy(o)}>
          {left <= 0 ? 'Hết lượt' : <>{o.was && <s className="was">{fmt(o.was)}</s>} {money}</>}
        </button>
      </div>
    </div>
  );
}

function ChestPreview({ o, onClose }: { o: ShopOffer; onClose: () => void }) {
  const g = useGame((s) => s);
  if (o.reward.kind !== 'chest') return null;
  const def = CHESTS[o.reward.chest];
  const odds = chestOdds(def.id);
  const bonus = [def.bonus.gold ? `🪙 ${def.bonus.gold}` : '', ...Object.entries(def.bonus.resources).map(([k, n]) => `${RESOURCES[k as keyof typeof RESOURCES].icon} ${n}`)].filter(Boolean).join('  ');
  return (
    <Modal title={`${def.icon} ${def.name}`} onClose={onClose}>
      <p className="muted small">Mỗi lần mở nhận 1 trang bị theo tỉ lệ dưới đây + quà kèm theo.</p>
      {odds.map((x) => (
        <div key={x.tier} className="odds-row">
          <span style={{ color: TIERS[x.tier].color, width: 92, fontWeight: 800 }}>{TIERS[x.tier].label}</span>
          <div className="odds-bar"><i style={{ width: `${x.pct}%`, background: TIERS[x.tier].color }} /></div>
          <b>{x.pct < 1 ? x.pct.toFixed(1) : Math.round(x.pct)}%</b>
        </div>
      ))}
      <div className="card" style={{ marginTop: 10 }}>🎁 Quà kèm mỗi lần: <b>{bonus}</b></div>
      {def.guarantee && <div className="card">🛡️ <b>Bảo hiểm mở rương:</b> sau {def.guarantee.every} lần mở không ra {TIERS[def.guarantee.tier].label} trở lên, lần thứ {def.guarantee.every} chắc chắn ra. Bạn còn <b>{pityLeft(g, def.id)}</b> lần mở tới mốc bảo hiểm.</div>}
      <button className="btn ghost block" onClick={onClose}>Đóng</button>
    </Modal>
  );
}

/** Vé & Thẻ của bạn: dùng vé càn quét ngay trong cửa hàng. */
function Inventory() {
  const g = useGame((s) => s);
  const act = useActions();
  const boost = idleBoostLeft(g);
  const cleared = (Object.keys(RAIDS) as RaidKind[]).filter((k) => (g.raidClears[k] ?? 0) > 0);
  return (
    <div className="card">
      <div className="row between"><b>🎒 Kho vé & thẻ</b><span className="chip">🎟️ {g.shop.sweep}</span></div>
      <div className="muted small" style={{ margin: '4px 0 8px' }}>⏱️ Thẻ Treo ×{IDLE_BOOST.mult}: {boost > 0 ? `đang chạy, còn ${fmtDur(boost)}` : 'chưa kích hoạt (mua là kích hoạt ngay)'}</div>
      {cleared.length === 0 ? <div className="muted small">Chinh phục một công trình (Bản đồ → Tiêu diệt Zombie) để dùng Vé càn quét.</div> : (
        <div className="chips">{cleared.map((k) => <button key={k} className="btn sm" disabled={g.shop.sweep < 1} onClick={() => act.sweep(k)}>{POI_KIND[k].icon} Càn quét {POI_KIND[k].label}</button>)}</div>
      )}
    </div>
  );
}

function DealsTab() {
  const g = useGame((s) => s);
  const [prev, setPrev] = useState<ShopOffer | null>(null);
  const setTopup = useUiStore((s) => s.setTopupOpen);
  const chests = FEATURED_OFFERS.filter((o) => o.reward.kind === 'chest'), packs = FEATURED_OFFERS.filter((o) => o.reward.kind !== 'chest');
  return (
    <>
      <div className="deal-banner" onClick={() => setTopup(true)}>
        <div><b>💎 Nạp Kim cương – ×2 lần nạp đầu!</b><div className="small">Mỗi gói nhận gấp đôi ở lần mua đầu tiên{GEM_PACKS.every((p) => (g.iap.firstBuy ?? []).includes(p.id)) ? ' (đã nhận hết)' : ''}</div></div>
        <span className="shop-tag hot">Chạm để xem</span>
      </div>
      <Inventory />
      <h2 className="section">🎁 Rương trang bị</h2>
      <div className="shop-grid">{chests.map((o) => <OfferCard key={o.id} o={o} onPreview={() => setPrev(o)} />)}</div>
      <h2 className="section">🧰 Gói tiếp tế & tiện ích</h2>
      <div className="shop-grid">{packs.map((o) => <OfferCard key={o.id} o={o} />)}</div>
      {prev && <ChestPreview o={prev} onClose={() => setPrev(null)} />}
    </>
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
  const [tab, setTab] = useState<'deals' | 'gold' | 'gems' | 'gear' | 'decor' | 'ads'>('deals');
  return (
    <>
      <div className="seg">
        <button className={tab === 'deals' ? 'on' : ''} onClick={() => setTab('deals')}>🔥 Ưu đãi</button>
        <button className={tab === 'gold' ? 'on' : ''} onClick={() => setTab('gold')}><Icon name="gold" size={15} /> Vàng</button>
        <button className={tab === 'gems' ? 'on' : ''} onClick={() => setTab('gems')}><Icon name="gem" size={15} /> Kim cương</button>
        <button className={tab === 'gear' ? 'on' : ''} onClick={() => setTab('gear')}>⚔️ Trang bị</button>
        <button className={tab === 'decor' ? 'on' : ''} onClick={() => setTab('decor')}>🎨 Trang trí</button>
        <button className={tab === 'ads' ? 'on' : ''} onClick={() => setTab('ads')}>🎁 Rương</button>
      </div>
      {tab === 'deals' ? (
        <DealsTab />
      ) : tab === 'ads' ? (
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
