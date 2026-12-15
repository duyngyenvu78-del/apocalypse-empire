import type { CSSProperties } from 'react';
import { characterOf, frameOf } from '@/data/cosmetics';

/** Avatar dựng từ bảng màu: khung (frameId) bao quanh nhân vật (characterId). */
export function Avatar({ frameId, characterId, size = 44, imageUrl }: { frameId?: string; characterId?: string; size?: number | string; imageUrl?: string }) {
  const f = frameOf(frameId ?? '');
  const c = characterOf(characterId ?? '');
  const style = {
    width: size, height: size,
    '--f1': f.c1, '--f2': f.c2, '--fglow': f.glow,
    '--body': c.body, '--skin': c.skin, '--hair': c.hair, '--accent': c.accent,
  } as CSSProperties;
  return (
    <span className={`avatar ${f.anim ?? 'none'}`} style={style} aria-hidden>
      <span className="avatar-in">
        {imageUrl?.startsWith('data:image/') ? <img src={imageUrl} alt="" draggable={false} /> : (
          <>
            <i className="av-body" />
            <i className="av-head" />
            <i className="av-hair" />
          </>
        )}
      </span>
    </span>
  );
}
