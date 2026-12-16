import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useActions } from '@/store/gameStore';
import { isRotatedStage } from '../format';

interface Step { targets: string[]; text: string }
interface R { x: number; y: number; w: number; h: number }

/** Mỗi bước trỏ tới phần tử có thuộc tính data-tour; không tìm thấy thì bước bị bỏ qua. */
const STEPS: Step[] = [
  { targets: ['topbar'], text: 'Thanh trên cùng: đồng hồ ngày-đêm, máu, năng lượng, vàng, kim cương và lương thực. Theo dõi chúng thường xuyên.' },
  { targets: ['tab-base'], text: 'Căn cứ: đặt máy phòng thủ quanh rào, xây nông trại và xưởng. Nhớ đặt máy trước khi trời tối!' },
  { targets: ['tab-map'], text: 'Bản đồ: khám phá sương mù, nhặt đồ ở siêu thị, bệnh viện để lấy tài nguyên.' },
  { targets: ['tab-quests'], text: 'Nhiệm vụ: điểm danh, làm nhiệm vụ ngày/tuần. Có chấm đỏ nghĩa là có quà chưa nhận.' },
  { targets: ['tab-inventory', 'tab-idle'], text: 'Túi đồ: mặc và nâng cấp trang bị. Tab Treo: nhận thưởng cả khi bạn vắng mặt.' },
  { targets: ['avatar'], text: 'Avatar: mở Hồ sơ để xem lại Cốt truyện/Hướng dẫn và Đăng xuất.' },
];

const rot = () => isRotatedStage();
const vpW = () => (rot() ? window.innerHeight : window.innerWidth);
const vpH = () => (rot() ? window.innerWidth : window.innerHeight);
const PAD = 5;
const measure = (s: Step): R[] => s.targets.flatMap((t) => {
  const el = document.querySelector(`[data-tour="${t}"]`);
  if (!el) return [];
  const b = el.getBoundingClientRect();
  if (!(b.width > 0 && b.height > 0)) return [];
  if (rot()) return [{ x: b.top - PAD, y: window.innerWidth - b.right - PAD, w: b.height + PAD * 2, h: b.width + PAD * 2 }];
  return [{ x: b.left - PAD, y: b.top - PAD, w: b.width + PAD * 2, h: b.height + PAD * 2 }];
});
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function Tutorial() {
  const act = useActions();
  const [i, setI] = useState(0);
  const [rects, setRects] = useState<R[][] | null>(null);
  const [vp, setVp] = useState({ w: vpW(), h: vpH() });
  const [tipH, setTipH] = useState(130);
  const dir = useRef<1 | -1>(1);
  const tip = useRef<HTMLDivElement>(null);

  // Đo lại khi đổi cỡ/xoay màn hình và theo nhịp ngắn (bố cục có thể dịch chuyển).
  useEffect(() => {
    const upd = () => {
      const next = STEPS.map(measure), key = JSON.stringify(next);
      setRects((p) => (p && JSON.stringify(p) === key ? p : next));
      setVp((p) => (p.w === vpW() && p.h === vpH() ? p : { w: vpW(), h: vpH() }));
    };
    upd();
    const id = setInterval(upd, 200);
    window.addEventListener('resize', upd);
    window.addEventListener('orientationchange', upd);
    return () => { clearInterval(id); window.removeEventListener('resize', upd); window.removeEventListener('orientationchange', upd); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); act.finishTutorial(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [act]);

  const avail = rects ? STEPS.map((_, k) => k).filter((k) => rects[k].length > 0) : [];
  const missing = !!rects && rects[i].length === 0;
  useEffect(() => {
    if (!rects || !missing) return;
    const fwd = avail.find((k) => k > i), back = [...avail].reverse().find((k) => k < i);
    if (dir.current === 1) { if (fwd !== undefined) setI(fwd); else act.finishTutorial(avail.length > 0); }
    else setI(back ?? fwd ?? i);
  }, [rects, missing, i]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const h = tip.current?.offsetHeight;
    if (h && h !== tipH) setTipH(h);
  });

  if (!rects || missing) return null;
  const cur = rects[i];
  const pos = avail.indexOf(i), last = pos === avail.length - 1;
  const x0 = Math.min(...cur.map((r) => r.x)), y0 = Math.min(...cur.map((r) => r.y));
  const x1 = Math.max(...cur.map((r) => r.x + r.w)), y1 = Math.max(...cur.map((r) => r.y + r.h));
  const w = Math.min(340, vp.w - 16);
  const left = clamp((x0 + x1) / 2 - w / 2, 8, vp.w - w - 8);
  const below = y1 + 10, above = y0 - 10 - tipH;
  const top = below + tipH <= vp.h - 8 ? below : above >= 8 ? above : Math.max(8, vp.h - tipH - 8);
  const go = (d: 1 | -1) => {
    dir.current = d;
    if (d === 1 && last) return act.finishTutorial(true);
    const n = avail[pos + d];
    if (n !== undefined) setI(n);
  };

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Hướng dẫn" onClick={(e) => e.stopPropagation()}>
      <svg className="tour-mask" width={vp.w} height={vp.h} aria-hidden="true">
        <defs>
          <mask id="tour-hole">
            <rect width={vp.w} height={vp.h} fill="#fff" />
            {cur.map((r, k) => <rect key={k} x={r.x} y={r.y} width={r.w} height={r.h} rx={10} fill="#000" />)}
          </mask>
        </defs>
        <rect width={vp.w} height={vp.h} fill="rgba(0,0,0,.78)" mask="url(#tour-hole)" />
      </svg>
      {cur.map((r, k) => <div key={k} className="tour-ring" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />)}
      <div ref={tip} className="tour-tip" style={{ left, top, width: w, maxHeight: vp.h - 16 }}>
        <div className="muted">Bước {pos + 1}/{avail.length}</div>
        <p>{STEPS[i].text}</p>
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm" disabled={pos === 0} onClick={() => go(-1)}>Quay lại</button>
          <button className="btn sm primary grow" onClick={() => go(1)}>{last ? 'Hoàn thành' : 'Tiếp theo'}</button>
        </div>
        <button className="link" onClick={() => act.finishTutorial(false)}>Bỏ qua hướng dẫn (Esc)</button>
      </div>
    </div>
  );
}
