import { useCallback, useEffect, useState } from 'react';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { OBJECTIVE_LINES, TAB_LINES, TUTORIAL_LINES, type DialogueLine } from '@/data/dialogues';
import { currentObjective } from '@/systems/onboarding';
import { DialogueBox, useSheetOpen } from './DialogueBox';
import { isRotatedStage } from '../format';

interface R { x: number; y: number; w: number; h: number }

/** Lời thoại nằm trong src/data/dialogues.ts. */
const STEPS = TUTORIAL_LINES;

const PAD = 5;
const measure = (s: DialogueLine): R[] => (s.targets ?? []).flatMap((t) => {
  const el = document.querySelector(`[data-tour="${t}"]`);
  if (!el) return [];
  const b = el.getBoundingClientRect();
  if (!(b.width > 0 && b.height > 0)) return [];
  if (isRotatedStage()) return [{ x: b.top - PAD, y: window.innerWidth - b.right - PAD, w: b.height + PAD * 2, h: b.width + PAD * 2 }];
  return [{ x: b.left - PAD, y: b.top - PAD, w: b.width + PAD * 2, h: b.height + PAD * 2 }];
});

export function Tutorial() {
  const act = useActions();
  const [i, setI] = useState(0);
  const [rects, setRects] = useState<R[]>([]);
  const sheetOpen = useSheetOpen();
  const step = STEPS[i], last = i === STEPS.length - 1;

  // Tự mở đúng màn của bước hiện tại (đang đánh Raid thì giữ nguyên Bản đồ).
  useEffect(() => {
    const ui = useUiStore.getState();
    if (ui.raid) return;
    if (step.baseSub) ui.setBaseSub(step.baseSub);
    ui.setTab(step.tab);
  }, [step]);

  // Đo lại theo nhịp ngắn: màn mới mở hoặc đổi cỡ thì viền sáng chạy theo.
  useEffect(() => {
    const upd = () => {
      const next = measure(step);
      setRects((p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next));
    };
    upd();
    const id = setInterval(upd, 200);
    window.addEventListener('resize', upd);
    return () => { clearInterval(id); window.removeEventListener('resize', upd); };
  }, [step]);

  // Xem hết: khỏi lặp lại lời giới thiệu tab. Bỏ qua: tắt luôn mọi thoại hướng dẫn còn lại.
  const finish = useCallback((completed: boolean) => {
    const tabs = Object.values(TAB_LINES).map((t) => `tab:${t.key}`);
    markSeen(...tabs, ...(completed ? [] : Object.keys(OBJECTIVE_LINES).map((k) => `obj:${k}`)));
    act.finishTutorial(completed);
  }, [act]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [finish]);

  return (
    <>
      {!sheetOpen && (
        <div className="tour" aria-hidden="true">
          {rects.map((r, k) => <div key={k} className="tour-ring" style={{ left: r.x, top: r.y, width: r.w, height: r.h }} />)}
        </div>
      )}
      <DialogueBox
        line={step} last={last} step={{ n: i + 1, total: STEPS.length }}
        onNext={() => (last ? finish(true) : setI(i + 1))}
        onBack={() => setI(Math.max(0, i - 1))}
        onSkip={() => finish(false)}
      />
    </>
  );
}

const SEEN_KEY = 'ae.dialogues.seen';
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); } catch { return []; } };
const markSeen = (...keys: string[]) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...readSeen(), ...keys])])); } catch { /* bỏ qua */ } };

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
    // Đang chạy hướng dẫn chính: bỏ câu đang treo để "Bỏ qua" đóng hẳn, không lộ lại câu cũ.
    if (tutorialOpen) { if (cur) setCur(null); return; }
    if (cur || !hints || !seenTutorial) return;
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
