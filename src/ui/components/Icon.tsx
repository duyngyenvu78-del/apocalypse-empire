import type { ReactNode } from 'react';
import type { WeaponTier } from '@/core/types';

/**
 * NGUỒN DUY NHẤT cho mọi biểu tượng. Mỗi biểu tượng là một "huy hiệu" SVG (tự vẽ, không dùng emoji/ảnh ngoài):
 * khung bo tròn gradient + viền sáng + bóng đổ + điểm sáng + hình đồ vật. Trang bị/thời trang đổi viền theo bậc.
 */
export type IconName =
  | 'gold' | 'gem' | 'energy' | 'heart' | 'food' | 'potion' | 'material' | 'shield' | 'sword' | 'gun' | 'home'
  | 'map' | 'quest' | 'bag' | 'shop' | 'trophy' | 'gear' | 'gift' | 'clock' | 'plus' | 'helmet' | 'boots' | 'ring';

/** Màu khung [sáng, tối] theo từng biểu tượng. */
const TONE: Record<IconName, [string, string]> = {
  gold: ['#ffd95a', '#a8680f'], gem: ['#7fe3ff', '#1c5fa8'], energy: ['#ffe45c', '#d17a00'], heart: ['#ff7a6b', '#9a1c18'],
  food: ['#e2b46a', '#7a4a1c'], potion: ['#c77bff', '#58209a'], material: ['#a9b5ae', '#46514b'], shield: ['#9cc0e8', '#2f4f7c'],
  sword: ['#d4dbe1', '#56626c'], gun: ['#98a3ab', '#2c343a'], home: ['#e0a468', '#7a4020'], map: ['#86d994', '#2c6a3c'],
  quest: ['#efe0a8', '#85682a'], bag: ['#c8905e', '#5c3820'], shop: ['#ffab62', '#aa3f18'], trophy: ['#ffdf68', '#aa7410'],
  gear: ['#b4bec8', '#47525e'], gift: ['#ff7fb0', '#9c1c52'], clock: ['#9aaeff', '#36449c'], plus: ['#bfe05a', '#3e6a1c'],
  helmet: ['#a8b6a0', '#46523f'], boots: ['#c49a6a', '#5a3c20'], ring: ['#ffd95a', '#8a5a14'],
};

/** Màu viền theo bậc trang bị (khớp TIERS: Thường, Hiếm, Sử thi, Huyền thoại, Thần thoại). */
export const RARITY_COLOR: Record<WeaponTier, string> = {
  basic: '#9aa39a', intermediate: '#4aa8ff', advanced: '#b266ff', rare: '#ffb629', mythic: '#ff4d6d',
};

