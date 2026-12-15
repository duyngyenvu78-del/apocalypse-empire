import { useEffect, useState } from 'react';
import { BALANCE, ENERGY_SHOP } from '@/core/balance';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { energyShopInfo, regenStepMs, secToNextEnergy } from '@/systems/energy';
import { secToNextDay } from '@/systems/clock';
import { fmtDur } from '../format';
import { Icon, Money } from './Icon';
import { Modal } from './Modal';

/** Bảng "+" cạnh ⚡: xem quảng cáo / dùng vàng (giá tăng dần) / dùng kim cương. Có trần tối đa, lượt reset 00:00 giờ VN. */
export function EnergyModal() {
  const open = useUiStore((s) => s.energyOpen);
  const close = useUiStore((s) => s.setEnergyOpen);
  const openTopup = useUiStore((s) => s.setTopupOpen);
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!open) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [open]);
  if (!open) return null;
  const i = energyShopInfo(g, now), next = secToNextEnergy(g, now), wait = Math.ceil(i.ad.waitMs / 1000);
  const gemPrice = i.gems.price;
  return (
    <Modal title="Thêm năng lượng" onClose={() => close(false)}>
      <p className="muted small">
        Hiện có <b>{g.energy}</b>/{ENERGY_SHOP.cap} (trần mua). Tự hồi +1 mỗi {Math.round(regenStepMs(g) / 1000)}s (Nhà ở càng cao càng nhanh) tới {BALANCE.energy.max}, kể cả khi thoát game{next !== null ? ` · kế tiếp sau ${fmtDur(next * 1000)}` : ''}.
        Lượt mua reset 00:00 giờ VN (còn {fmtDur(secToNextDay(now) * 1000)}).
      </p>
      {i.atCap && <p className="badge" style={{ color: 'var(--warn)' }}>Đã đạt trần</p>}
      <div className="card list">
        <div className="item">
          <div className="icon-lg">📺</div>
          <div className="grow"><b>Xem quảng cáo +{i.ad.amount} ⚡</b><div className="muted small">Còn {i.ad.left}/{ENERGY_SHOP.ad.dailyLimit} lượt · hồi chiêu {Math.round(ENERGY_SHOP.ad.cooldownMs / 60000)} phút</div></div>
          <button className="btn ad sm" disabled={i.atCap || i.ad.left <= 0 || wait > 0} onClick={() => void act.buyEnergy('ad')}>
            {i.ad.left <= 0 ? 'Hết lượt' : wait > 0 ? `⏳ ${fmtDur(wait * 1000)}` : '📺 Xem'}
          </button>
        </div>
        <div className="item">
          <div className="icon-lg"><Icon name="gold" size={30} /></div>
          <div className="grow"><b>Dùng vàng +{i.gold.amount} ⚡</b><div className="muted small">Còn {i.gold.left}/{ENERGY_SHOP.gold.dailyLimit} lượt · giá tăng dần mỗi lần mua trong ngày</div></div>
          <button className="btn gold sm" disabled={i.atCap || i.gold.left <= 0 || g.gold < i.gold.price} onClick={() => void act.buyEnergy('gold')}>{i.gold.left <= 0 ? 'Hết lượt' : <Money kind="gold" value={i.gold.price} />}</button>
        </div>
        <div className="item">
          <div className="icon-lg"><Icon name="gem" size={30} /></div>
          <div className="grow"><b>Dùng kim cương +{i.gems.amount} ⚡</b><div className="muted small">Còn {i.gems.left}/{ENERGY_SHOP.gems.dailyLimit} lượt · giá tăng dần mỗi lần mua trong ngày</div></div>
          <button className="btn gem sm" disabled={i.atCap || i.gems.left <= 0 || g.gems < gemPrice} onClick={() => void act.buyEnergy('gems')}>{i.gems.left <= 0 ? 'Hết lượt' : <Money kind="gem" value={gemPrice} />}</button>
        </div>
      </div>
      <div className="col" style={{ gap: 8, marginTop: 10 }}>
        {g.gems < gemPrice && <button className="btn block" onClick={() => { close(false); openTopup(true); }}><Icon name="gem" size={16} /> Nạp thêm kim cương</button>}
        <button className="btn ghost block" onClick={() => close(false)}>Đóng</button>
      </div>
    </Modal>
  );
}
