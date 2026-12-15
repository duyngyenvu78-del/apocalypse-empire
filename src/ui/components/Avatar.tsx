import { useEffect, useId, useState, type CSSProperties } from 'react';
import { TIERS } from '@/core/balance';
import { characterOf, frameOf, type CharacterPalette } from '@/data/cosmetics';
import { getOutfit, lookOf } from '@/data/characters';

/** Kiểu đầu/mũ theo nhân vật (cả id nhân vật lẫn id skin cũ như char_hunter của bot BXH). */
type Headgear = 'hair' | 'helmet' | 'cap' | 'hardhat' | 'hat' | 'visor';
const HEADGEAR: Record<string, Headgear> = {
  survivor: 'hair', char_default: 'hair', soldier: 'helmet', medic: 'cap', char_medic: 'cap', engineer: 'hardhat', hunter: 'hat', char_hunter: 'hat', char_cyber: 'visor',
};
const FALLBACK: Headgear[] = ['hair', 'helmet', 'cap', 'hardhat', 'hat'];
const headgearOf = (id: string): Headgear => HEADGEAR[id] ?? FALLBACK[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % FALLBACK.length]!;

const shade = (hex: string, k: number): string => {
  const n = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * k)));
  return /^#[0-9a-f]{6}$/i.test(hex) ? `rgb(${n(0)},${n(1)},${n(2)})` : hex;
};

/**
 * Chân dung nhân vật vẽ bằng SVG (không phụ thuộc CSS): nền huy hiệu, vai giáp, cổ, đầu, mắt, tóc/mũ.
 * Dùng cho avatar vòng tròn lẫn thẻ trưng bày lớn (viewBox 100×100, phủ kín khung chứa).
 */
