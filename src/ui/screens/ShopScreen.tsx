import { RESOURCES } from '@/data/resources';
import { CHARACTERS, OUTFITS, getCharacter, lookOf, outfitCost, outfitMinLevel } from '@/data/characters';
import { featureLockError, playerLevel } from '@/systems/progress';
import { GEAR, TIERS, TIER_ORDER } from '@/core/balance';
import type { GearSlot, WeaponTier } from '@/core/types';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { COSMETIC_PRICE, SHOP_ITEMS, type ShopItemDef } from '@/core/balance';
import { SHOP_SLOTS } from '@/game/base-layout';
import { hasResources } from '@/core/stateUtils';
import { byKind, priceOf, type Cosmetic } from '@/data/cosmetics';
import { Avatar, Portrait } from '../components/Avatar';
import { Character3D } from '../components/Character3D';
import { AD_DEFS, CHEST_SHOP, CHEST_TIER_WEIGHTS, FEATURED_OFFERS, FREE_CHEST, FREE_CHEST_KEYS, GEAR_OFFERS, GEM_OFFERS, GOLD_OFFERS, type ShopOffer } from '@/data/shop';
import { HEAVY_TRAIT, HEAVY_WEAPONS, getWeapon } from '@/data/weapons';
import { baseOf, frameOf } from '@/data/cosmetics';
import type { ChestId } from '@/core/balance';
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
import { ChestArt, GearIcon, Glyph, Icon, Money } from '../components/Icon';
import { gemOfferPrice } from '@/systems/energy';

type Ask = (name: string, price: ReactNode, run: () => void) => void;
const AskCtx = createContext<Ask>((_n, _p, run) => run());
const useAsk = () => useContext(AskCtx);

function OfferRow({ o }: { o: ShopOffer }) {
  const ask = useAsk();
  const gold = useGame((g) => g.gold);
  const gems = useGame((g) => g.gems);
  const owned = useGame((g) => (o.reward.kind === 'weapon' ? g.weapons[o.reward.weaponId] ?? 0 : 0));
  const act = useActions();
  const price = useGame((g) => (o.currency === 'gems' ? gemOfferPrice(g, o) : o.price));
  const lvl = useGame((g) => playerLevel(g));
  const lock = o.gear && lvl < o.gear.minLevel ? o.gear.minLevel : 0;
  const can = !lock && (o.currency === 'gold' ? gold : gems) >= price;
  const w = o.reward.kind === 'weapon' ? getWeapon(o.reward.weaponId) : null;
  const trait = w ? HEAVY_TRAIT[w.tpl] : undefined;
  return (
    <div className="item gear-row" style={w ? { borderLeft: `3px solid ${TIERS[w.tier].color}` } : undefined}>
      <div className="icon-lg">{w ? <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={44} /> : <Glyph g={o.icon} />}</div>
      <div className="grow">
        <b>{o.name}</b> {owned > 0 && <span className="muted">· có {owned}</span>}
        {trait && <span className="heavy-tag">💥 {trait}</span>}
        <div className="muted small">{o.desc}</div>
      </div>
      <button className={`btn sm ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => ask(o.name, <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />, () => act.buy(o))}>
        {lock ? `🔒 Cấp ${lock}` : <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />}
      </button>
    </div>
  );
}

function OfferCard({ o, onPreview }: { o: ShopOffer; onPreview?: () => void }) {
  const ask = useAsk();
  const [info, setInfo] = useState(false);
  const g = useGame((s) => s);
  const act = useActions();
  const price = o.currency === 'gems' ? gemOfferPrice(g, o) : o.price;
  const pctOff = o.was && o.was > price ? Math.round((1 - price / o.was) * 100) : 0;
  const left = limitLeft(g, o);
  const can = left > 0 && (o.keyCost ? g.shop.keys >= o.keyCost : (o.currency === 'gold' ? g.gold : g.gems) >= price);
  const chest = o.reward.kind === 'chest' ? o.reward.chest : null;
  const money = <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />;
  return (
    <div className={`shop-card ${o.tag?.tone ?? ''} ${o.currency}${chest ? ' chest' : ''}`} style={chest ? { borderColor: CHESTS[chest].color } : undefined}>
      {pctOff > 0 ? <span className="shop-tag save">-{pctOff}%</span> : o.tag && !/Tiết kiệm/.test(o.tag.text) && <span className={`shop-tag ${o.tag.tone}`}>{o.tag.text}</span>}
      <button className="sc-i" aria-label={`Chi tiết ${o.name}`} aria-expanded={info} onClick={() => setInfo((v) => !v)}>i</button>
      <div className="sc-ico" style={chest ? { filter: `drop-shadow(0 0 10px ${CHESTS[chest].color})` } : undefined}><Glyph g={o.icon} size={44} /></div>
      <b className="sc-name">{o.name}</b>
      {info && <div className="muted small sc-desc">{o.desc}{chest && <><br />🛡️ Bảo hiểm sau {pityLeft(g, chest)} lần mở</>}</div>}
      {o.limit && <span className="chip sc-lim">{o.limit.per === 'once' ? (left > 0 ? '1 lần' : 'Đã mua') : `${left}/${o.limit.n} hôm nay`}</span>}
      <div className="sc-foot">
        {onPreview && <button className="btn sm ghost" onClick={onPreview}>👁 Xem</button>}
        <button className={`btn sm grow ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => ask(o.name, o.keyCost ? <>🗝️ {o.keyCost}</> : money, () => act.buy(o))}>
          {left <= 0 ? 'Hết lượt' : o.keyCost ? <>🗝️ {o.keyCost}</> : <>{o.was && <s className="was">{fmt(o.was)}</s>} {money}</>}
        </button>
      </div>
    </div>
  );
}

