import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

/** Thành phần dùng chung của "Dark Ember". Chỉ là lớp mỏng trên class trong global.css (chưa áp dụng vào từng màn). */
const cx = (...p: (string | false | undefined)[]) => p.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; block?: boolean; icon?: boolean }
export function Button({ variant = 'secondary', block, icon, className, type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={cx('btn', variant === 'primary' && 'primary', variant === 'danger' && 'danger', variant === 'ghost' && 'ghost', block && 'block', icon && 'icon', className)} {...rest} />;
}

export function Panel({ children, className, claimable }: { children: ReactNode; className?: string; claimable?: boolean }) {
  return <section className={cx('panel', claimable && 'claimable', className)}>{children}</section>;
}

export type ChipKind = 'gold' | 'gem' | 'reward' | 'ok' | 'warn' | 'bad';
export function Chip({ kind, children }: { kind?: ChipKind; children: ReactNode }) {
  return <span className={cx('chip', kind && (kind === 'warn' ? 'warn' : `chip-${kind}`))}>{children}</span>;
}

/** Chấm đỏ nhịp thở báo có việc mới. */
export function BadgeDot({ label = 'Có mục mới' }: { label?: string }) {
  return <span className="badge-dot" role="status" aria-label={label} />;
}

export function Skeleton({ width, height = 14 }: { width?: number | string; height?: number | string }) {
  return <div className="skeleton" style={{ width, height }} aria-hidden="true" />;
}

export function EmptyState({ text, action }: { text: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="empty">
      <svg className="empty-art" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><circle cx="32" cy="16" r="9" /><path d="M20 60V34c0-5 5-9 12-9s12 4 12 9v26h-7V44h-2v16h-6V44h-2v16z" /><path d="M10 60h44v2H10z" opacity=".5" /></svg>
      <span>{text}</span>
      {action && <button type="button" className="btn sm" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}

const TIPS = [
  'Dựng rào trước khi trời tối để qua đêm an toàn.',
  'Nhớ thu hoạch cây trồng — lương thực không tự đầy.',
  'Mang đủ năng lượng trước khi thám hiểm xa.',
  'Chế tạo vũ khí tốt hơn để hạ quái nhanh hơn.',
  'Nhận thưởng nhiệm vụ đều đặn để lên cấp sớm.',
];
/** Màn tải: logo, thanh tiến độ (không xác định — không giả số %), 1 mẹo xoay vòng chậm. */
export function LoadingScreen({ label = 'Đang đồng bộ tiến độ…' }: { label?: string }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => { const t = setInterval(() => setI((n) => (n + 1) % TIPS.length), 3500); return () => clearInterval(t); }, []);
  return (
    <div className="gate transparent loading-screen" role="status" aria-live="polite">
      <h1 className="gate-title">APOCALYPSE<br />EMPIRE</h1>
      <div className="load-bar" aria-hidden="true"><i /></div>
      <div className="tap-hint">{label}</div>
      <p className="load-tip" key={i}>💡 {TIPS[i]}</p>
    </div>
  );
}

export interface SegmentedItem<T extends string> { id: T; label: ReactNode }
export function Segmented<T extends string>({ items, value, onChange }: { items: SegmentedItem<T>[]; value: T; onChange: (id: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {items.map((it) => <button key={it.id} type="button" role="tab" aria-selected={it.id === value} className={it.id === value ? 'on' : ''} onClick={() => onChange(it.id)}>{it.label}</button>)}
    </div>
  );
}

export type Tier = 'common' | 'rare' | 'epic' | 'mythic' | 'divine';
/** Ô vật phẩm có khung viền + phát sáng theo bậc. */
export function ItemFrame({ tier = 'common', children }: { tier?: Tier; children: ReactNode }) {
  return <div className="item-frame" data-tier={tier}>{children}</div>;
}

/** Card: gradient tối, viền 1px sáng mờ, bo 14. */
export function Card({ children, className, claimable }: { children: ReactNode; className?: string; claimable?: boolean }) {
  return <div className={cx('card', claimable && 'claimable', className)}>{children}</div>;
}

/** Nút biểu tượng 44px (bắt buộc aria-label). */
export function IconButton({ label, className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type={type} aria-label={label} className={cx('btn', 'icon', className)} {...rest} />;
}

/** Tabs gạch chân phát sáng (cùng lớp .seg với Segmented). */
export const Tabs = Segmented;

/** Toast đơn lẻ; danh sách toast toàn cục vẫn do Toasts.tsx quản lý. */
export function Toast({ children, kind }: { children: ReactNode; kind?: 'error' }) {
  return <div className={cx('toast', 'de-toast', kind === 'error' && 'error')} role="status">{children}</div>;
}

/** Gắn chấm đỏ vào góc một phần tử (vd. nút tab, biểu tượng). */
export function Badge({ show = true, children }: { show?: boolean; children: ReactNode }) {
  return <span className="de-badge-wrap">{children}{show && <span className="de-badge-pos"><BadgeDot /></span>}</span>;
}
