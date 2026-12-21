import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { TIERS } from '@/core/balance';
import { characterOf, frameOf, type CharacterPalette } from '@/data/cosmetics';
import { getOutfit, lookOf } from '@/data/characters';
import { appearanceOf, plainAppearance, type Appearance } from '@/systems/appearance';
import { useGame } from '@/store/gameStore';
import { CharacterCanvas } from './CharacterCanvas';

/**
 * Chân dung (đầu + vai) vẽ bằng CharacterRenderer — cùng bộ vẽ với Căn cứ/Túi đồ/Raid. Nền huy hiệu bằng CSS gradient.
 * `own` = người chơi (có trang bị đang mặc); còn lại = hình không trang bị, tóc suy ra từ id.
 */
export function Portrait({ pal, kind, tierColor, className, female, A, animate = false, outfitId = '' }: { pal: CharacterPalette; kind: string; tierColor?: string; className?: string; female?: boolean; A?: Appearance; animate?: boolean; outfitId?: string }) {
  const edge = tierColor ?? pal.accent;
  const app = useMemo(() => A ?? plainAppearance(pal, kind, female ? 'female' : 'male', edge, undefined, outfitId), [A, pal, kind, female, edge, outfitId]);
  return (
    <span className={className} style={{ display: 'block', width: '100%', height: '100%', background: `radial-gradient(circle at 50% 38%, ${edge}66, #10160f 78%)` }}>
      <CharacterCanvas A={app} crop="bust" animate={animate} />
    </span>
  );
}

const imgOk = (u?: string): u is string => !!u && (/^data:image\//.test(u) || /^https?:\/\//.test(u));

/** Avatar tròn: ảnh thật (nếu có & tải được) hoặc chân dung nhân vật đầy đủ; khung (frameId) bao quanh. */
export function Avatar({ frameId, characterId, size = 44, imageUrl, outfitId, female, own }: { frameId?: string; characterId?: string; size?: number | string; imageUrl?: string; outfitId?: string; female?: boolean; own?: boolean }) {
  const f = frameOf(frameId ?? '');
  const o = getOutfit(outfitId ?? '');
  const c = o ? lookOf(characterId ?? '', o.id) : characterOf(characterId ?? '');
  const [bad, setBad] = useState(false);
  const me = useGame((g) => (own ? g : null));
  const A = me ? appearanceOf(me) : undefined;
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
          : <Portrait pal={c} kind={characterId ?? ''} tierColor={o ? TIERS[o.tier].color : undefined} female={female} A={A} animate={!!own} outfitId={o?.id} />}
      </span>
    </span>
  );
}