/** Bảng tỉ lệ rơi + quà kèm + bảo hiểm của một rương. */
function OddsModal({ title, icon, odds, bonus, guarantee, pityNow, extra, onClose }: {
  title: string; icon: ReactNode; odds: { tier: WeaponTier; pct: number }[]; bonus?: string;
  guarantee?: { every: number; tier: WeaponTier }; pityNow?: number; extra?: ReactNode; onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="row" style={{ justifyContent: 'center', margin: '4px 0 8px' }}>{icon}</div>
      
      {odds.map((x) => (
        <div key={x.tier} className="odds-row">
          <span style={{ color: TIERS[x.tier].color, width: 92, fontWeight: 800 }}>{TIERS[x.tier].label}</span>
          <div className="odds-bar"><i style={{ width: `${x.pct}%`, background: TIERS[x.tier].color }} /></div>
          <b>{x.pct < 1 ? x.pct.toFixed(1) : Math.round(x.pct)}%</b>
        </div>
      ))}
      {extra}
      {bonus && <div className="card" style={{ marginTop: 10 }}>🎁 Quà kèm mỗi lần: <b>{bonus}</b></div>}
      {guarantee && <div className="card">🛡️ <b>Bảo hiểm:</b> sau {guarantee.every} lần mở không ra {TIERS[guarantee.tier].label} trở lên, lần thứ {guarantee.every} chắc chắn ra. Còn <b>{pityNow}</b> lần mở tới mốc bảo hiểm.</div>}
      <button className="btn ghost block" onClick={onClose}>Đóng</button>
    </Modal>
  );
}

function ChestOdds({ id, onClose }: { id: ChestId; onClose: () => void }) {
  const g = useGame((s) => s);
  const def = CHESTS[id];
  const bonus = [def.bonus.gold ? `🪙 ${def.bonus.gold}` : '', ...Object.entries(def.bonus.resources).map(([k, n]) => `${RESOURCES[k as keyof typeof RESOURCES].icon} ${n}`)].filter(Boolean).join('  ');
  const extra = def.heavyOnly ? (
    <div className="card" style={{ marginTop: 10 }}>
      <b>💥 Chỉ rơi súng hạng nặng:</b>
      {Array.from(new Set(HEAVY_WEAPONS.map((w) => w.tpl))).map((t) => { const w = HEAVY_WEAPONS.find((x) => x.tpl === t)!; return <div key={t} className="muted small" style={{ marginTop: 4 }}>• {w.name.replace(/ (Cũ|Quân Dụng|Chiến Thuật|Huyền Thoại|Thần Thoại)$/, '')} – {HEAVY_TRAIT[t]}</div>; })}
    </div>
  ) : undefined;
  return <OddsModal title={def.name} icon={<ChestArt color={def.color} size={72} open />} odds={chestOdds(id)} bonus={bonus} guarantee={def.guarantee} pityNow={pityLeft(g, id)} extra={extra} onClose={onClose} />;
}