/** Hình đồ vật vẽ trong ô 24×24 (sẽ được thu nhỏ vào giữa huy hiệu). */
const GLYPH: Record<IconName, ReactNode> = {
  gold: <>
    <circle cx="12" cy="12" r="9.5" fill="#ffe27a" stroke="#7a4a08" strokeWidth="1.2" />
    <circle cx="12" cy="12" r="7" fill="#f2b92e" stroke="#c88a12" strokeWidth="1" />
    <path d="M12 6.6l1.5 3.2 3.5.4-2.6 2.4.7 3.4L12 14.2 8.9 16l.7-3.4L7 10.2l3.5-.4z" fill="#b5760c" />
    <path d="M12 6.6l1.5 3.2 3.5.4" fill="none" stroke="#fff3b0" strokeWidth=".8" strokeLinecap="round" />
  </>,
  gem: <>
    <path d="M7 4.5h10l4 5.5-9 11-9-11z" fill="#4cc3f5" />
    <path d="M7 4.5h10l-2.4 5.5H9.4z" fill="#c9f3ff" />
    <path d="M3 10h6.4L12 21z" fill="#2a8fd6" />
    <path d="M21 10h-6.4L12 21z" fill="#1b66b4" />
    <path d="M9.4 10 12 21l2.6-11z" fill="#6fd6fb" />
    <path d="M7 4.5h10l4 5.5-9 11-9-11zM3 10h18M9.4 10 7 4.5M14.6 10 17 4.5M9.4 10 12 21l2.6-11" fill="none" stroke="#0e3f7a" strokeWidth=".8" strokeLinejoin="round" />
  </>,
  energy: <>
    <path d="M14 2 5 13.5h6L9.5 22 19 10h-6.2z" fill="#fff3a0" stroke="#9a5a00" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M14 2 9.5 12h3.3z" fill="#fff" opacity=".7" />
  </>,
  heart: <>
    <path d="M12 21.5S3 15.8 3 9.6A4.9 4.9 0 0 1 12 7a4.9 4.9 0 0 1 9 2.6c0 6.2-9 11.9-9 11.9z" fill="#ff5a4d" stroke="#6a0f0c" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M6 9.2a2.6 2.6 0 0 1 3-2" fill="none" stroke="#ffd0c8" strokeWidth="1.5" strokeLinecap="round" />
  </>,
  food: <>
    <ellipse cx="12" cy="6.5" rx="7" ry="2.6" fill="#d8dde0" stroke="#4a5258" strokeWidth="1" />
    <path d="M5 6.5v11c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6v-11c0 1.4-3.1 2.6-7 2.6S5 7.9 5 6.5z" fill="#d9a04a" stroke="#6a3f12" strokeWidth="1" />
    <path d="M5 11.5v4c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6v-4c0 1.5-3.1 2.6-7 2.6s-7-1.1-7-2.6z" fill="#b8402e" />
    <path d="M7.4 9v9" stroke="#fff" strokeOpacity=".35" strokeWidth="1.2" strokeLinecap="round" />
  </>,
  potion: <>
    <path d="M9.5 3h5v5l4.2 7.6A3.6 3.6 0 0 1 15.6 21H8.4a3.6 3.6 0 0 1-3.1-5.4L9.5 8z" fill="#e6f0f5" fillOpacity=".85" stroke="#2a3a4a" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M6.6 14.8h10.8l1 1.8a2.6 2.6 0 0 1-2.3 3.9H7.9a2.6 2.6 0 0 1-2.3-3.9z" fill="#ff5a7a" />
    <path d="M9 3h6" stroke="#6b4a2a" strokeWidth="2" strokeLinecap="round" />
    <path d="M12 16.2v2.6M10.7 17.5h2.6" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
  </>,
  material: <>
    <rect x="3" y="12.5" width="18" height="7" rx="1.6" fill="#b4793e" stroke="#5a3414" strokeWidth="1" />
    <path d="M6 14.5h12M6 17.2h12" stroke="#8a5424" strokeWidth=".8" />
    <path d="M12 3.5l5 2.9v5.7l-5 2.9-5-2.9V6.4z" transform="translate(0 -1)" fill="#c6ccd2" stroke="#3c444c" strokeWidth="1" strokeLinejoin="round" />
    <circle cx="12" cy="8.9" r="2" fill="#4a525a" />
  </>,
  shield: <>
    <path d="M12 2.5 20 5.4v6.2c0 4.8-3.3 8.4-8 10.4-4.7-2-8-5.6-8-10.4V5.4z" fill="#6f9ad0" stroke="#1c3254" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M12 2.5v19.5c-4.7-2-8-5.6-8-10.4V5.4z" fill="#a9c9ee" />
    <path d="M12 7l1.4 2.8 3.1.4-2.2 2.1.5 3.1-2.8-1.5-2.8 1.5.5-3.1-2.2-2.1 3.1-.4z" fill="#ffe27a" stroke="#8a5a08" strokeWidth=".6" />
  </>,
  sword: <>
    <path d="M18.5 2.5 21.5 2.5 21.5 5.5 11 16l-3-3z" fill="#e6ebef" stroke="#3a444c" strokeWidth="1" strokeLinejoin="round" />
    <path d="M18.5 2.5 21.5 5.5 11 16z" fill="#aeb8c0" opacity=".6" />
    <path d="M6.6 11.6l5.8 5.8" stroke="#c8902a" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M8.4 15.6 4.2 19.8" stroke="#6a3f1c" strokeWidth="2.6" strokeLinecap="round" />
    <circle cx="3.6" cy="20.4" r="1.5" fill="#c8902a" />
  </>,
  gun: <>
    <path d="M2.5 8h15.5l2.5 1.2V12H12.5l-1 1.6V18a1.2 1.2 0 0 1-1.2 1.2H7.6A1.2 1.2 0 0 1 6.4 18v-4.4H5.2L2.5 12z" fill="#5a646c" stroke="#161b1f" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M2.5 8h15.5l2.5 1.2H2.5z" fill="#9aa5ad" />
    <path d="M12.5 12l-1 1.6" stroke="#161b1f" strokeWidth="1.1" />
    <circle cx="19.2" cy="10.4" r=".9" fill="#ffb629" />
  </>,
  home: <>
    <path d="M12 3 2.5 11.5h2.8V20a1 1 0 0 0 1 1h11.4a1 1 0 0 0 1-1v-8.5h2.8z" fill="#e8b27a" stroke="#5a3010" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M12 3 2.5 11.5h19z" fill="#c8483a" stroke="#5a1a12" strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="9.6" y="14" width="4.8" height="7" rx=".8" fill="#6a3f1c" />
    <rect x="15.6" y="13.4" width="2.4" height="2.4" fill="#ffe27a" />
  </>,
  map: <>
    <path d="M2.5 6 8.5 4l7 2 6-2v14l-6 2-7-2-6 2z" fill="#f0e0a8" stroke="#6a4a18" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M8.5 4v14M15.5 6v14" stroke="#b8985a" strokeWidth=".9" />
    <path d="M12 7.2a3.2 3.2 0 0 1 3.2 3.2c0 2.4-3.2 5.6-3.2 5.6S8.8 12.8 8.8 10.4A3.2 3.2 0 0 1 12 7.2z" fill="#e0483a" stroke="#6a1a12" strokeWidth=".9" />
    <circle cx="12" cy="10.4" r="1.1" fill="#fff" />
  </>,
  quest: <>
    <rect x="5" y="3.5" width="14" height="17" rx="1.6" fill="#f4e8c0" stroke="#6a4a18" strokeWidth="1.1" />
    <circle cx="12" cy="3.5" r="0" />
    <path d="M8 8.5h8M8 12h8M8 15.5h4" stroke="#8a6a30" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M13.4 16.4l2 2 3.6-4.2" fill="none" stroke="#2f9a3c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </>,
  bag: <>
    <path d="M8.5 7.5V6a3.5 3.5 0 0 1 7 0v1.5" fill="none" stroke="#5a3814" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M5.5 8.5 6.4 20a1.4 1.4 0 0 0 1.4 1.3h8.4a1.4 1.4 0 0 0 1.4-1.3l.9-11.5z" fill="#b9814a" stroke="#4a2c10" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M6 12.5h12" stroke="#4a2c10" strokeWidth="1" />
    <rect x="10" y="11" width="4" height="3.4" rx=".8" fill="#ffd25a" stroke="#8a5a08" strokeWidth=".8" />
  </>,
  shop: <>
    <path d="M3.5 9.5h17V20a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" fill="#f0d0a0" stroke="#5a3814" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M2.5 9.5 4.6 4h14.8l2.1 5.5a2.6 2.6 0 0 1-5 0 2.6 2.6 0 0 1-5 0 2.6 2.6 0 0 1-5 0 2.6 2.6 0 0 1-3 0z" fill="#e0483a" stroke="#5a1a12" strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="9.5" y="13.5" width="5" height="7.5" fill="#6a3f1c" />
    <rect x="5" y="13" width="3.2" height="3.4" fill="#8fd0ee" />
  </>,
  trophy: <>
    <path d="M7 3.5h10v6A5 5 0 0 1 7 9.5z" fill="#ffd650" stroke="#7a4a08" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M7 5.5H3.8v1.4A3.4 3.4 0 0 0 7 10.2M17 5.5h3.2v1.4A3.4 3.4 0 0 1 17 10.2" fill="none" stroke="#c8902a" strokeWidth="1.5" strokeLinecap="round" />
    <path d="M12 14.5v3.2" stroke="#c8902a" strokeWidth="2" />
    <rect x="7.5" y="17.5" width="9" height="3.5" rx="1" fill="#8a5a1c" stroke="#3a2008" strokeWidth="1" />
    <path d="M9.2 5.5v3.8" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" strokeLinecap="round" />
  </>,
  gear: <>
    <path d="M10.4 2.5h3.2l.5 2.4 1.7.7 2.1-1.3 2.3 2.3-1.3 2.1.7 1.7 2.4.5v3.2l-2.4.5-.7 1.7 1.3 2.1-2.3 2.3-2.1-1.3-1.7.7-.5 2.4h-3.2l-.5-2.4-1.7-.7-2.1 1.3-2.3-2.3 1.3-2.1-.7-1.7-2.4-.5v-3.2l2.4-.5.7-1.7-1.3-2.1 2.3-2.3 2.1 1.3 1.7-.7z" fill="#c9d2da" stroke="#2c3640" strokeWidth="1" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="3.6" fill="#47525e" stroke="#2c3640" strokeWidth="1" />
    <circle cx="12" cy="12" r="1.4" fill="#aab6c0" />
  </>,
  gift: <>
    <rect x="3.5" y="9" width="17" height="4" rx="1" fill="#ff6fa0" stroke="#6a1238" strokeWidth="1" />
    <path d="M5 13h14v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z" fill="#e8467f" stroke="#6a1238" strokeWidth="1" strokeLinejoin="round" />
    <path d="M10.6 9h2.8v12h-2.8z" fill="#ffd650" />
    <path d="M12 9C9 9 7.4 7.8 7.4 6.2S9.6 3.8 12 9c2.4-5.2 4.6-2.8 4.6-2.8S15 9 12 9z" fill="#ffd650" stroke="#8a5a08" strokeWidth=".9" strokeLinejoin="round" />
  </>,
  clock: <>
    <circle cx="12" cy="12" r="9.4" fill="#f4f6ff" stroke="#2c3a80" strokeWidth="1.2" />
    <path d="M12 6v6.4l4 2.4" fill="none" stroke="#2c3a80" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="1.2" fill="#e0483a" />
  </>,
  plus: <path d="M12 5v14M5 12h14" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />,
  helmet: <>
    <path d="M3.5 15.5a8.5 8.5 0 0 1 17 0V18a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" fill="#8aa07a" stroke="#27321f" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M12 7v8M3.8 14h16.4" stroke="#27321f" strokeWidth="1" />
    <path d="M7 11a6 6 0 0 1 4-3" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" />
  </>,
  boots: <>
    <path d="M7 3.5h6v8.5l6.2 2.6a2 2 0 0 1 1.3 1.9V19a1 1 0 0 1-1 1H6.5a1 1 0 0 1-1-1v-9z" fill="#b8844e" stroke="#4a2c10" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M5.5 17.4h15" stroke="#3a2008" strokeWidth="2" />
    <path d="M7.4 6h4.2" stroke="#fff" strokeOpacity=".45" strokeWidth="1.3" strokeLinecap="round" />
  </>,
  ring: <>
    <circle cx="12" cy="14.5" r="6" fill="none" stroke="#ffd650" strokeWidth="2.6" />
    <circle cx="12" cy="14.5" r="6" fill="none" stroke="#7a4a08" strokeWidth=".8" />
    <path d="M9.4 3.8h5.2l1.8 3-4.4 3.4L7.6 6.8z" fill="#6fdcff" stroke="#0e3f7a" strokeWidth="1" strokeLinejoin="round" />
    <path d="M7.6 6.8h8.8" stroke="#0e3f7a" strokeWidth=".8" />
  </>,
};

