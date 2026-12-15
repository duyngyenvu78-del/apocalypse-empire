import { useId } from 'react';
import type { Appearance } from '@/systems/appearance';

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
/** Làm tối (k<1) / sáng (k>1) màu hex. */
const shade = (hex: string, k: number): string => /^#[0-9a-f]{6}$/i.test(hex)
  ? `rgb(${[0, 1, 2].map((i) => clamp(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * k)).join(',')})` : hex;

/**
 * Nhân vật TOÀN THÂN vẽ SVG từ `Appearance` (cùng nguồn với Canvas Căn cứ/Bản đồ/Công trình/Raid).
 * Nam: vai rộng, hàm vuông, tóc ngắn/gai/rẽ lệch. Nữ: vai nhỏ, eo thon, hông nở, mắt có mi, môi, tóc đuôi ngựa/dài/bob.
 * Mũ, áo giáp, giày, phụ kiện, vũ khí phụ (bao hông) và vũ khí chính cầm tay đều theo trang bị đang mặc.
 */
export function HeroFigure({ A, className = '' }: { A: Appearance; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const F = A.gender === 'female', P = A.pal, G = A.gear, rim = A.rim;
  const skin = P.skin, skinD = shade(skin, 0.8), hair = P.hair, hairD = shade(hair, 0.62), hairL = shade(hair, 1.35);
  const sh = F ? 38 : 47, chest = F ? 33 : 41, waist = F ? 23 : 31, hip = F ? 37 : 35;
  const L = (x: number) => 100 - x, R = (x: number) => 100 + x;
  const torso = `M${L(sh)} 116 Q100 104 ${R(sh)} 116 L${R(chest)} 162 L${R(waist)} 206 Q${R(waist + 4)} 228 ${R(hip)} 248 L${L(hip)} 248 Q${L(waist + 4)} 228 ${L(waist)} 206 L${L(chest)} 162 Z`;
  const armor = G.armor, boot = G.boots ?? '#1b1814', bootEdge = G.boots ?? '#0c0b09';
  const aw = F ? 12 : 15; // bề ngang cánh tay
  const hand = { x: R(sh + 15), y: 214 };
  const face = F
    ? 'M81 52 Q81 35 100 33 Q119 35 119 52 L117 68 Q113 88 100 96 Q87 88 83 68 Z'
    : 'M79 52 Q79 35 100 33 Q121 35 121 52 L121 70 Q116 90 100 95 Q84 90 79 70 Z';

  const hairBack = F ? (
    A.hairStyle === 1 ? <path d="M75 50 Q68 104 73 182 Q100 196 127 182 Q132 104 125 50 Z" fill={hairD} />
      : A.hairStyle === 2 ? <path d="M75 52 Q70 92 79 104 L121 104 Q130 92 125 52 Z" fill={hairD} />
        : <g><path d="M118 44 Q156 50 152 104 Q150 138 136 160 Q142 112 124 84 Z" fill={hairD} /><path d="M126 52 Q148 62 146 100" stroke={hairL} strokeWidth="1.4" fill="none" opacity=".5" /></g>
  ) : null;

  const hairFront = (() => {
    const cap = <path d={F ? 'M79 58 Q77 28 100 25 Q123 28 121 58 Q111 38 100 40 Q89 38 79 58 Z' : 'M78 56 Q76 27 100 25 Q124 27 122 56 Q116 40 100 38 Q84 40 78 56 Z'} fill={hair} />;
    if (F) {
      if (A.hairStyle === 1) return <g>{cap}<path d="M79 56 Q74 96 80 140 L87 138 Q84 98 87 66 Z" fill={hair} /><path d="M121 56 Q126 96 120 140 L113 138 Q116 98 113 66 Z" fill={hair} /><path d="M100 26 Q96 34 88 44" stroke={hairL} strokeWidth="1.6" fill="none" opacity=".6" /></g>;
      if (A.hairStyle === 2) return <g><path d="M77 58 Q74 24 100 23 Q126 24 123 58 L123 52 Q100 42 77 52 Z" fill={hair} /><path d="M77 52 Q75 80 82 100 L88 98 Q84 80 86 60 Z" fill={hair} /><path d="M123 52 Q125 80 118 100 L112 98 Q116 80 114 60 Z" fill={hair} /></g>;
      return <g>{cap}<circle cx="123" cy="50" r="3.4" fill={rim} stroke="#000" strokeOpacity=".4" /><path d="M100 26 Q96 34 88 44" stroke={hairL} strokeWidth="1.6" fill="none" opacity=".6" /></g>;
    }
    if (A.hairStyle === 1) return <g>{cap}<path d="M80 38 L82 15 L93 31 L100 10 L107 31 L118 15 L120 38 Z" fill={hair} /></g>;
    if (A.hairStyle === 2) return <g><path d="M78 56 Q76 26 104 25 Q126 27 122 56 Q114 36 92 42 Q84 46 78 56 Z" fill={hair} /><path d="M104 26 Q90 30 84 46" stroke={hairL} strokeWidth="1.6" fill="none" opacity=".6" /></g>;
    return <g>{cap}<path d="M78 56 L78 68 L83 62 Z M122 56 L122 68 L117 62 Z" fill={hair} /></g>;
  })();

  const weapon = (() => {
    const m = G.main;
    if (!m) return null;
    const c = m.color;
    const { x, y } = hand;
    if (m.type === 'gun') return <g transform={`rotate(-14 ${x} ${y})`}><rect x={x - 62} y={y - 9} width="120" height="11" rx="3" fill="#15171b" stroke={c} strokeWidth="1.2" /><rect x={x + 26} y={y - 17} width="30" height="8" rx="2" fill="#23262b" /><rect x={x - 66} y={y - 11} width="16" height="15" rx="3" fill="#2b2118" /><rect x={x - 12} y={y + 1} width="9" height="20" rx="2" fill="#15171b" /><rect x={x + 50} y={y - 6} width="14" height="5" fill={c} /></g>;
    if (m.type === 'sword') return <g transform={`rotate(14 ${x} ${y})`}><rect x={x - 5} y={y - 4} width="10" height="26" rx="3" fill="#2b1b10" /><rect x={x - 17} y={y - 10} width="34" height="7" rx="2" fill={c} /><path d={`M${x} ${y - 10} L${x - 5} ${y - 120} L${x} ${y - 134} L${x + 5} ${y - 120} Z`} fill="#dfe6ec" stroke={c} strokeWidth="1.2" /><path d={`M${x} ${y - 10} L${x} ${y - 130}`} stroke="#9aa6b0" strokeWidth="1" /></g>;
    if (m.type === 'knife') return <g transform={`rotate(24 ${x} ${y})`}><rect x={x - 4} y={y - 4} width="8" height="20" rx="2" fill="#2b1b10" /><rect x={x - 11} y={y - 8} width="22" height="5" rx="2" fill={c} /><path d={`M${x} ${y - 8} L${x - 5} ${y - 52} L${x} ${y - 66} L${x + 5} ${y - 52} Z`} fill="#dfe6ec" stroke={c} strokeWidth="1.1" /></g>;
    return <g transform={`rotate(12 ${x} ${y})`}><rect x={x - 6} y={y - 104} width="13" height="128" rx="6" fill="#5a3d24" stroke={c} strokeWidth="1.4" /><circle cx={x} cy={y - 106} r="15" fill="#46301c" stroke={c} strokeWidth="1.6" /><path d={`M${x - 8} ${y - 112} l-5 -7 M${x + 8} ${y - 112} l5 -7 M${x} ${y - 120} v-8`} stroke={c} strokeWidth="2" /></g>;
  })();

  return (
    <svg className={`hero-svg ${className}`} viewBox="0 0 200 380" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`b${uid}`} x1="0" x2="1"><stop offset="0" stopColor={shade(P.body, 1.25)} /><stop offset=".6" stopColor={P.body} /><stop offset="1" stopColor={shade(P.body, 0.6)} /></linearGradient>
        <linearGradient id={`a${uid}`} x1="0" x2="1"><stop offset="0" stopColor={armor ? shade(armor, 1.3) : '#000'} /><stop offset="1" stopColor={armor ? shade(armor, 0.55) : '#000'} /></linearGradient>
        <linearGradient id={`l${uid}`} x1="0" x2="1"><stop offset="0" stopColor={shade(P.legs, 1.2)} /><stop offset="1" stopColor={shade(P.legs, 0.62)} /></linearGradient>
        <radialGradient id={`f${uid}`} cx=".4" cy=".35" r=".8"><stop offset="0" stopColor={shade(skin, 1.08)} /><stop offset="1" stopColor={skinD} /></radialGradient>
      </defs>
      <ellipse cx="100" cy="371" rx="62" ry="7" fill="#000" opacity=".5" />
      <g className="hero-breath">
        {hairBack}
        {/* chân + giày */}
        <path d={`M${L(hip)} 238 H${R(hip)} L${R(hip) - 2} 262 L100 272 L${L(hip) + 2} 262 Z`} fill={shade(P.legs, 0.85)} />
        <path d={`M${L(hip)} 244 L${L(hip) + 7} 342 L94 342 L100 260 Z`} fill={`url(#l${uid})`} />
        <path d={`M100 260 L106 342 L${R(hip) - 7} 342 L${R(hip)} 244 Z`} fill={shade(P.legs, 0.78)} />
        <path d="M66 336 H96 L97 358 Q97 367 88 367 H60 Q53 367 56 358 Z" fill={boot} stroke={bootEdge} strokeWidth="1.2" />
        <path d="M104 336 H134 L144 358 Q147 367 140 367 H112 Q103 367 103 358 Z" fill={boot} stroke={bootEdge} strokeWidth="1.2" />
        <path d="M58 360 H96 M104 360 H141" stroke="#000" strokeOpacity=".4" strokeWidth="2.4" />
        {G.boots && <path d="M68 340 H94 M106 340 H132" stroke={rim} strokeWidth="1.6" opacity=".8" />}
        {/* vũ khí phụ ở đùi */}
        {G.side && (G.side.type === 'gun'
          ? <g><rect x={L(hip) + 2} y="252" width="16" height="30" rx="3" fill="#1b1d20" stroke={G.side.color} strokeWidth="1" /><rect x={L(hip) + 4} y="256" width="12" height="9" rx="1.5" fill={G.side.color} /></g>
          : <g><rect x={L(hip) + 5} y="252" width="9" height="34" rx="3" fill="#2b1b10" stroke={G.side.color} strokeWidth="1" /><rect x={L(hip) + 3} y="250" width="13" height="5" rx="1.5" fill={G.side.color} /></g>)}
        {/* tay trái (rủ xuống) */}
        <g strokeLinecap="round">
          <path d={`M${L(sh) + 5} 124 L${L(sh) - 3} 172`} stroke={shade(P.body, 0.8)} strokeWidth={aw} fill="none" />
          <path d={`M${L(sh) - 3} 172 L${L(sh) - 9} 214`} stroke={skinD} strokeWidth={aw - 3} fill="none" />
          <circle cx={L(sh) - 10} cy="218" r={aw / 2 + 1} fill={skin} />
        </g>
        {/* thân áo */}
        <path d={torso} fill={`url(#b${uid})`} stroke="#000" strokeOpacity=".35" strokeWidth="1.2" />
        <path d={`M100 112 L100 244`} stroke="#000" strokeOpacity=".28" strokeWidth="1.6" />
        <path d={`M${L(sh - 6)} 124 Q100 140 ${R(sh - 6)} 124`} stroke={P.accent} strokeWidth="3.2" fill="none" strokeLinecap="round" />
        {F && <path d="M80 160 Q90 172 100 164 Q110 172 120 160" stroke="#000" strokeOpacity=".22" strokeWidth="1.4" fill="none" />}
        {armor && (
          <g>
            <path d={F ? 'M68 118 Q100 107 132 118 L128 168 Q100 182 72 168 Z' : 'M62 118 Q100 106 138 118 L134 172 Q100 188 66 172 Z'} fill={`url(#a${uid})`} stroke={rim} strokeWidth="1.4" strokeOpacity=".85" />
            <path d={`M${F ? 74 : 70} 142 Q100 154 ${F ? 126 : 130} 142`} stroke="#000" strokeOpacity=".4" strokeWidth="1.6" fill="none" />
            <ellipse cx={L(sh) + 2} cy="122" rx={F ? 14 : 18} ry="11" fill={`url(#a${uid})`} stroke={rim} strokeWidth="1.2" />
            <ellipse cx={R(sh) - 2} cy="122" rx={F ? 14 : 18} ry="11" fill={`url(#a${uid})`} stroke={rim} strokeWidth="1.2" />
            <path d={`M${F ? 78 : 76} 176 H${F ? 122 : 124}`} stroke={armor} strokeWidth="5" strokeLinecap="round" opacity=".9" />
          </g>
        )}
        {/* thắt lưng + phụ kiện */}
        <rect x={L(hip) - 1} y="232" width={hip * 2 + 2} height="10" rx="3" fill="#15130f" stroke="#000" strokeOpacity=".4" />
        <rect x="92" y="231" width="16" height="12" rx="2.5" fill={G.accessory ?? P.accent} stroke="#000" strokeOpacity=".5" />
        {G.accessory && <g><path d={`M${L(sh - 8)} 120 L${R(sh - 10)} 236`} stroke={G.accessory} strokeWidth="6" strokeOpacity=".85" /><circle cx="100" cy="150" r="7" fill={G.accessory} stroke="#000" strokeOpacity=".5" /><circle cx="100" cy="150" r="13" fill={G.accessory} opacity=".25" className="inv-pulse" /></g>}
      </g>
      {/* cổ + đầu */}
      <g className="hero-look">
        <path d={F ? 'M91 86 H109 V112 Q100 118 91 112 Z' : 'M87 86 H113 V112 Q100 120 87 112 Z'} fill={skinD} />
        <ellipse cx="79" cy="60" rx="3.2" ry="6" fill={skinD} /><ellipse cx="121" cy="60" rx="3.2" ry="6" fill={skinD} />
        <path d={face} fill={`url(#f${uid})`} stroke="#000" strokeOpacity=".4" strokeWidth="1.2" />
        {F ? (
          <g>
            <path d="M84 54 Q91 49 97 54 M103 54 Q109 49 116 54" stroke={hairD} strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <ellipse cx="91" cy="62" rx="4.8" ry="3.6" fill="#fff" /><ellipse cx="109" cy="62" rx="4.8" ry="3.6" fill="#fff" />
            <circle cx="91.4" cy="62.2" r="2.7" fill="#4a2f1c" /><circle cx="108.6" cy="62.2" r="2.7" fill="#4a2f1c" />
            <circle cx="91.4" cy="62.2" r="1.2" fill="#0c0806" /><circle cx="108.6" cy="62.2" r="1.2" fill="#0c0806" />
            <circle cx="92.4" cy="61" r=".8" fill="#fff" /><circle cx="109.6" cy="61" r=".8" fill="#fff" />
            <path d="M85.6 59.6 Q91 56.4 96.6 59.6 M103.4 59.6 Q109 56.4 114.4 59.6" stroke="#120c08" strokeWidth="1.7" fill="none" strokeLinecap="round" />
            <path d="M97 70 Q100 74 103 70" stroke={skinD} strokeWidth="1.4" fill="none" strokeLinecap="round" />
            <path d="M92.5 80.5 Q100 85 107.5 80.5 Q100 83 92.5 80.5 Z" fill="#c4505c" stroke="#9c3a46" strokeWidth="1" />
            <ellipse cx="85" cy="72" rx="4.5" ry="2.6" fill="#e0707a" opacity=".22" /><ellipse cx="115" cy="72" rx="4.5" ry="2.6" fill="#e0707a" opacity=".22" />
          </g>
        ) : (
          <g>
            <path d="M82 54 L96 51.6 M104 51.6 L118 54" stroke={hairD} strokeWidth="2.6" fill="none" strokeLinecap="round" />
            <ellipse cx="90.5" cy="61.6" rx="4.4" ry="3" fill="#fff" /><ellipse cx="109.5" cy="61.6" rx="4.4" ry="3" fill="#fff" />
            <circle cx="90.8" cy="61.8" r="2.4" fill="#3a2a1c" /><circle cx="109.2" cy="61.8" r="2.4" fill="#3a2a1c" />
            <circle cx="90.8" cy="61.8" r="1.1" fill="#0c0806" /><circle cx="109.2" cy="61.8" r="1.1" fill="#0c0806" />
            <path d="M85.6 58.6 H95.4 M104.6 58.6 H114.4" stroke="#120c08" strokeWidth="1.4" opacity=".6" />
            <path d="M99 62 L96.6 73 Q100 75.6 103.4 73 L101 62" stroke={skinD} strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            <path d="M93 82 Q100 85 107 82" stroke="#6a3022" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d="M84 76 Q86 90 100 94 Q114 90 116 76 Q108 90 100 90 Q92 90 84 76 Z" fill="#000" opacity=".1" />
          </g>
        )}
        {G.helmet ? (
          <g>
            <path d="M76 60 Q73 22 100 20 Q127 22 124 60 L124 64 L76 64 Z" fill={G.helmet} stroke="#000" strokeOpacity=".55" strokeWidth="1.4" />
            <path d="M76 60 Q73 22 100 20 L100 64 L76 64 Z" fill="#fff" opacity=".13" />
            <rect x="75" y="50" width="50" height="8" rx="2" fill="#000" opacity=".45" /><rect x="75" y="50" width="50" height="3" fill={rim} opacity=".8" />
            <path d="M78 64 V84 M122 64 V84" stroke={shade(G.helmet, 0.7)} strokeWidth="3.4" strokeLinecap="round" />
            <path d="M100 21 V50" stroke="#000" strokeOpacity=".3" strokeWidth="2" />
          </g>
        ) : hairFront}
      </g>
      {/* tay phải + vũ khí chính */}
      <g>
        {weapon}
        <g strokeLinecap="round">
          <path d={`M${R(sh) - 5} 124 L${R(sh) + 7} 168`} stroke={shade(P.body, 0.95)} strokeWidth={aw} fill="none" />
          <path d={`M${R(sh) + 7} 168 L${hand.x} ${hand.y - 4}`} stroke={skin} strokeWidth={aw - 3} fill="none" />
          <circle cx={hand.x} cy={hand.y} r={aw / 2 + 1.5} fill={skin} stroke="#000" strokeOpacity=".3" />
        </g>
        {armor && <ellipse cx={R(sh) - 2} cy="124" rx={F ? 14 : 18} ry="11" fill={`url(#a${uid})`} stroke={rim} strokeWidth="1.2" />}
      </g>
    </svg>
  );
}
