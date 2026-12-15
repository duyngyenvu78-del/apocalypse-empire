import type { ReactNode } from 'react';

/** Bộ biểu tượng SVG thống nhất. Vàng và Kim cương luôn dùng ĐÚNG một biểu tượng ở mọi nơi. Màu theo CSS (.ico-*) hoặc currentColor. */
export type IconName =
  | 'gold' | 'gem' | 'energy' | 'heart' | 'food' | 'shield' | 'sword' | 'gear' | 'map' | 'home'
  | 'quest' | 'bag' | 'shop' | 'trophy' | 'clock';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const SHADE = 'rgba(0,0,0,.35)';

const PATHS: Record<IconName, ReactNode> = {
  gold: <><circle cx="12" cy="12" r="10" fill="currentColor" /><circle cx="12" cy="12" r="6.3" fill="none" stroke={SHADE} strokeWidth="2" /></>,
  gem: <><path d="M6.5 3h11L22 9l-10 12L2 9z" fill="currentColor" /><path d="M2 9h20M9 3l-2 6 5 12 5-12-2-6" fill="none" stroke={SHADE} strokeWidth="1.4" strokeLinejoin="round" /></>,
  energy: <path d="M13.5 2 4 14h7l-1.5 8L20 10h-7z" fill="currentColor" />,
  heart: <path d="M12 21s-8.5-5.4-8.5-11.2A4.6 4.6 0 0 1 12 7.6a4.6 4.6 0 0 1 8.5 2.2C20.5 15.6 12 21 12 21z" fill="currentColor" />,
  food: <g {...S}><path d="M7 4h10v16H7z" /><path d="M7 9h10M7 15h10" /></g>,
  shield: <path d="M12 2.5 20 5.5v6c0 5-3.4 8.6-8 10.5-4.6-1.9-8-5.5-8-10.5v-6z" fill="currentColor" />,
  sword: <g {...S}><path d="M14.5 4.5 20 4l-.5 5.5L9.5 19.5 4.5 14.5z" /><path d="M3 21l3-3M8 12l4 4" /></g>,
  gear: <g {...S}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></g>,
  map: <g {...S}><path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4z" /><path d="M8 2v16M16 6v16" /></g>,
  home: <g {...S}><path d="M3 10 12 3l9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V13h6v9" /></g>,
  quest: <g {...S}><path d="M8 4h8v3H8zM6 5.5H5v15h14v-15h-1" /><path d="M9 12h6M9 16h6" /></g>,
  bag: <g {...S}><path d="M6 8h12l1 13H5z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></g>,
  shop: <g {...S}><path d="M2 3h3l2.4 11h11L20.5 7H6" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></g>,
  trophy: <g {...S}><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" /><path d="M12 14v4M8 21h8" /></g>,
  clock: <g {...S}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></g>,
};

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`ico-svg ico-${name}${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

/** Số tiền kèm biểu tượng: dùng cho mọi ô tiền tệ/nút giá để Vàng và Kim cương luôn đồng nhất. */
export function Money({ kind, value, size = 16 }: { kind: 'gold' | 'gem'; value: string | number; size?: number }) {
  return <span className="money"><Icon name={kind} size={size} />{value}</span>;
}

const GLYPH: Record<string, IconName> = { '🪙': 'gold', '💎': 'gem', '⚡': 'energy', '❤️': 'heart' };
/** Đổi emoji tiền tệ/năng lượng/máu trong dữ liệu (data/*.ts) sang biểu tượng SVG tương ứng; emoji khác giữ nguyên. */
export function Glyph({ g, size = 30 }: { g: string; size?: number }) {
  const n = GLYPH[g];
  return n ? <Icon name={n} size={size} /> : <>{g}</>;
}