/** Mẫu trang bị (GEAR.templates[].id) → biểu tượng; ô trang bị là phương án dự phòng. */
const GEAR_GLYPH: Record<string, IconName> = {
  knife: 'sword', club: 'sword', sword: 'sword', axe: 'sword', gun: 'gun', bow: 'gun', flare: 'gun',
};
const SLOT_GLYPH: Record<string, IconName> = {
  melee: 'sword', ranged: 'gun', sidearm: 'sword', helmet: 'helmet', armor: 'shield', boots: 'boots', accessory: 'ring', consumable: 'potion',
};
export const gearGlyph = (tpl: string, slot: string): IconName => GEAR_GLYPH[tpl] ?? SLOT_GLYPH[slot] ?? 'bag';

export function Icon({ name, size = 18, className, tier, glyph }: {
  name: IconName; size?: number; className?: string;
  /** Bậc trang bị/thời trang: đổi màu viền huy hiệu. */
  tier?: WeaponTier;
  /** Chỉ vẽ hình đồ vật, không khung (dùng ở chỗ rất nhỏ). */
  glyph?: boolean;
}) {
  const [c1, c2] = TONE[name], id = `ib-${name}`;
  const edge = tier ? RARITY_COLOR[tier] : undefined;
  if (glyph) {
    return <svg className={`ico-svg ico-${name}${className ? ` ${className}` : ''}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">{GLYPH[name]}</svg>;
  }
  return (
    <svg className={`ico-svg ico-badge ico-${name}${tier ? ` tier-${tier}` : ''}${className ? ` ${className}` : ''}`} viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient>
      </defs>
      <rect x="2" y="3.5" width="28" height="27" rx="9" fill="rgba(0,0,0,.45)" />
      <rect x="1.5" y="1.5" width="29" height="28" rx="9" fill={`url(#${id})`} />
      <rect x="2.2" y="2.2" width="27.6" height="26.6" rx="8.4" fill="none" stroke={edge ?? 'rgba(255,255,255,.55)'} strokeWidth={edge ? 2.2 : 1.2} />
      {edge && <rect x="1.1" y="1.1" width="29.8" height="28.8" rx="9.4" fill="none" stroke={edge} strokeOpacity=".5" strokeWidth="1" />}
      <path d="M5 11C5 6.5 8 4.2 12 4.2h8c3.4 0 6 1.6 7 4.2-5 3.2-15 3.4-22 2.6z" fill="#fff" fillOpacity=".24" />
      <g transform="translate(5.5 5.5) scale(.8333)">{GLYPH[name]}</g>
      <circle cx="9" cy="8" r="1.3" fill="#fff" fillOpacity=".8" />
    </svg>
  );
}

/** Biểu tượng trang bị: hình theo mẫu/ô, viền theo bậc. */
export function GearIcon({ tpl, slot, tier, size = 40 }: { tpl: string; slot: string; tier: WeaponTier; size?: number }) {
  return <Icon name={gearGlyph(tpl, slot)} tier={tier} size={size} />;
}

/** Số tiền kèm biểu tượng: dùng cho mọi ô tiền tệ/nút giá để Vàng và Kim cương luôn đồng nhất. */
export function Money({ kind, value, size = 16 }: { kind: 'gold' | 'gem'; value: string | number; size?: number }) {
  return <span className="money"><Icon name={kind} size={size} />{value}</span>;
}

const EMOJI: Record<string, IconName> = { '🪙': 'gold', '💎': 'gem', '⚡': 'energy', '❤️': 'heart', '🎁': 'gift', '🧪': 'potion', '🍖': 'food', '🥫': 'food', '🔩': 'material', '🪵': 'material' };
/** Đổi emoji tiền tệ/năng lượng/máu/quà/thuốc trong dữ liệu (data/*.ts) sang biểu tượng SVG; emoji khác giữ nguyên. */
export function Glyph({ g, size = 30 }: { g: string; size?: number }) {
  const n = EMOJI[g];
  return n ? <Icon name={n} size={size} /> : <>{g}</>;
}
