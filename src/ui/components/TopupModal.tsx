import { COIN_PACKS, GEM_PACKS, STARTER_PACK } from '@/data/topup';
import { paymentService } from '@/services';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { resourceLine, fmt, fmtVnd } from '../format';
import { Icon, Money } from './Icon';
import { Modal } from './Modal';

/**
 * Cửa hàng nạp. Giá VND chỉ để hiển thị. Bản chính: nút "Sắp ra mắt" (chưa có thanh toán thật).
 * Chỉ khi DEV_PURCHASES bật mới có giao dịch thử, gắn nhãn TEST. Không có nút cộng kim cương miễn phí ở production.
 */
export function TopupModal() {
  const open = useUiStore((s) => s.topupOpen);
  const close = useUiStore((s) => s.setTopupOpen);
  const g = useGame((s) => s);
  const act = useActions();
  if (!open) return null;
  const live = paymentService.available;
  const btn = (id: string, label: string, disabled = false) => (
    <button className={`btn sm ${live ? 'primary' : ''}`} disabled={!live || disabled} onClick={() => void act.purchase(id)}>
      {live ? label : 'Sắp ra mắt'}{live && paymentService.test && <span className="badge" style={{ marginLeft: 6, color: 'var(--warn)' }}>TEST</span>}
    </button>
  );
  return (
    <Modal title="Cửa hàng nạp" onClose={() => close(false)}>
      <p className="muted small">
        {live ? '⚠️ Chế độ DEV: giao dịch thử, không thu tiền thật.' : 'Thanh toán thật sắp ra mắt.'} Không có vật phẩm độc quyền: mọi trang bị đều kiếm được miễn phí, kim cương giúp nhanh hơn.
      </p>

      <h2 className="section">🎁 Gói khởi đầu (mua một lần)</h2>
      <div className="card list">
        <div className="item">
          <div className="icon-lg">{STARTER_PACK.icon}</div>
          <div className="grow"><b>{STARTER_PACK.name}</b> {g.iap.starter && <span className="badge muted">Đã mua</span>}
            <div className="muted small"><Money kind="gem" value={STARTER_PACK.gems} size={14} /> · <Money kind="gold" value={fmt(STARTER_PACK.gold)} size={14} /> · {resourceLine(STARTER_PACK.items)}</div></div>
          {btn(STARTER_PACK.id, fmtVnd(STARTER_PACK.vnd), g.iap.starter)}
        </div>
      </div>

      <h2 className="section"><Icon name="gem" size={18} /> Gói kim cương</h2>
      <div className="card list">
        {GEM_PACKS.map((p) => (
          <div className="item" key={p.id}>
            <div className="icon-lg"><Icon name="gem" size={30} /></div>
            <div className="grow"><b>{p.name}</b> {!(g.iap.firstBuy ?? []).includes(p.id) && <span className="shop-tag hot">×2 lần đầu</span>}<div className="muted small"><Money kind="gem" value={p.gems} size={14} />{p.bonus > 0 && <> <span style={{ color: 'var(--ok)' }}>+{p.bonus} tặng</span></>}</div></div>
            {btn(p.id, fmtVnd(p.vnd))}
          </div>
        ))}
      </div>

      <h2 className="section"><Icon name="gold" size={18} /> Gói vàng (mua bằng kim cương)</h2>
      <div className="card list">
        {COIN_PACKS.map((o) => (
          <div className="item" key={o.id}>
            <div className="icon-lg"><Icon name="gold" size={30} /></div>
            <div className="grow"><b>{o.name}</b><div className="muted small">{o.desc}</div></div>
            <button className="btn gem sm" disabled={g.gems < o.price} onClick={() => act.buy(o)}><Money kind="gem" value={fmt(o.price)} /></button>
          </div>
        ))}
      </div>
      <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => close(false)}>Đóng</button>
    </Modal>
  );
}