function ChestPreview({ o, onClose }: { o: ShopOffer; onClose: () => void }) {
  return o.reward.kind === 'chest' ? <ChestOdds id={o.reward.chest} onClose={onClose} /> : null;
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
      <div className="muted small" style={{ margin: '4px 0 8px' }}>⏱️ Thẻ Treo ×{IDLE_BOOST.mult}: {boost > 0 ? `còn ${fmtDur(boost)}` : 'chưa bật'}</div>
      {cleared.length === 0 ? <div className="muted small">Chưa có công trình để càn quét</div> : (
        <div className="chips">{cleared.map((k) => <button key={k} className="btn sm" disabled={g.shop.sweep < 1} onClick={() => act.sweep(k)}>{POI_KIND[k].icon} Càn quét {POI_KIND[k].label}</button>)}</div>
      )}
    </div>
  );
}

/** Banner nổi xoay vòng giữa các gói đặc biệt, kèm nhân vật đang chọn. Giảm giá/đếm ngược chỉ hiện khi dữ liệu thật. */
function FeaturedBanner() {
  const g = useGame((s) => s);
  const act = useActions();
  const ask = useAsk();
  const slides = FEATURED_OFFERS.filter((o) => o.reward.kind === 'bundle').slice(0, 3);
  const [i, setI] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => { setNow(Date.now()); setI((v) => v + 1); }, 6000);
    return () => clearInterval(t);
  }, []);
  const o = slides[i % Math.max(1, slides.length)];
  if (!o) return null;
  const price = o.currency === 'gems' ? gemOfferPrice(g, o) : o.price;
  const left = limitLeft(g, o);
  const pct = o.was && o.was > price ? Math.round((1 - price / o.was) * 100) : 0;
  const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
  const ms = midnight.getTime() - now;
  const can = left > 0 && (o.currency === 'gold' ? g.gold : g.gems) >= price;
  const money = <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />;
  return (
    <div className="feat" key={o.id}>
      <div className="feat-txt">
        <div className="feat-tags">
          {pct > 0 && <span className="shop-tag save">-{pct}%</span>}
          {o.limit?.per === 'day' && left > 0 && <span className="chip">⏳ {Math.floor(ms / 3600_000)}g {Math.floor((ms % 3600_000) / 60_000)}p</span>}
        </div>
        <b className="feat-name">{o.icon} {o.name}</b>
        <button className={`btn ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={!can} onClick={() => ask(o.name, money, () => act.buy(o))}>
          {left <= 0 ? 'Đã mua' : <>{o.was && o.was > price && <s className="was">{fmt(o.was)}</s>} {money}</>}
        </button>
      </div>
      <div className="feat-hero"><Portrait pal={lookOf(g.equippedCharacter, g.equippedOutfit)} kind={g.equippedCharacter} outfitId={g.equippedOutfit} /></div>
      <div className="feat-dots">{slides.map((x, k) => <i key={x.id} className={k === i % slides.length ? 'on' : ''} />)}</div>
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
      <FeaturedBanner />
      <div className="deal-banner" onClick={() => setTopup(true)}>
        <b>💎 Nạp Kim cương{GEM_PACKS.every((p) => (g.iap.firstBuy ?? []).includes(p.id)) ? '' : ' · ×2 lần đầu'}</b>
        <span className="shop-tag hot">Xem</span>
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

/** Thẻ rương: hình rương + tên + bảo hiểm + nút mở. */
function ChestCard({ id, color, name, desc, pity, onOdds, children }: { id: ChestId | 'free'; color: string; name: string; desc: string; pity?: { have: number; every: number; tier: WeaponTier }; onOdds: () => void; children: ReactNode }) {
  return (
    <div className="chest-card" style={{ ['--cc' as string]: color }} data-chest={id}>
      <div className="cc-art"><ChestArt color={color} size={84} /></div>
      <b className="cc-name" style={{ color }}>{name}</b>
      <div className="muted small cc-desc">{desc}</div>
      {pity ? (
        <div className="pity" title="Bảo hiểm">
          <div className="pity-bar"><i style={{ width: `${Math.min(100, (pity.have / pity.every) * 100)}%`, background: color }} /></div>
          <span className="small">🛡️ {pity.have}/{pity.every} → chắc chắn {TIERS[pity.tier].label}+</span>
        </div>
      ) : <div className="pity"><span className="small muted">Không bảo hiểm</span></div>}
      <div className="cc-foot">
        <button className="btn sm ghost" onClick={onOdds}>📊 Tỉ lệ</button>
        {children}
      </div>
    </div>
  );
}

function ChestsTab() {
  const ask = useAsk();
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  const [odds, setOdds] = useState<ChestId | 'free' | null>(null);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const def = AD_DEFS.chest;
  const { left, waitMs } = chestStatus(g, now);
  const wait = Math.ceil(waitMs / 1000);
  const price = (o: ShopOffer) => gemOfferPrice(g, o);
  const pityOf = (id: ChestId) => { const d = CHESTS[id].guarantee!; return { have: Math.min(d.every, g.shop.pity[id] ?? 0), every: d.every, tier: d.tier }; };
  const buyBtn = (o: ShopOffer, label?: string) => {
    const p = price(o);
    return <button key={o.id} className={`btn sm grow ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={(o.currency === 'gold' ? g.gold : g.gems) < p} onClick={() => ask(`${CHESTS[o.reward.kind === 'chest' ? o.reward.chest : 'supply'].name}${label ? ` ${label}` : ''}`, <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(p)} />, () => act.buy(o))}>{label && <span>{label} </span>}{o.was && <s className="was">{fmt(o.was)}</s>} <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(p)} /></button>;
  };
  const total = Object.values(CHEST_TIER_WEIGHTS).reduce((a, b) => a + b, 0);
  const freeOdds = TIER_ORDER.filter((t) => CHEST_TIER_WEIGHTS[t] > 0).map((t) => ({ tier: t, pct: (CHEST_TIER_WEIGHTS[t] / total) * 100 }));
  const S = CHEST_SHOP;
  return (
    <>
      <div className="card row between" style={{ alignItems: 'center' }}>
        <div><b>🎁 Khu mở rương</b><div className="muted small">Xem quảng cáo nhận thưởng</div></div>
        <span className="chip" title="Chìa khóa mở Rương Quân Nhu">🗝️ {g.shop.keys}</span>
      </div>
      <div className="chest-grid">
        <ChestCard id="free" color="#7bd36b" name="Rương Sinh Tồn" desc={`${def.desc} · +${FREE_CHEST_KEYS} 🗝️ mỗi lần · còn ${left}/${FREE_CHEST.dailyLimit} lượt hôm nay`} onOdds={() => setOdds('free')}>
          <button className="btn ad sm grow" disabled={left <= 0 || wait > 0} onClick={() => void act.watchAd('chest')}>
            {left <= 0 ? 'Hết lượt' : wait > 0 ? `⏳ ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : '📺 Xem & mở'}
          </button>
        </ChestCard>
        <ChestCard id="supply" color={CHESTS.supply.color} name={CHESTS.supply.name} desc="Trang bị Thường → Huyền thoại kèm vàng, đạn, thuốc, phế liệu." pity={pityOf('supply')} onOdds={() => setOdds('supply')}>
          <button className="btn sm grow primary" disabled={g.shop.keys < 1} onClick={() => ask(CHESTS.supply.name, <>🗝️ 1</>, () => act.buy(S.supplyKey))}>🗝️ 1</button>
          {buyBtn(S.supplyGold)}
        </ChestCard>
        <ChestCard id="heavy" color={CHESTS.heavy.color} name={CHESTS.heavy.name} desc="Chỉ rơi súng hạng nặng: AR, Sniper, HMG, RPG, Plasma." pity={pityOf('heavy')} onOdds={() => setOdds('heavy')}>
          {buyBtn(S.heavy, '×1')}{buyBtn(S.heavy5, '×5')}
        </ChestCard>
        <ChestCard id="mythic" color={CHESTS.mythic.color} name={CHESTS.mythic.name} desc="Cơ hội ra Thần thoại cao nhất, kèm mảnh Thần thoại." pity={pityOf('mythic')} onOdds={() => setOdds('mythic')}>
          {buyBtn(S.mythic, '×1')}{buyBtn(S.mythic5, '×5')}
        </ChestCard>
      </div>
      {odds === 'free' && <OddsModal title="Rương Sinh Tồn" icon={<ChestArt color="#7bd36b" size={72} open />} odds={freeOdds} bonus="🔫 5 đạn · 💊 1 thuốc · 🟣 1 mảnh Sử thi · 🗝️ 1 chìa khóa" onClose={() => setOdds(null)} />}
      {odds && odds !== 'free' && <ChestOdds id={odds} onClose={() => setOdds(null)} />}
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

/** Thanh chọn bậc 5 ô đều nhau (chạm lại ô đang chọn để bỏ lọc). */
function TierBar({ value, onChange }: { value: WeaponTier | 'all'; onChange: (t: WeaponTier | 'all') => void }) {
  return (
    <div className="tier-bar">
      {TIER_ORDER.map((t) => (
        <button key={t} className={value === t ? 'on' : ''} style={{ ['--tc' as string]: TIERS[t].color }} onClick={() => onChange(value === t ? 'all' : t)}>
          <i /><span>{TIERS[t].label}</span>
        </button>
      ))}
    </div>
  );
}

type SlotFilter = GearSlot | 'all' | 'heavy';
const SLOT_ITEMS: { id: SlotFilter; label: string; icon: string }[] = [
  { id: 'all', label: 'Tất cả', icon: '🧰' }, { id: 'heavy', label: 'Hạng nặng', icon: '💥' },
  ...(['melee', 'ranged', 'sidearm', 'helmet', 'armor', 'boots', 'accessory', 'consumable'] as GearSlot[]).map((k) => ({ id: k, label: GEAR.slots[k].label, icon: GEAR.slots[k].icon })),
];

/** Cửa hàng trang bị: khung lọc gọn (loại dạng lưới + bậc 5 ô) ngay trên danh sách. Vàng cho bậc thấp, Kim cương (đường tắt) cho bậc cao. */
function GearShop() {
  const [slot, setSlot] = useState<SlotFilter>('all');
  const [tier, setTier] = useState<WeaponTier | 'all'>('all');
  const list = GEAR_OFFERS.filter((o) => {
    const w = getWeapon((o.reward as { weaponId: string }).weaponId);
    return (slot === 'all' || (slot === 'heavy' ? HEAVY_TRAIT[w.tpl] !== undefined : o.gear!.slot === slot)) && (tier === 'all' || o.gear!.tier === tier);
  });
  return (
    <>
      
      <div className="card gear-panel">
        <div className="gp-label">Bậc trang bị</div>
        <TierBar value={tier} onChange={setTier} />
        <div className="gp-label">Loại trang bị</div>
        <div className="slot-grid">
          {SLOT_ITEMS.map((x) => <button key={x.id} className={slot === x.id ? 'on' : ''} onClick={() => setSlot(x.id)}><span>{x.icon}</span>{x.label}</button>)}
        </div>
        <div className="gp-count muted small">{list.length} món</div>
        <div className="list">{list.map((o) => <OfferRow key={o.id} o={o} />)}{list.length === 0 && <div className="muted">Không có món phù hợp.</div>}</div>
      </div>
    </>
  );
}

const SHAPE_NAME = { dot: 'Bụi mờ', spark: 'Tia sáng', flake: 'Tinh thể', ring: 'Vòng năng lượng' } as const;

/** Thẻ trưng bày 2 cột: khung showcase + tên + nhãn + nút Xem thử + giá/Mặc. */
function ShowCard({ vis, glow, name, badge, sub, onPreview, action, worn }: { vis: ReactNode; glow?: string; name: string; badge?: ReactNode; sub?: ReactNode; onPreview?: () => void; action: ReactNode; worn?: boolean }) {
  return (
    <div className={`show-card${worn ? ' worn' : ''}`}>
      <div className="show-vis" style={glow ? { ['--aura' as string]: glow } : undefined}>{vis}{badge && <span className="show-badge">{badge}</span>}{worn && <span className="show-worn">Đang mặc</span>}</div>
      <b className="show-name">{name}</b>
      {sub && <div className="muted small show-sub">{sub}</div>}
      <div className="show-foot">
        {onPreview && <button className="btn sm ghost" onClick={onPreview}>👁 Xem thử</button>}
        {action}
      </div>
    </div>
  );
}

/** Thời trang theo bậc: chỉ hào quang, dấu chân, hiệu ứng hạ gục/đánh – KHÔNG có chỉ số. Lọc theo nhân vật & bậc, xem thử trước khi mua. */
function OutfitShelf() {
  const ask = useAsk();
  const g = useGame((s) => s);
  const act = useActions();
  const lock = featureLockError(g, 'outfits');
  const [tier, setTier] = useState<WeaponTier | 'all'>('all');
  const [who, setWho] = useState<string>('all');
  const [prev, setPrev] = useState('');
  const list = OUTFITS.filter((o) => (tier === 'all' || o.tier === tier) && (who === 'all' || !o.char || o.char === who));
  const pv = OUTFITS.find((o) => o.id === prev);
  const chars = [{ id: 'all', label: 'Mọi nhân vật' }, ...CHARACTERS.map((c) => ({ id: c.id, label: `${c.icon} ${c.name}` }))];
  return (
    <>
      <h2 className="section">✨ Thời trang</h2>
      
      <div className="card gear-panel">
        <div className="gp-label">Bậc</div>
        <TierBar value={tier} onChange={setTier} />
        <div className="gp-label">Nhân vật</div>
        <Chips value={who} onChange={setWho} items={chars} />
      </div>
      <div className="show-grid">
        {list.map((o) => {
          const owned = g.ownedOutfits.includes(o.id), worn = g.equippedOutfit === o.id, { currency, price } = outfitCost(o.id), need = outfitMinLevel(o.id);
          const short = playerLevel(g) < need ? `🔒 Cấp ${need}` : lock;
          const cid = o.char ?? g.equippedCharacter;
          return (
            <ShowCard key={o.id} worn={worn} glow={`rgba(${o.fx.aura},.75)`}
              vis={<Portrait pal={lookOf(cid, o.id)} kind={cid} tierColor={TIERS[o.tier].color} outfitId={o.id} />}
              badge={<span style={{ color: TIERS[o.tier].color }}>{TIERS[o.tier].label}</span>}
              name={`${o.icon} ${o.name}`}
              sub={<>✨ Hào quang · 👣 {SHAPE_NAME[o.fx.shape]}<br />{o.char ? `Dành cho ${getCharacter(o.char)?.name}` : 'Dùng chung'}</>}
              onPreview={() => setPrev(o.id)}
              action={owned ? (
                <button className="btn sm primary grow" onClick={() => act.equipOutfit(worn ? '' : o.id)}>{worn ? 'Cởi' : 'Mặc'}</button>
              ) : short ? (
                <span className="badge muted grow" style={{ textAlign: 'center' }}>{short}</span>
              ) : (
                <button className={`btn sm grow ${currency === 'gold' ? 'gold' : 'gem'}`} disabled={(currency === 'gold' ? g.gold : g.gems) < price} onClick={() => ask(o.name, <Money kind={currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} />, () => act.buyOutfit(o.id))}><Money kind={currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} /></button>
              )} />
          );
        })}
        {list.length === 0 && <div className="muted">Không có bộ phù hợp.</div>}
      </div>
      {pv && (
        <Modal title={`${pv.icon} ${pv.name}`} onClose={() => setPrev('')}>
          <div style={{ width: 160, margin: '0 auto' }}><Character3D characterId={pv.char ?? g.equippedCharacter} outfitId={pv.id} frameId={g.cosmetics.equipped.frame} height={200} /></div>
          <p className="muted small">{pv.desc}</p>
          <button className="btn ghost block" onClick={() => setPrev('')}>Đóng</button>
        </Modal>
      )}
    </>
  );
}

function DecorTab() {
  const ask = useAsk();
  const g = useGame((s) => s);
  const act = useActions();
  const eq = g.cosmetics.equipped;
  const [prev, setPrev] = useState<Cosmetic | null>(null);
  const card = (c: Cosmetic) => {
    const owned = g.cosmetics.owned.includes(c.id);
    const price = priceOf(c.id);
    const worn = eq[c.kind] === c.id;
    let vis: ReactNode;
    if (c.kind === 'frame') vis = <div className="show-ava"><Avatar frameId={c.id} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={92} /></div>;
    else { const b = baseOf(c.id); vis = <div className="show-base" style={{ background: `linear-gradient(${b.sky0}, ${b.sky1} 55%, ${b.ground0} 55%, ${b.ground1})` }}><span className="sb-tent" style={{ filter: `drop-shadow(0 0 10px rgba(${b.glow},.9))` }}>{c.icon}</span><i style={{ background: b.fence }} /><i style={{ background: b.fenceTop }} /></div>; }
    const fr = c.kind === 'frame' ? frameOf(c.id) : null;
    return (
      <ShowCard key={c.id} worn={worn} glow={fr && fr.glow !== 'transparent' ? fr.glow : undefined} vis={vis}
        name={`${c.icon} ${c.name}`}
        sub={c.kind === 'frame' ? 'Viền avatar hiện ở BXH & hồ sơ' : 'Giao diện căn cứ'}
        onPreview={() => setPrev(c)}
        action={owned ? (
          <button className="btn sm primary grow" disabled={worn} onClick={() => act.equipCosmetic(c.id)}>{worn ? 'Đang mặc' : 'Mặc'}</button>
        ) : !(c.id in COSMETIC_PRICE) ? (
          <span className="badge muted grow" style={{ textAlign: 'center' }}>🚩 Phần thưởng tuần</span>
        ) : (
          <button className="btn sm gem grow" disabled={g.gems < price} onClick={() => ask(c.name, <Money kind="gem" value={fmt(price)} />, () => act.buyCosmetic(c.id))}><Money kind="gem" value={fmt(price)} /></button>
        )} />
    );
  };
  return (
    <>
      
      <OutfitShelf />
      {([['base', 'Skin căn cứ'], ['frame', 'Khung avatar']] as const).map(([k, title]) => (
        <div key={k}>
          <h2 className="section">{title}</h2>
          <div className="show-grid">{byKind(k).map(card)}</div>
        </div>
      ))}
      {prev && (
        <Modal title={`${prev.icon} ${prev.name}`} onClose={() => setPrev(null)}>
          {prev.kind === 'frame'
            ? <div className="row" style={{ justifyContent: 'center', padding: 12 }}><Avatar frameId={prev.id} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={120} /></div>
            : <div className="show-base big" style={{ background: `linear-gradient(${baseOf(prev.id).sky0}, ${baseOf(prev.id).sky1} 55%, ${baseOf(prev.id).ground0} 55%, ${baseOf(prev.id).ground1})` }}><span className="sb-tent">{prev.icon}</span><i style={{ background: baseOf(prev.id).fence }} /><i style={{ background: baseOf(prev.id).fenceTop }} /></div>}
          <button className="btn ghost block" onClick={() => setPrev(null)}>Đóng</button>
        </Modal>
      )}
    </>
  );
}

/** Tab Xây dựng / Trang trí: lưới thẻ 2 cột, mua 1 lần (1/1), đặt vào ô cố định trong căn cứ. Chỉ thẩm mỹ. */
function BaseItemsTab({ kind }: { kind: ShopItemDef['kind'] }) {
  const ask = useAsk();
  const g = useGame((s) => s);
  const act = useActions();
  const list = SHOP_ITEMS.filter((i) => i.kind === kind && SHOP_SLOTS[i.id]);
  return (
    <>
      <div className="muted small" style={{ marginBottom: 8 }}>{kind === 'build' ? 'Công trình phụ chỉ để làm đẹp căn cứ, không đổi chỉ số.' : 'Đồ trang trí chỉ thẩm mỹ, không đổi chỉ số.'} Mỗi món mua 1 lần.</div>
      <div className="show-grid">
        {list.map((i) => {
          const owned = g.shopItems.owned.includes(i.id), placed = g.shopItems.placed.includes(i.id);
          const can = g.gold >= i.gold && hasResources(g.resources, i.res);
          const cost = <span className="cost-line"><Money kind="gold" value={fmt(i.gold)} />{Object.entries(i.res).map(([k, n]) => <span key={k}> {RESOURCES[k as keyof typeof RESOURCES].icon}{n}</span>)}</span>;
          return (
            <ShowCard key={i.id} worn={placed}
              vis={<span style={{ fontSize: 52 }}>{i.icon}</span>}
              name={i.name}
              sub={<>{i.desc}<br />{owned ? '1/1' : '0/1'} · {owned ? 'Đã sở hữu' : 'Chưa sở hữu'}</>}
              action={owned ? (
                <button className="btn sm primary grow" onClick={() => act.placeShopItem(i.id, !placed)}>{placed ? 'Cất đi' : 'Đặt vào căn cứ'}</button>
              ) : (
                <button className="btn sm gold grow" disabled={!can} onClick={() => ask(i.name, cost, () => act.buyShopItem(i.id))}>{cost}</button>
              )} />
          );
        })}
      </div>
    </>
  );
}

const SHOP_CSS = `.seg{max-width:100%}.shop-card,.show-card,.card,.item{min-width:0;max-width:100%;overflow-wrap:anywhere}.shop-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.sc-foot,.show-foot{flex-wrap:wrap;min-width:0}.show-foot .btn,.sc-foot .btn{min-width:0;white-space:normal}.cost-line{display:inline-flex;flex-wrap:wrap;gap:2px 4px;justify-content:center;font-size:12px}.chest-grid,.list{min-width:0}.modal{max-width:100%}`;

function OfferGrid({ offers }: { offers: ShopOffer[] }) {
  const [prev, setPrev] = useState<ShopOffer | null>(null);
  return (
    <>
      <div className="shop-grid two">{offers.map((o) => <OfferCard key={o.id} o={o} onPreview={o.reward.kind === 'chest' ? () => setPrev(o) : undefined} />)}</div>
      {prev && <ChestPreview o={prev} onClose={() => setPrev(null)} />}
    </>
  );
}

export function ShopScreen() {
  const [tab, setTab] = useState<'deals' | 'gold' | 'gems' | 'gear' | 'build' | 'decor' | 'ads'>('deals');
  const [pend, setPend] = useState<{ name: string; price: ReactNode; run: () => void } | null>(null);
  return (
    <AskCtx.Provider value={(name, price, run) => setPend({ name, price, run })}>
      <style>{SHOP_CSS}</style>
      {pend && (
        <Modal title="Xác nhận mua" onClose={() => setPend(null)}>
          <p className="buy-ask"><b>{pend.name}</b></p>
          <p className="buy-ask">{pend.price}</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn ghost grow" onClick={() => setPend(null)}>Hủy</button>
            <button className="btn primary grow" onClick={() => { const r = pend.run; setPend(null); r(); }}>Mua</button>
          </div>
        </Modal>
      )}
      <div className="seg">
        <button className={tab === 'deals' ? 'on' : ''} onClick={() => setTab('deals')}>🔥 Ưu đãi</button>
        <button className={tab === 'gold' ? 'on' : ''} onClick={() => setTab('gold')}><Icon name="gold" size={15} /> Vàng</button>
        <button className={tab === 'gems' ? 'on' : ''} onClick={() => setTab('gems')}><Icon name="gem" size={15} /> Kim cương</button>
        <button className={tab === 'gear' ? 'on' : ''} onClick={() => setTab('gear')}>⚔️ Trang bị</button>
        <button className={tab === 'build' ? 'on' : ''} onClick={() => setTab('build')}>🏗️ Xây dựng</button>
        <button className={tab === 'decor' ? 'on' : ''} onClick={() => setTab('decor')}>🎨 Trang trí</button>
        <button className={tab === 'ads' ? 'on' : ''} onClick={() => setTab('ads')}>🎁 Rương</button>
      </div>
      {tab === 'deals' ? (
        <DealsTab />
      ) : tab === 'ads' ? (
        <ChestsTab />
      ) : tab === 'gear' ? (
        <GearShop />
      ) : tab === 'build' ? (
        <BaseItemsTab kind="build" />
      ) : tab === 'decor' ? (
        <><BaseItemsTab kind="decor" /><DecorTab /></>
      ) : (
        <OfferGrid offers={tab === 'gold' ? GOLD_OFFERS : GEM_OFFERS} />
      )}
    </AskCtx.Provider>
  );
}
