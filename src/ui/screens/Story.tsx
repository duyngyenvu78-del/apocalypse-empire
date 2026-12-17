import { useEffect, useRef, useState } from 'react';
import { playSfx } from '@/audio/audio';
import { STORY_SCENES } from '@/data/story';
import { SilhouetteArt } from '../components/SilhouetteArt';
import { enterFullscreenLandscape } from '../format';

const LAST = STORY_SCENES.length - 1;
const CPS = 34; // ký tự / giây
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Cốt truyện 3 cảnh: tranh bóng đen động + chữ máy đánh chữ. Chạm 1: hiện đủ dòng; chạm 2: sang cảnh kế. */
export function Story({ onStart, replay = false }: { onStart: () => void; replay?: boolean }) {
  const [scene, setScene] = useState(0);
  const [n, setN] = useState(0);
  const noMotion = useRef(reduced()).current;
  const sc = STORY_SCENES[scene];
  const total = sc.lines.join('').length;
  const done = n >= total;

  useEffect(() => {
    if (noMotion) { setN(total); return; }
    setN(0);
    const t0 = performance.now();
    let shown = 0;
    const id = setInterval(() => {
      const k = Math.min(total, Math.floor(((performance.now() - t0) / 1000) * CPS));
      if (k > shown) { if (sc.lines.join('')[k - 1]?.trim()) playSfx('type'); shown = k; }
      setN(k);
      if (k >= total) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [scene, total, noMotion, sc]);

  const next = () => {
    if (!done) { setN(total); return; }
    if (scene < LAST) setScene(scene + 1);
  };

  let off = 0;
  return (
    <div className={`story${replay ? ' replay' : ''}`} onClick={next}>
      <button className="story-skip" onClick={(e) => { e.stopPropagation(); onStart(); }}>Bỏ qua &gt;&gt;</button>
      <div className="story-frame" key={scene}>
        <SilhouetteArt kind={sc.art} image={sc.image} />
      </div>
      <div className="story-shade" aria-hidden />
      <div className="story-text" aria-live="polite">
        {sc.lines.map((ln, i) => {
          const shown = Math.max(0, Math.min(ln.length, n - off));
          off += ln.length;
          return <p key={`${scene}-${i}`} className={shown > 0 ? 'on' : ''}>{ln.slice(0, shown)}<span aria-hidden style={{ visibility: 'hidden' }}>{ln.slice(shown)}</span></p>;
        })}
      </div>
      <div className="story-foot">
        <div className="story-dots" aria-hidden>{STORY_SCENES.map((_, i) => <i key={i} className={i === scene ? 'on' : i < scene ? 'past' : ''} />)}</div>
        {scene === LAST ? (
          <button className="btn primary enter-btn" disabled={!done} data-sfx="start" onClick={(e) => { e.stopPropagation(); if (!replay) enterFullscreenLandscape(); onStart(); }}>{replay ? 'ĐÓNG CỐT TRUYỆN' : 'BẮT ĐẦU HÀNH TRÌNH'}</button>
        ) : (
          <button className="btn story-next" onClick={(e) => { e.stopPropagation(); next(); }}>Tiếp tục ›</button>
        )}
      </div>
    </div>
  );
}