export function Portrait({ pal, kind, tierColor, className, female }: { pal: CharacterPalette; kind: string; tierColor?: string; className?: string; female?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const gear = headgearOf(kind);
  const edge = tierColor ?? pal.accent;
  const skinD = shade(pal.skin, 0.82), bodyD = shade(pal.body, 0.7), bodyL = shade(pal.body, 1.2);
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true" focusable="false" style={{ display: 'block' }}>
      <defs>
        <radialGradient id={`bg${uid}`} cx="50%" cy="38%" r="75%"><stop offset="0" stopColor={shade(edge, 0.55)} /><stop offset="1" stopColor="#10160f" /></radialGradient>
        <linearGradient id={`bd${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={bodyL} /><stop offset="1" stopColor={bodyD} /></linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#bg${uid})`} />
      {/* Huy hiệu nền: tia sáng + khiên mờ */}
      <g opacity=".22" stroke={edge} strokeWidth="1.6"><path d="M50 50 0 10M50 50 30 0M50 50 70 0M50 50 100 10M50 50 0 50M50 50 100 50" /></g>
      <path d="M50 8 82 20v26c0 20-14 32-32 40C32 78 18 66 18 46V20z" fill="none" stroke={edge} strokeOpacity=".35" strokeWidth="2" />
      {female && <path d="M30 40c-4 24 0 44 8 52h24c8-8 12-28 8-52-6-14-34-14-40 0z" fill={shade(pal.hair, 0.65)} />}
      {/* Vai & giáp */}
      <path d="M8 104C8 82 20 72 38 69h24c18 3 30 13 30 35z" fill={`url(#bd${uid})`} stroke="#000" strokeOpacity=".5" strokeWidth="1.4" />
      <ellipse cx="22" cy="78" rx="12" ry="7" fill={pal.accent} stroke="#000" strokeOpacity=".5" strokeWidth="1.2" transform="rotate(-18 22 78)" />
      <ellipse cx="78" cy="78" rx="12" ry="7" fill={pal.accent} stroke="#000" strokeOpacity=".5" strokeWidth="1.2" transform="rotate(18 78 78)" />
      <path d="M36 69 50 88 64 69" fill="none" stroke={pal.accent} strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M42 90h16M38 96h24" stroke="#000" strokeOpacity=".28" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="50" cy="90" r="3" fill={edge} stroke="#000" strokeOpacity=".5" strokeWidth=".8" />
      {/* Cổ + đầu */}
      <rect x="43" y="58" width="14" height="14" rx="4" fill={skinD} />
      <ellipse cx="34.6" cy="47" rx="3" ry="5" fill={skinD} /><ellipse cx="65.4" cy="47" rx="3" ry="5" fill={skinD} />
      <ellipse cx="50" cy="45" rx="16.5" ry="19" fill={pal.skin} stroke="#000" strokeOpacity=".35" strokeWidth="1.2" />
      {/* Mắt, mày, miệng */}
      <path d="M38.4 41.6q4-2.4 8 0M53.6 41.6q4-2.4 8 0" stroke={shade(pal.hair, 0.7)} strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <ellipse cx="42.4" cy="46" rx="3.2" ry="3.6" fill="#fff" /><ellipse cx="57.6" cy="46" rx="3.2" ry="3.6" fill="#fff" />
      <circle cx="42.8" cy="46.4" r="1.9" fill="#1a1410" /><circle cx="57.2" cy="46.4" r="1.9" fill="#1a1410" />
      <circle cx="43.4" cy="45.6" r=".7" fill="#fff" /><circle cx="57.8" cy="45.6" r=".7" fill="#fff" />
      <path d="M50 48.4v5.2" stroke={skinD} strokeWidth="1.4" strokeLinecap="round" />
      {female && <path d="M39.4 40.4l-2-1.6M60.6 40.4l2-1.6" stroke="#120c08" strokeWidth="1.6" strokeLinecap="round" />}
      <path d="M44.8 57.2q5.2 2.8 10.4 0" stroke={female ? '#c4505c' : '#7a3a2a'} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      {/* Tóc / mũ */}
      {gear === 'hair' && <path d="M33 44c-1-14 6-22 17-22s18 8 17 22c-2-7-5-10-9-11-5 3-13 3-19 0-3 1-5 5-6 11z" fill={pal.hair} stroke="#000" strokeOpacity=".4" strokeWidth="1" />}
      {gear === 'helmet' && <>
        <path d="M31 44c-1-17 8-27 19-27s20 10 19 27H31z" fill={pal.body} stroke="#000" strokeOpacity=".55" strokeWidth="1.3" />
        <path d="M31 44c-1-17 8-27 19-27v27z" fill="#fff" opacity=".12" />
        <rect x="31" y="35" width="38" height="5" fill={pal.accent} stroke="#000" strokeOpacity=".4" strokeWidth=".8" />
        <path d="M33 44v8M67 44v8" stroke={pal.accent} strokeWidth="2.4" strokeLinecap="round" />
      </>}
      {gear === 'cap' && <>
        <path d="M32 40c0-13 8-20 18-20s18 7 18 20z" fill="#f2f4f0" stroke="#000" strokeOpacity=".4" strokeWidth="1.2" />
        <path d="M30 40h40v3.4H30z" fill="#dfe3dc" stroke="#000" strokeOpacity=".3" strokeWidth=".8" />
        <path d="M50 24.6v10M45 29.6h10" stroke={pal.accent} strokeWidth="3" strokeLinecap="round" />
      </>}
      {gear === 'hardhat' && <>
        <path d="M31 40c0-15 8-23 19-23s19 8 19 23z" fill={pal.accent} stroke="#000" strokeOpacity=".5" strokeWidth="1.3" />
        <path d="M44 17.4h12v12H44z" fill="#fff" opacity=".18" />
        <path d="M26 40.6h48c0 2-2 3-4 3H30c-2 0-4-1-4-3z" fill={shade(pal.accent, 0.75)} stroke="#000" strokeOpacity=".45" strokeWidth="1" />
        <circle cx="50" cy="27" r="3.2" fill="#fffbe0" stroke="#000" strokeOpacity=".4" strokeWidth=".8" />
      </>}
      {gear === 'hat' && <>
        <path d="M33 38c0-12 7-18 17-18s17 6 17 18z" fill={pal.accent} stroke="#000" strokeOpacity=".5" strokeWidth="1.2" />
        <path d="M33 33.4h34v3.6H33z" fill={pal.hair} stroke="#000" strokeOpacity=".4" strokeWidth=".8" />
        <path d="M18 40.6c10-5 54-5 64 0-4 4-14 3-32 3s-28 1-32-3z" fill={shade(pal.accent, 0.85)} stroke="#000" strokeOpacity=".5" strokeWidth="1.2" />
      </>}
      {gear === 'visor' && <>
        <path d="M33 44c-1-14 6-24 17-24s18 10 17 24c-2-7-5-10-9-11H42c-4 1-7 4-9 11z" fill={pal.hair} stroke="#000" strokeOpacity=".4" strokeWidth="1" />
        <rect x="35" y="41.4" width="30" height="8" rx="4" fill={pal.hair} fillOpacity=".85" stroke={pal.accent} strokeWidth="1.8" />
        <path d="M39 44.4h10" stroke="#fff" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" />
      </>}
    </svg>
  );
}

const imgOk = (u?: string): u is string => !!u && (/^data:image\//.test(u) || /^https?:\/\//.test(u));

/** Avatar tròn: ảnh thật (nếu có & tải được) hoặc chân dung nhân vật đầy đủ; khung (frameId) bao quanh. */
export function Avatar({ frameId, characterId, size = 44, imageUrl, outfitId, female }: { frameId?: string; characterId?: string; size?: number | string; imageUrl?: string; outfitId?: string; female?: boolean }) {
  const f = frameOf(frameId ?? '');
  const o = getOutfit(outfitId ?? '');
  const c = o ? lookOf(characterId ?? '', o.id) : characterOf(characterId ?? '');
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [imageUrl]);
  const style = {
    width: size, height: size, ...(o ? { filter: `drop-shadow(0 0 5px rgba(${o.fx.aura},.9))` } : {}),
    '--f1': f.c1, '--f2': f.c2, '--fglow': f.glow,
  } as CSSProperties;
  return (
    <span className={`avatar ${f.anim ?? 'none'}`} style={style} aria-hidden>
      <span className="avatar-in">
        {imgOk(imageUrl) && !bad
          ? <img src={imageUrl} alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />
          : <Portrait pal={c} kind={characterId ?? ''} tierColor={o ? TIERS[o.tier].color : undefined} female={female} />}
      </span>
    </span>
  );
}
