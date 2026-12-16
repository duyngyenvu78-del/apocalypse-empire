import { useEffect, useRef, useState } from 'react';
import { useGame } from '@/store/gameStore';
import { isWeakDevice } from '../format';
import { CharacterCanvas } from './CharacterCanvas';
import { appearanceOf } from '@/systems/appearance';
import type { AnimName, ViewHandle } from '../three/viewer';

const BASE = `${import.meta.env.BASE_URL}models/`;
const probed = new Map<string, Promise<boolean>>();
/** Kiểm tra file GLB có thật (tránh nạp Three.js khi chưa có model; dev server trả index.html cho file thiếu). */
const exists = (url: string): Promise<boolean> => {
  let p = probed.get(url);
  if (!p) {
    p = fetch(url, { method: 'HEAD' }).then((r) => r.ok && !/text\/html/i.test(r.headers.get('content-type') ?? '')).catch(() => false);
    probed.set(url, p);
  }
  return p;
};
async function resolveModel(id: string): Promise<string | null> {
  for (const u of [`${BASE}${id}.glb`, `${BASE}character.glb`]) if (await exists(u)) return u;
  return null;
}

const ANIMS: [AnimName, string][] = [['idle', 'Đứng'], ['walk', 'Đi'], ['run', 'Chạy'], ['attack', 'Đánh']];

/** Nhân vật 3D (nạp lười). Không có GLB / WebGL lỗi / đồ họa Thấp → ảnh 2D (Avatar); `optional` = không hiện gì thay thế (nơi đã có ảnh 2D sẵn). */
export function Character3D({ characterId, outfitId = '', height = 180, controls = false, optional = false }: { characterId: string; outfitId?: string; frameId?: string; height?: number; controls?: boolean; optional?: boolean }) {
  const quality = useGame((g) => g.settings.quality);
  const game = useGame((g) => g);
  const low = quality === 'low' || (quality === 'auto' && isWeakDevice());
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<ViewHandle | null>(null);
  const look = useRef({ characterId, outfitId });
  look.current = { characterId, outfitId };
  const [ok, setOk] = useState(false);
  const [clips, setClips] = useState<AnimName[]>([]);

  useEffect(() => {
    if (low) return;
    let dead = false, h: ViewHandle | undefined;
    (async () => {
      const url = await resolveModel(characterId);
      if (!url || dead || !host.current) return;
      const v = await import('../three/viewer');
      const hd = await v.mountView(host.current, url, look.current);
      if (dead) { hd.dispose(); return; }
      h = hd; handle.current = hd; setClips(hd.clips); setOk(true);
    })().catch(() => { if (!dead) setOk(false); });
    return () => { dead = true; h?.dispose(); handle.current = null; setOk(false); setClips([]); };
  }, [low, characterId]);

  useEffect(() => { handle.current?.setLook({ characterId, outfitId }); }, [characterId, outfitId]);

  return (
    <div className="c3d" style={{ height: ok || !optional ? height : 0 }}>
      {!ok && !optional && <div className="c3d-fb" style={{ width: '100%', height: '100%' }}><CharacterCanvas A={appearanceOf(game, { charId: characterId, outfitId })} /></div>}
      <div ref={host} className="c3d-host" />
      {ok && controls && clips.length > 1 && (
        <div className="c3d-ctl">{ANIMS.filter(([a]) => clips.includes(a)).map(([a, t]) => <button key={a} className="btn sm" onClick={() => handle.current?.play(a)}>{t}</button>)}</div>
      )}
    </div>
  );
}
