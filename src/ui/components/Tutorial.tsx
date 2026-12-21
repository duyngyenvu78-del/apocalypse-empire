import { useEffect, useRef, useState } from 'react';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { OBJECTIVE_LINES, TAB_LINES, TUTORIAL_LINES, type DialogueLine } from '@/data/dialogues';
import { currentObjective } from '@/systems/onboarding';
import { DialogueBox } from './DialogueBox';
import { isRotatedStage } from '../format';

interface R { x: number; y: number; w: number; h: number }

/** Lời thoại nằm trong src/data/dialogues.ts; mỗi câu trỏ tới phần tử data-tour, không tìm thấy thì bị bỏ qua. */
const STEPS = TUTORIAL_LINES;

const rot = () => isRotatedStage();
const PAD = 5;
const measure = (s: DialogueLine): R[] => (s.targets ?? []).flatMap((t) => {
  const el = document.querySelector(`[data-tour="${t}"]`);
  if (!el) return [];
  const b = el.getBoundingClientRect();
  if (!(b.width > 0 && b.height > 0)) return [];
  if (rot()) return [{ x: b.top - PAD, y: window.innerWidth - b.right - PAD, w: b.height + PAD * 2, h: b.width + PAD * 2 }];
  return [{ x: b.left - PAD, y: b.top - PAD, w: b.width + PAD * 2, h: b.height + PAD * 2 }];
});

export function Tutorial() {
  const act = useActions();
  const [i, setI] = useState(0);
  const [rects, setRects] = useState<R[][] | null>(null);
  const dir = useRef<1 | -1>(1);

  // Đo lại khi đổi cỡ/xoay màn hình và theo nhịp ngắn (bố cục có thể dịch chuyển).
  useEffect(() => {
    const upd = () => {
      const next = STEPS.map(measure), key = JSON.stringify(next);
      setRects((p) => (p && JSON.stringify(p) === key ? p : next));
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

  if (!rects || missing) return null;
  const cur = rects[i];
  const pos = avail.indexOf(i), last = pos === avail.length - 1;
  const go = (d: 1 | -1) => {
    dir.current = d;
    if (d === 1 && last) return act.finishTutorial(true);
    const n = avail[pos + d];
    if (n !== undefined) setI(n);
  };

  return (
    <>
      <div className="tour" aria-hidden="true">
        {cur.map((r, k) => <div key={k} className="tour-ring" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />)}
      </div>
      <DialogueBox line={STEPS[i]} last={last} onNext={() => go(1)} onSkip={() => act.finishTutorial(false)} />
    </>
  );
}

const SEEN_KEY = 'ae.dialogues.seen';
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); } catch { return []; } };
const markSeen = (k: string) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), k])])); } catch { /* bỏ qua */ } };

/** Thoại nhiệm vụ tân thủ và giới thiệu tab (Nhiệm vụ, Cửa hàng): mỗi mục chỉ hiện một lần. */
export function GuideDialogue() {
  const tab = useUiStore((s) => s.tab);
  const tutorialOpen = useUiStore((s) => s.tutorialOpen);
  const hints = useGame((g) => g.settings.hints);
  const seenTutorial = useGame((g) => g.seenTutorial);
  const objId = useGame((g) => currentObjective(g)?.def.id);
  const [cur, setCur] = useState<{ key: string; lines: DialogueLine[] } | null>(null);
  const [n, setN] = useState(0);

  useEffect(() => {
    if (cur || tutorialOpen || !hints || !seenTutorial) return;
    const seen = readSeen();
    const cand = [
      objId && OBJECTIVE_LINES[objId] ? { key: `obj:${objId}`, lines: OBJECTIVE_LINES[objId] } : null,
      TAB_LINES[tab] ? { key: `tab:${TAB_LINES[tab]!.key}`, lines: TAB_LINES[tab]!.lines } : null,
    ].find((c) => c && !seen.includes(c.key));
    if (cand) { setCur(cand); setN(0); }
  }, [cur, tutorialOpen, hints, seenTutorial, objId, tab]);

  if (!cur || tutorialOpen) return null;
  const close = () => { markSeen(cur.key); setCur(null); };
  const last = n >= cur.lines.length - 1;
  return <DialogueBox line={cur.lines[n]} last={last} onNext={() => (last ? close() : setN(n + 1))} onSkip={close} />;
}
