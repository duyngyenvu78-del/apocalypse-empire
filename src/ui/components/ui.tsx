import type { ButtonHTMLAttributes, ReactNode } from 'react';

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

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="empty">
      <svg className="empty-art" viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><circle cx="32" cy="18" r="10" /><path d="M12 60c0-16 8-26 20-26s20 10 20 26z" /></svg>
      <span>{text}</span>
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
