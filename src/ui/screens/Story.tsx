import { useEffect, useRef, useState } from 'react';
import { playSfx } from '@/audio/audio';

const SCENES: string[][] = [
  ['Thế giới sụp đổ chỉ sau một đêm.', 'Virus X xóa sổ 90% nhân loại...'],
  ['Bạn tỉnh dậy giữa đống đổ nát —', 'một trong số ít những người may mắn còn sống sót.'],
  ['Màn đêm đang buông xuống.', 'Ngoài kia là quái vật, bên trong là niềm hy vọng cuối cùng.'],
  ['Hãy xây dựng căn cứ, tập hợp đồng đội và bắt đầu cuộc hành trình sinh tồn của riêng bạn.', 'Đêm đầu tiên sắp đến — hãy dựng tháp canh đầu tiên.'],
];
const LAST = SCENES.length - 1;
const CPS = 34;      // ký tự / giây
const HOLD = 1300;   // ms giữ sau khi gõ xong
const FADE = 500;    // ms mờ ra giữa các phân cảnh
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Cốt truyện mở đầu: chữ chạy kiểu máy đánh chữ trên nền sẵn có (Backdrop của cổng vào). */
export function Story({ onStart, replay = false }: { onStart: () => void; replay?: boolean }) {
  const [scene, setScene] = useState(0);
  const [n, setN] = useState(0);        // số ký tự đã hiện của phân cảnh
  const [leaving, setLeaving] = useState(false);
  const noMotion = useRef(reduced()).current;
  const lines = SCENES[scene];
  const total = lines.join('').length;
  const done = n >= total;

  // Gõ chữ
  useEffect(() => {
    if (noMotion) { setN(total); return; }
    setN(0);
    const t0 = performance.now();
    let shown = 0;
    const id = setInterval(() => {
      const k = Math.min(total, Math.floor(((performance.now() - t0) / 1000) * CPS));
      if (k > shown) { if (lines.join('')[k - 1]?.trim()) playSfx('type'); shown = k; }
      setN(k);
      if (k >= total) clearInterval(id);
    }, 40);
    return () => clearInterval(id);
  }, [scene, total, noMotion, lines]);

  // Tự chuyển cảnh sau khi gõ xong (cảnh cuối chờ người chơi bấm nút)
  useEffect(() => {
    if (!done || scene === LAST) return;
    const t1 = setTimeout(() => setLeaving(true), noMotion ? HOLD * 2.5 : HOLD);
    return () => clearTimeout(t1);
  }, [done, scene, noMotion]);
  useEffect(() => {
    if (!leaving) return;
    const t2 = setTimeout(() => { setLeaving(false); setScene((s) => Math.min(LAST, s + 1)); }, noMotion ? 0 : FADE);
    return () => clearTimeout(t2);
  }, [leaving, noMotion]);

  const next = () => {
    if (leaving) return;
    if (!done) { setN(total); return; }
    if (scene < LAST) setLeaving(true);
  };
  const skip = () => { setLeaving(false); setScene(LAST); setN(SCENES[LAST].join('').length); };

  let off = 0;
  return (
    <div className={`story${replay ? ' replay' : ''}`} onClick={next}>
      {scene < LAST && (
        <button className="story-skip" onClick={(e) => { e.stopPropagation(); skip(); }}>Bỏ qua</button>
      )}
      <div className={`story-text${leaving ? ' out' : ''}`} key={scene} aria-live="polite">
        {lines.map((ln, i) => {
          const shown = Math.max(0, Math.min(ln.length, n - off));
          off += ln.length;
          return <p key={i} className={shown > 0 ? 'on' : ''}>{ln.slice(0, shown)}<span aria-hidden style={{ visibility: 'hidden' }}>{ln.slice(shown)}</span></p>;
        })}
      </div>
      <div className="story-foot">
        {scene === LAST ? (
          <button className="btn primary enter-btn" disabled={!done} data-sfx="start" onClick={(e) => { e.stopPropagation(); onStart(); }}>BẮT ĐẦU HÀNH TRÌNH</button>
        ) : (
          <button className="btn story-next" onClick={(e) => { e.stopPropagation(); next(); }}>Tiếp tục ›</button>
        )}
      </div>
    </div>
  );
}
