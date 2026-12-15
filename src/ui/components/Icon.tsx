import type { ReactNode } from 'react';
import type { WeaponTier } from '@/core/types';

/**
 * NGUỒN DUY NHẤT cho mọi biểu tượng. Mỗi biểu tượng là một "huy hiệu" SVG (tự vẽ, không dùng emoji/ảnh ngoài):
 * khung bo tròn gradient + viền sáng + bóng đổ + điểm sáng + hình đồ vật. Trang bị/thời trang đổi viền theo bậc.
 */
export type IconName =
  | 'gold' | 'gem' | 'energy' | 'heart' | 'food' | 'potion' | 'material' | 'shield' | 'sword' | 'gun' | 'home'
  | 'map' | 'quest' | 'bag' | 'shop' | 'trophy' | 'gear' | 'gift' | 'clock' | 'plus' | 'helmet' | 'boots' | 'ring'
  | 'knife' | 'club' | 'axe' | 'spear' | 'bow' | 'crossbow' | 'pistol' | 'rifle' | 'sniper' | 'hmg' | 'rpg' | 'plasma' | 'flare'
  | 'vest' | 'jacket' | 'visor' | 'runner' | 'glove' | 'amulet' | 'bandage' | 'molotov' | 'grenade' | 'key';

/** Màu khung [sáng, tối] theo từng biểu tượng. */
const TONE: Record<IconName, [string, string]> = {
  gold: ['#ffd95a', '#a8680f'], gem: ['#7fe3ff', '#1c5fa8'], energy: ['#ffe45c', '#d17a00'], heart: ['#ff7a6b', '#9a1c18'],
  food: ['#e2b46a', '#7a4a1c'], potion: ['#c77bff', '#58209a'], material: ['#a9b5ae', '#46514b'], shield: ['#9cc0e8', '#2f4f7c'],
  sword: ['#d4dbe1', '#56626c'], gun: ['#98a3ab', '#2c343a'], home: ['#e0a468', '#7a4020'], map: ['#86d994', '#2c6a3c'],
  quest: ['#efe0a8', '#85682a'], bag: ['#c8905e', '#5c3820'], shop: ['#ffab62', '#aa3f18'], trophy: ['#ffdf68', '#aa7410'],
  gear: ['#b4bec8', '#47525e'], gift: ['#ff7fb0', '#9c1c52'], clock: ['#9aaeff', '#36449c'], plus: ['#bfe05a', '#3e6a1c'],
  helmet: ['#a8b6a0', '#46523f'], boots: ['#c49a6a', '#5a3c20'], ring: ['#ffd95a', '#8a5a14'],
  knife: ['#cfd7de', '#4a5560'], club: ['#c89a62', '#5a3a1c'], axe: ['#c7d0d8', '#5a3a22'], spear: ['#d3dbe0', '#6a4a26'], bow: ['#c9a064', '#5a3c1c'],
  crossbow: ['#b9a48a', '#4a3a2a'], pistol: ['#9aa6ae', '#2c353b'], rifle: ['#8d9a8a', '#2a342b'], sniper: ['#8a98a8', '#262f3a'], hmg: ['#a2a08a', '#38362a'],
  rpg: ['#d0a070', '#5a3a1c'], plasma: ['#7fe3ff', '#1c4fa8'], flare: ['#ff9a6a', '#8a2a14'],
  vest: ['#9cb08c', '#3e5034'], jacket: ['#b08a62', '#4a3220'], visor: ['#8fb0c8', '#34506a'], runner: ['#8ad0ff', '#2a5a9a'], glove: ['#c8a070', '#5a3c1e'],
  amulet: ['#9fe0a0', '#2a6a3a'], bandage: ['#f4e8d8', '#a84a4a'], molotov: ['#ffb060', '#9a3a10'], grenade: ['#8aa070', '#3a4a2a'], key: ['#ffe27a', '#9a6a10'],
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
    <path d="M12 2 20.4 5v6.6c0 5-3.5 8.8-8.4 10.9C7.1 20.4 3.6 16.6 3.6 11.6V5z" fill="#5f8cc6" stroke="#142a4a" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 2v20.5C7.1 20.4 3.6 16.6 3.6 11.6V5z" fill="#9ec2ec" />
    <path d="M12 4.2 18.4 6.4v5.2c0 3.8-2.6 6.8-6.4 8.5-3.8-1.7-6.4-4.7-6.4-8.5V6.4z" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth=".8" />
    <path d="M12 7.4l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#ffd95a" stroke="#8a5a08" strokeWidth=".7" strokeLinejoin="round" />
  </>,
  sword: <>
    <path d="M19.2 1.8 22.2 1.8 22.2 4.8 12.6 14.4 9.6 11.4z" fill="#eef2f5" stroke="#2f3a43" strokeWidth="1" strokeLinejoin="round" />
    <path d="M19.2 1.8 22.2 4.8 12.6 14.4 11.1 12.9z" fill="#9aa8b3" />
    <path d="M20 3.4 11.2 12.2" stroke="#fff" strokeWidth=".8" strokeLinecap="round" opacity=".8" />
    <path d="M6.4 12.2 11.8 17.6" stroke="#d6a02e" strokeWidth="3" strokeLinecap="round" />
    <path d="M6.4 12.2 11.8 17.6" stroke="#7a4a08" strokeWidth=".7" strokeLinecap="round" />
    <path d="M9.2 15.4 4.6 20" stroke="#5a3418" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M7.6 15.8 5.8 14" stroke="#8a5a2c" strokeWidth=".8" />
    <circle cx="3.8" cy="20.8" r="1.7" fill="#d6a02e" stroke="#7a4a08" strokeWidth=".8" />
  </>,
  gun: <>
    <path d="M2 8.4h14.2l1.2-1.2h3.6v1.2l1.6 1V12H12.6l-1.2 1.6V18a1.2 1.2 0 0 1-1.2 1.2H7.8A1.2 1.2 0 0 1 6.6 18v-4.4H5.4L2 12.4z" fill="#566069" stroke="#12171b" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M2 8.4h14.2l1.2-1.2h3.6v1.2L2 8.4z" fill="#a6b2bb" />
    <rect x="9" y="9.4" width="5" height="1.6" rx=".5" fill="#2a3239" />
    <path d="M12.6 12l-1.2 1.6M8.2 15.6h1.6" stroke="#12171b" strokeWidth="1" strokeLinecap="round" />
    <circle cx="21.4" cy="9.6" r=".9" fill="#ffb629" />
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
    <path d="M3 15.8a9 9 0 0 1 18 0V18a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 18z" fill="#7f9670" stroke="#1f2a19" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 6.8V14M3.2 14.4h17.6" stroke="#1f2a19" strokeWidth="1" />
    <path d="M12 6.8a9 9 0 0 1 8.6 7.6H12z" fill="#a8bf96" opacity=".7" />
    <rect x="7" y="15.4" width="10" height="2.4" rx="1.1" fill="#27321f" />
    <path d="M6.4 11.4a6.6 6.6 0 0 1 4.4-3.6" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" strokeLinecap="round" />
  </>,
  boots: <>
    <path d="M6.6 2.8h6.6v8.2l6.4 2.8a2.2 2.2 0 0 1 1.4 2V19a1.2 1.2 0 0 1-1.2 1.2H5.8A1.2 1.2 0 0 1 4.6 19V8.6z" fill="#a86e3c" stroke="#3e2410" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M4.6 17.6h17.2V19a1.2 1.2 0 0 1-1.2 1.2H5.8A1.2 1.2 0 0 1 4.6 19z" fill="#2a1a0c" />
    <path d="M6.6 6h6.6M6.6 8.6h6.6" stroke="#6a4020" strokeWidth="1" />
    <path d="M9 11.4h3.6M9 13.6h3.6" stroke="#e8c88a" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M7.6 4.2h2.6" stroke="#fff" strokeOpacity=".5" strokeWidth="1.3" strokeLinecap="round" />
  </>,
  ring: <>
    <circle cx="12" cy="15" r="6.2" fill="none" stroke="#f2b92e" strokeWidth="3" />
    <circle cx="12" cy="15" r="6.2" fill="none" stroke="#7a4a08" strokeWidth=".8" />
    <path d="M9.4 3.4h5.2l2.2 3.4L12 11 7.2 6.8z" fill="#6fdcff" stroke="#0e3f7a" strokeWidth="1" strokeLinejoin="round" />
    <path d="M7.2 6.8h9.6M12 11 9.4 3.4M12 11l2.6-7.6" stroke="#0e3f7a" strokeWidth=".7" />
    <path d="M9.6 4.4h2" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
  </>,
  knife: <>
    <path d="M20.4 2.2 21.8 3.6 11.6 15 8.6 12z" fill="#eaf0f4" stroke="#2f3a43" strokeWidth="1" strokeLinejoin="round" />
    <path d="M20.4 2.2 21.8 3.6 11.6 15 10.6 14z" fill="#9aa8b3" />
    <path d="M7 11.6 12.4 17" stroke="#c8902a" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M10.4 15 5.2 20.2" stroke="#3a2a1c" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M9.4 15.6 6.4 18.6" stroke="#6a4a2c" strokeWidth=".9" strokeDasharray="1 1.4" />
  </>,
  club: <>
    <path d="M17.6 2.6a4.2 4.2 0 0 1 3.8 3.8c.2 1.6-.5 3-1.7 4.2l-9.4 9.4a2 2 0 0 1-2.8 0l-1.4-1.4a2 2 0 0 1 0-2.8L14 6.4c1-1 2.2-2 3.6-3.8z" fill="#a9763c" stroke="#3e2410" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M17 4.2 20 7.2M13.6 8.2l2.6 2.6M10.4 11.4 13 14" stroke="#6a4420" strokeWidth=".8" />
    <circle cx="19" cy="4.6" r=".9" fill="#c9d0d6" /><circle cx="20.2" cy="7.4" r=".9" fill="#c9d0d6" /><circle cx="16" cy="4.4" r=".9" fill="#c9d0d6" />
    <path d="M18 3.6a3 3 0 0 1 2 2" stroke="#fff" strokeOpacity=".5" strokeWidth="1" strokeLinecap="round" fill="none" />
  </>,
  axe: <>
    <path d="M6.2 21.4 17.4 6.2" stroke="#5a3418" strokeWidth="2.6" strokeLinecap="round" />
    <path d="M12.6 3.4c3.6-1.8 7-.8 8.6 1.2-.6 3.4-3.4 5.8-7.4 6.2l-3-3.6c.2-1.6.8-2.8 1.8-3.8z" fill="#cfd7de" stroke="#2f3a43" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M13.6 4.4c2.6-1 5-.4 6.2.8" stroke="#fff" strokeWidth=".9" strokeLinecap="round" fill="none" />
    <path d="M13.4 10.8 17 6.4" stroke="#8a96a1" strokeWidth="1.2" />
    <path d="M7.8 18.2 9.4 20" stroke="#c8902a" strokeWidth="1.2" strokeLinecap="round" />
  </>,
  spear: <>
    <path d="M3.4 20.6 17.6 6.4" stroke="#6a4420" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M22 2 15.4 3.8 20.2 8.6z" fill="#e6ecf0" stroke="#2f3a43" strokeWidth="1" strokeLinejoin="round" />
    <path d="M22 2 17.8 6.2" stroke="#8a96a1" strokeWidth="1" />
    <path d="M14 8.6l1.4 1.4M12 10.6l1.4 1.4" stroke="#c8902a" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M15.4 3.8 20.2 8.6" stroke="#fff" strokeOpacity=".7" strokeWidth=".8" />
  </>,
  bow: <>
    <path d="M6 3.2c8.2 1.8 13.2 7 14.8 15.4" fill="none" stroke="#7a4a20" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M6 3.2c8.2 1.8 13.2 7 14.8 15.4" fill="none" stroke="#c89a5a" strokeWidth=".8" strokeLinecap="round" />
    <path d="M6 3.2 20.8 18.6" stroke="#e8e0cc" strokeWidth=".9" />
    <path d="M4 20 19.6 4.4" stroke="#b9bfc4" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M21 3l-5 .6 4.4 4.4z" fill="#dfe6ea" stroke="#2f3a43" strokeWidth=".8" strokeLinejoin="round" />
    <path d="M4.6 17.4 3 19l-1 3 3-1 1.6-1.6" fill="#d94a3a" stroke="#6a1a12" strokeWidth=".6" strokeLinejoin="round" />
  </>,
  crossbow: <>
    <path d="M2.6 6.6c5-3.4 13.4-3.4 18.8 0" fill="none" stroke="#6a4420" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M2.6 6.6 12 9.4l9.4-2.8" fill="none" stroke="#e8e0cc" strokeWidth=".9" />
    <path d="M10.4 7.8h3.2v12.4a1 1 0 0 1-1 1h-1.2a1 1 0 0 1-1-1z" fill="#8a6038" stroke="#2e1c0c" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M12 3.2v11" stroke="#c9d0d6" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M12 2l-1.8 3h3.6z" fill="#dfe6ea" stroke="#2f3a43" strokeWidth=".7" strokeLinejoin="round" />
    <rect x="9.4" y="13.4" width="5.2" height="2" rx=".8" fill="#4a5560" />
  </>,
  pistol: <>
    <path d="M2.6 6.8h15.6l2.2 1.4v3H11.4l-.8 1.4 1.4 7.2a1.2 1.2 0 0 1-1.2 1.4H8.2a1.2 1.2 0 0 1-1.2-1l-1.6-7.6h-2.8z" fill="#4e5a63" stroke="#10151a" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M2.6 6.8h15.6l2.2 1.4H2.6z" fill="#a6b2bb" />
    <path d="M6.8 12.8 8.2 19" stroke="#2a3239" strokeWidth="1.2" />
    <path d="M8.8 12.2c1.4 1 2.4 1.2 3.2.8" fill="none" stroke="#10151a" strokeWidth="1" />
    <rect x="12" y="8.2" width="4.4" height="1.2" rx=".5" fill="#2a3239" />
  </>,
  rifle: <>
    <path d="M1.6 10.2 6 9.4h6.4l.8-1.6h6.2l.8 1.2H23v1.8h-2.8l-.6.8H13l-.6 1h-2l-1.8 5.6a1 1 0 0 1-1.2.7l-1.6-.4a1 1 0 0 1-.7-1.2L6.4 13H4.6L1.6 14z" fill="#4c5a4a" stroke="#10170f" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M12.4 9.4h8l.4-.6h2.4v1.2h-9z" fill="#a9b8a6" />
    <path d="M13.4 13.4l-1.4 6.4a1 1 0 0 0 1 1.2h2a1 1 0 0 0 1-1.1l-.4-6.6z" fill="#2c3a2b" stroke="#10170f" strokeWidth="1" strokeLinejoin="round" />
    <rect x="8" y="6.6" width="4.6" height="1.8" rx=".6" fill="#2a3239" stroke="#10170f" strokeWidth=".7" />
    <path d="M14 11.2h4.2" stroke="#10170f" strokeWidth=".9" />
    <circle cx="22.6" cy="9.6" r=".7" fill="#ffb629" />
  </>,
  sniper: <>
    <path d="M1.4 12 5 10.6h8.4l1-1.2h8.2v1.4h-7.8l-.8.8-.2 1.4H9.8l-1.6 4.6a1 1 0 0 1-1.2.6l-1.6-.4a1 1 0 0 1-.7-1.2L5.2 13H3.2l-1.8 2.6z" fill="#46505e" stroke="#0e131a" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M14.4 9.4h8.2v.8h-8z" fill="#b6c2ce" />
    <rect x="6.6" y="6" width="9" height="3" rx="1.4" fill="#2e3844" stroke="#0e131a" strokeWidth="1" />
    <circle cx="6.6" cy="7.5" r="1.7" fill="#8fd6ff" stroke="#0e131a" strokeWidth=".9" /><circle cx="15.6" cy="7.5" r="1.4" fill="#8fd6ff" stroke="#0e131a" strokeWidth=".9" />
    <path d="M9 9l-1.2 2M14 9l1.2 2" stroke="#0e131a" strokeWidth="1" />
    <path d="M19 10.8l1.6 3.6M19 10.8l-1.6 3.6" stroke="#b6c2ce" strokeWidth=".9" strokeLinecap="round" />
  </>,
  hmg: <>
    <path d="M1.4 9.6 5 9h7l1-1.4h5.4l.8 1.4H22v2.6h-3l-.8 1H13l-.8 1.2H9.4L8 17.4a1 1 0 0 1-1.2.7l-1.6-.4a1 1 0 0 1-.7-1.2L5.2 13H3.4L1.4 14z" fill="#5a5a48" stroke="#16160e" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M18 9h5v2h-5z" fill="#b9b8a0" /><path d="M20 8h2.4v3.4H20z" fill="#3a3a2c" />
    <rect x="9.6" y="13" width="7.4" height="6.6" rx="1.2" fill="#8a7a3a" stroke="#16160e" strokeWidth="1.1" />
    <path d="M10.6 14.6h5.4M10.6 16.4h5.4M10.6 18.2h5.4" stroke="#e6c24a" strokeWidth="1" />
    <path d="M13 7.6V6h4v1.6" stroke="#16160e" strokeWidth="1.1" fill="none" strokeLinejoin="round" />
    <path d="M14.4 15.2h-3.4" stroke="#16160e" strokeWidth=".6" />
  </>,
  rpg: <>
    <path d="M1.6 12.2h12.2V8.6h3.4l1.8-2.6h3.4V13l-1.8 1.4H17v1.4H13.8v-1.4H1.6z" fill="#6a7a4a" stroke="#161d0e" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M17.6 6.2h3.6L23 4.4v10.4l-1.8-1.4z" fill="#d0802a" stroke="#4a2408" strokeWidth="1" strokeLinejoin="round" />
    <path d="M23 4.4 21.2 6.2v7.2L23 14.8z" fill="#ffb060" />
    <path d="M13.8 12.2v3.6l-1.4 4.4a1 1 0 0 1-1.2.7l-1.6-.4a1 1 0 0 1-.7-1.2L10.2 15" fill="#3a4528" stroke="#161d0e" strokeWidth="1" strokeLinejoin="round" />
    <path d="M6 9.4h5M6 12.2V9.4" stroke="#161d0e" strokeWidth="1.1" strokeLinecap="round" />
    <circle cx="3.8" cy="12.2" r="1" fill="#2a3220" />
  </>,
  plasma: <>
    <path d="M2 11.4 6 9.6h8.6l1-1.4h5l1.6 1.2v4.6l-1.6 1.2H14l-1 1.4H10l-1.6 3.4a1 1 0 0 1-1.3.5l-1.4-.6a1 1 0 0 1-.5-1.3L6.2 14H3.8z" fill="#3c5a88" stroke="#0a1a38" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M14.6 9.6h6v3H14.6z" fill="#8fe6ff" /><path d="M14.6 9.6h6" stroke="#fff" strokeWidth=".8" />
    <rect x="15.6" y="10.4" width="4" height="1.4" rx=".7" fill="#e8fbff" />
    <circle cx="9" cy="12" r="1.8" fill="#8fe6ff" stroke="#0a1a38" strokeWidth=".9" /><circle cx="9" cy="12" r=".7" fill="#fff" />
    <path d="M22 8 23.4 6.6M22.4 12.6 24 12.6M22 15.6 23.4 17" stroke="#8fe6ff" strokeWidth="1.2" strokeLinecap="round" />
  </>,
  flare: <>
    <path d="M2.4 8.6h10.8l1.4-1.6h4v1.6l2 1v2.8H12.4l-1.2 1.6V18a1.2 1.2 0 0 1-1.2 1.2H8.4A1.2 1.2 0 0 1 7.2 18v-4.4H5.6L2.4 12.6z" fill="#b8503a" stroke="#40140a" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M2.4 8.6h10.8l1.4-1.6h4v1.6z" fill="#e89a82" />
    <path d="M21.4 8 23 5.6M22.4 10.6 24 10.6M20.4 6.4 20 3.8" stroke="#ffb629" strokeWidth="1.3" strokeLinecap="round" />
    <circle cx="22.2" cy="8.8" r="1.1" fill="#ffe27a" />
  </>,
  vest: <>
    <path d="M7.4 3 12 5.2 16.6 3l4.4 3.6-1.6 4.4v9.2a1 1 0 0 1-1 1H5.6a1 1 0 0 1-1-1V11L3 6.6z" fill="#6f8a5a" stroke="#1c2a14" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 5.2v16.2M7.6 10h3.2v3.4H7.6zM13.2 10h3.2v3.4h-3.2z" fill="none" stroke="#1c2a14" strokeWidth="1" />
    <path d="M7.6 10h3.2v3.4H7.6zM13.2 10h3.2v3.4h-3.2z" fill="#8aa874" />
    <path d="M7.4 3 12 8l4.6-5" fill="none" stroke="#c9d6bd" strokeWidth="1" strokeLinejoin="round" />
    <path d="M6.4 16.6h4M13.6 16.6h4" stroke="#1c2a14" strokeWidth="1.2" strokeLinecap="round" />
  </>,
  jacket: <>
    <path d="M8 2.6h8l2 1.6 3.4 3.6-1.6 9.2h-2.4V21.4H6.6V17H4.2L2.6 7.8 6 4.2z" fill="#9a6e44" stroke="#3a2210" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 4.4v17M8 2.6 12 7l4-4.4" fill="none" stroke="#3a2210" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M8 2.6 12 7l-4.2.4z" fill="#d4a870" />
    <rect x="7.4" y="13" width="3.2" height="3" rx=".6" fill="#7a5230" stroke="#3a2210" strokeWidth=".8" /><rect x="13.4" y="13" width="3.2" height="3" rx=".6" fill="#7a5230" stroke="#3a2210" strokeWidth=".8" />
    <path d="M4.4 9 3.8 12M19.6 9l.6 3" stroke="#d4a870" strokeWidth="1" strokeLinecap="round" />
  </>,
  visor: <>
    <path d="M3.4 14.4a8.6 8.6 0 0 1 17.2 0v1.6H3.4z" fill="#5a7a96" stroke="#14283a" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M2 15.6h20l-2 3.4H5.6z" fill="#34506a" stroke="#14283a" strokeWidth="1.1" strokeLinejoin="round" />
    <rect x="6.4" y="11.6" width="11.2" height="3" rx="1.4" fill="#7fe3ff" stroke="#14283a" strokeWidth="1" />
    <path d="M8 12.6h4" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
    <path d="M12 5.8V9" stroke="#14283a" strokeWidth="1.1" />
  </>,
  runner: <>
    <path d="M3 9.4c2 .4 4 .2 5.6-1.4l2.4 2.2c1.2 1 2.6 1.6 4.2 1.8l3.8.6a2.8 2.8 0 0 1 2.4 2.8V17a1.4 1.4 0 0 1-1.4 1.4H3z" fill="#5aa8e8" stroke="#10304f" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M3 16h19.4v2.4a1.4 1.4 0 0 1-1.4 1.4H3z" fill="#f2f6fa" stroke="#10304f" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M8 11.6l1.4 1.4M10.4 12.4l1.4 1.4M12.8 13l1.4 1.2" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />
    <path d="M17 11.4h3" stroke="#ffd95a" strokeWidth="1.4" strokeLinecap="round" />
  </>,
  glove: <>
    <path d="M7 11V4.6a1.4 1.4 0 0 1 2.8 0V10M9.8 10V3.4a1.4 1.4 0 0 1 2.8 0V10M12.6 10V4a1.4 1.4 0 0 1 2.8 0v6.4M15.4 10.4V6.4a1.4 1.4 0 0 1 2.8 0v6.6c0 2.4-.8 3.6-2 5V21H8.4v-3.4C6.6 16 5.2 14 4.2 12.2a1.5 1.5 0 0 1 2.6-1.4L7.6 12" fill="#b88a58" stroke="#3a2210" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round" />
    <rect x="8.2" y="17.6" width="8.4" height="3.6" rx="1" fill="#3a4a3a" stroke="#14201a" strokeWidth="1" />
    <path d="M9.4 6.2h4.4M8.6 12.2h7" stroke="#6a4420" strokeWidth=".8" />
  </>,
  amulet: <>
    <path d="M5 2.6c0 6 3 8.4 7 8.4s7-2.4 7-8.4" fill="none" stroke="#c9a85a" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="1.2 1.4" />
    <path d="M12 11v2" stroke="#c9a85a" strokeWidth="1.4" />
    <path d="M12 12.6 17 17l-5 4.8L7 17z" fill="#52c878" stroke="#14502a" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 12.6 17 17H7z" fill="#a8f0c0" />
    <path d="M9.6 16.4 12 14.2" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
  </>,
  bandage: <>
    <rect x="2.6" y="8.6" width="18.8" height="7.2" rx="3.6" transform="rotate(-30 12 12.2)" fill="#f2e6d0" stroke="#7a5a3a" strokeWidth="1.1" />
    <g transform="rotate(-30 12 12.2)"><rect x="9" y="8.6" width="6" height="7.2" fill="#e6d2b0" stroke="#7a5a3a" strokeWidth=".8" />
    <path d="M12 10v4M10 12h4" stroke="#d4483b" strokeWidth="1.6" strokeLinecap="round" /></g>
  </>,
  molotov: <>
    <path d="M10.4 7.2h3.2V10c2.6.8 4.2 2.8 4.2 5.6V19a2.2 2.2 0 0 1-2.2 2.2H8.4A2.2 2.2 0 0 1 6.2 19v-3.4c0-2.8 1.6-4.8 4.2-5.6z" fill="#5aa070" fillOpacity=".85" stroke="#14301c" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M6.2 15h11.6v4a2.2 2.2 0 0 1-2.2 2.2H8.4A2.2 2.2 0 0 1 6.2 19z" fill="#d8a02a" opacity=".85" />
    <path d="M12 7.2 11 4M12 7.2l1.6-3" stroke="#e8d6a0" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M12.4 1.2c1.6 1.2 2.4 2.4 1.8 3.8-.4.8-1.4 1-2 .4-.8-.8-.6-2.2.2-4.2z" fill="#ff8a2a" stroke="#a02a08" strokeWidth=".7" />
    <path d="M8.2 12.6 8 17" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinecap="round" />
  </>,
  grenade: <>
    <path d="M9.6 6h4.8v2.2c3 .8 5 3.2 5 6.4a7.4 7.4 0 0 1-14.8 0c0-3.2 2-5.6 5-6.4z" fill="#6f8a54" stroke="#1c2a12" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M6.4 11.6h11.2M5.2 15h13.6M6.2 18.2h11.6M12 8.2v13.4M8.6 8.8 8 20M15.4 8.8l.6 11.2" stroke="#2c3e1c" strokeWidth=".8" fill="none" />
    <rect x="9.4" y="3.8" width="5.2" height="2.6" rx=".8" fill="#9aa4ab" stroke="#2a3238" strokeWidth="1" />
    <path d="M14.6 4.6h3.6a2 2 0 0 1 2 2" stroke="#c9d0d6" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <circle cx="20.8" cy="9" r="1.9" fill="none" stroke="#c9d0d6" strokeWidth="1.2" />
    <path d="M8.4 12.6a5 5 0 0 0-1.4 3" stroke="#fff" strokeOpacity=".4" strokeWidth="1.2" strokeLinecap="round" fill="none" />
  </>,
  key: <>
    <circle cx="7.6" cy="9.4" r="5" fill="#ffd650" stroke="#7a4a08" strokeWidth="1.2" />
    <circle cx="7.6" cy="9.4" r="2" fill="#3a2008" opacity=".85" />
    <path d="M11.4 12.6 21 22M16.6 17.4l2.4-2.4M19 19.8l2-2" stroke="#ffd650" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M11.4 12.6 21 22" stroke="#7a4a08" strokeWidth=".7" strokeLinecap="round" />
    <path d="M4.8 7.4a3.4 3.4 0 0 1 2.8-1.6" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" fill="none" />
  </>,
};

