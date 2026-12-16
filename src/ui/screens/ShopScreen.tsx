import { RESOURCES } from '@/data/resources';
import { CHARACTERS, OUTFITS, getCharacter, lookOf, outfitCost, outfitMinLevel } from '@/data/characters';
import { featureLockError, playerLevel } from '@/systems/progress';
import { GEAR, TIERS, TIER_ORDER } from '@/core/balance';
import type { GearSlot, WeaponTier } from '@/core/types';
import { useEffect, useState, type ReactNode } from 'react';
import { COSMETIC_PRICE } from '@/core/balance';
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

function OfferRow({ o }: { o: ShopOffer }) {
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
  const can = left > 0 && (o.keyCost ? g.shop.keys >= o.keyCost : (o.currency === 'gold' ? g.gold : g.gems) >= price);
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
      <p className="muted small">Mỗi lần mở nhận 1 trang bị theo tỉ lệ dưới đây{bonus ? ' + quà kèm theo' : ''}.</p>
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
    return <button key={o.id} className={`btn sm grow ${o.currency === 'gold' ? 'gold' : 'gem'}`} disabled={(o.currency === 'gold' ? g.gold : g.gems) < p} onClick={() => act.buy(o)}>{label && <span>{label} </span>}{o.was && <s className="was">{fmt(o.was)}</s>} <Money kind={o.currency === 'gold' ? 'gold' : 'gem'} value={fmt(p)} /></button>;
  };
  const total = Object.values(CHEST_TIER_WEIGHTS).reduce((a, b) => a + b, 0);
  const freeOdds = TIER_ORDER.filter((t) => CHEST_TIER_WEIGHTS[t] > 0).map((t) => ({ tier: t, pct: (CHEST_TIER_WEIGHTS[t] / total) * 100 }));
  const S = CHEST_SHOP;
  return (
    <>
      <div className="card row between" style={{ alignItems: 'center' }}>
        <div><b>🎁 Khu mở rương</b><div className="muted small">Quảng cáo đang ở chế độ mô phỏng (xem đủ 3 giây mới nhận thưởng).</div></div>
        <span className="chip" title="Chìa khóa mở Rương Quân Nhu">🗝️ {g.shop.keys}</span>
      </div>
      <div className="chest-grid">
        <ChestCard id="free" color="#7bd36b" name="Rương Sinh Tồn" desc={`${def.desc} · +${FREE_CHEST_KEYS} 🗝️ mỗi lần · còn ${left}/${FREE_CHEST.dailyLimit} lượt hôm nay`} onOdds={() => setOdds('free')}>
          <button className="btn ad sm grow" disabled={left <= 0 || wait > 0} onClick={() => void act.watchAd('chest')}>
            {left <= 0 ? 'Hết lượt' : wait > 0 ? `⏳ ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')}` : '📺 Xem & mở'}
          </button>
        </ChestCard>
        <ChestCard id="supply" color={CHESTS.supply.color} name={CHESTS.supply.name} desc="Trang bị Thường → Huyền thoại kèm vàng, đạn, thuốc, phế liệu." pity={pityOf('supply')} onOdds={() => setOdds('supply')}>
          <button className="btn sm grow primary" disabled={g.shop.keys < 1} onClick={() => act.buy(S.supplyKey)}>🗝️ 1</button>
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
      <p className="muted small">Bậc Thường/Hiếm mua bằng Vàng, bậc cao mua bằng Kim cương (đường tắt – mọi món đều cày miễn phí được). Giá ×{GEAR.shopPriceMult} mỗi bậc; súng hạng nặng cần cấp cao hơn 3 cấp.</p>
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
      <p className="muted small">Chỉ thẩm mỹ: hào quang, dấu chân, hiệu ứng hạ gục & đòn đánh. Không tăng chỉ số. Giá ×3 mỗi bậc; bậc thấp mua bằng Vàng, bậc cao bằng Kim cương.</p>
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
              vis={<Portrait pal={lookOf(cid, o.id)} kind={cid} tierColor={TIERS[o.tier].color} />}
              badge={<span style={{ color: TIERS[o.tier].color }}>{TIERS[o.tier].label}</span>}
              name={`${o.icon} ${o.name}`}
              sub={<>✨ Hào quang · 👣 {SHAPE_NAME[o.fx.shape]}<br />{o.char ? `Dành cho ${getCharacter(o.char)?.name}` : 'Dùng chung'}</>}
              onPreview={() => setPrev(o.id)}
              action={owned ? (
                <button className="btn sm primary grow" onClick={() => act.equipOutfit(worn ? '' : o.id)}>{worn ? 'Cởi' : 'Mặc'}</button>
              ) : short ? (
                <span className="badge muted grow" style={{ textAlign: 'center' }}>{short}</span>
              ) : (
                <button className={`btn sm grow ${currency === 'gold' ? 'gold' : 'gem'}`} disabled={(currency === 'gold' ? g.gold : g.gems) < price} onClick={() => act.buyOutfit(o.id)}><Money kind={currency === 'gold' ? 'gold' : 'gem'} value={fmt(price)} /></button>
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
          <button className="btn sm gem grow" disabled={g.gems < price} onClick={() => act.buyCosmetic(c.id)}><Money kind="gem" value={fmt(price)} /></button>
        )} />
    );
  };
  return (
    <>
      <p className="muted">Thuần thẩm mỹ – không tăng sức mạnh. Hiển thị ở căn cứ, hồ sơ và bảng xếp hạng.</p>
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
        <ChestsTab />
      ) : tab === 'gear' ? (
        <GearShop />
      ) : tab === 'decor' ? (
        <DecorTab />
      ) : (
        <OfferGrid offers={tab === 'gold' ? GOLD_OFFERS : GEM_OFFERS} />
      )}
    </>
  );
}