/** Mẫu trang bị (GEAR.templates[].id) → biểu tượng; ô trang bị là phương án dự phòng. */
const GEAR_GLYPH: Record<string, IconName> = {
  knife: 'knife', club: 'club', sword: 'sword', axe: 'axe', spear: 'spear', gun: 'gun', bow: 'bow', crossbow: 'crossbow', flare: 'flare',
  ar: 'rifle', sniper: 'sniper', hmg: 'hmg', rpg: 'rpg', plasma: 'plasma',
  helm: 'helmet', visor: 'visor', vest: 'vest', jacket: 'jacket', plate: 'shield', boots: 'boots', runner: 'runner',
  ring: 'ring', bracer: 'glove', amulet: 'amulet', machete: 'knife', pistol: 'pistol', hatchet: 'axe', bandage: 'bandage', molotov: 'molotov', grenade: 'grenade',
};
const SLOT_GLYPH: Record<string, IconName> = {
  melee: 'sword', ranged: 'gun', sidearm: 'knife', helmet: 'helmet', armor: 'shield', boots: 'boots', accessory: 'ring', consumable: 'potion',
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

const EMOJI: Record<string, IconName> = { '🗝️': 'key', '💣': 'grenade', '🩹': 'bandage', '🍾': 'molotov', '🪙': 'gold', '💎': 'gem', '⚡': 'energy', '❤️': 'heart', '🎁': 'gift', '🧪': 'potion', '🍖': 'food', '🥫': 'food', '🔩': 'material', '🪵': 'material' };
/** Đổi emoji tiền tệ/năng lượng/máu/quà/thuốc trong dữ liệu (data/*.ts) sang biểu tượng SVG; emoji khác giữ nguyên. */
export function Glyph({ g, size = 30 }: { g: string; size?: number }) {
  const n = EMOJI[g];
  return n ? <Icon name={n} size={size} /> : <>{g}</>;
}

/** Rương vẽ bằng SVG, đổi màu theo loại rương; `open` = nắp mở + ánh sáng bên trong. */
export function ChestArt({ color, size = 64, open, glow = true }: { color: string; size?: number; open?: boolean; glow?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false" style={glow ? { filter: `drop-shadow(0 0 8px ${color}aa)` } : undefined}>
      <defs>
        <linearGradient id="chb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8a5a30" /><stop offset="1" stopColor="#4a2c14" /></linearGradient>
        <linearGradient id="chl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#a8703c" /><stop offset="1" stopColor="#6a4020" /></linearGradient>
      </defs>
      <ellipse cx="32" cy="57" rx="22" ry="4" fill="#000" opacity=".4" />
      {open && <path d="M14 30 L8 6 H56 L50 30z" fill={color} opacity=".35" />}
      <rect x="9" y="30" width="46" height="25" rx="4" fill="url(#chb)" stroke="#1e1008" strokeWidth="2" />
      <path d={open ? 'M9 30 L14 12 Q32 6 50 12 L55 30z' : 'M9 30V22a4 4 0 0 1 4-4h38a4 4 0 0 1 4 4v8z'} fill="url(#chl)" stroke="#1e1008" strokeWidth="2" strokeLinejoin="round" transform={open ? 'translate(0 -12)' : undefined} />
      <rect x="9" y="30" width="46" height="5" fill={color} stroke="#1e1008" strokeWidth="1.5" />
      <rect x="14" y="30" width="5" height="25" fill={color} opacity=".85" /><rect x="45" y="30" width="5" height="25" fill={color} opacity=".85" />
      <rect x="27" y="29" width="10" height="12" rx="2.5" fill="#ffe27a" stroke="#6a4208" strokeWidth="1.6" />
      <circle cx="32" cy="34" r="2" fill="#6a4208" /><rect x="31.2" y="34" width="1.6" height="4" fill="#6a4208" />
      <path d="M12 38h2M50 38h2M12 48h2M50 48h2" stroke="#fff" strokeOpacity=".4" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
