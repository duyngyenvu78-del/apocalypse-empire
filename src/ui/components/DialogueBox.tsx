import { useEffect, useState } from 'react';
import { DIALOGUE_UI, SPEAKERS, type DialogueLine } from '@/data/dialogues';

/** Có BottomSheet hoặc popup đang mở không (theo DOM, không cần sửa từng component). */
export function useSheetOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const upd = () => setOpen(!!document.querySelector('.bottom-sheet.open, .overlay, .story-event-backdrop'));
    upd();
    const mo = new MutationObserver(upd);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    return () => mo.disconnect();
  }, []);
  return open;
}

interface Props {
  line: DialogueLine;
  /** Câu cuối thì nút Tiếp theo đổi thành "Xong". */
  last?: boolean;
  onNext: () => void;
  /** Có thì hiện nút "Quay lại" (bị mờ khi đang ở bước đầu). */
  onBack?: () => void;
  /** Số thứ tự bước, bắt đầu từ 1. */
  step?: { n: number; total: number };
  onSkip: () => void;
}

/** Thanh thoại cố định phía trên thanh tab: ảnh đại diện, tên, nội dung, Bỏ qua / Quay lại / Tiếp theo. Ẩn khi BottomSheet/popup mở. */
export function DialogueBox({ line, last, step, onNext, onBack, onSkip }: Props) {
  const sheetOpen = useSheetOpen();
  const sp = SPEAKERS[line.speaker];
  if (sheetOpen) return null;
  return (
    <div className="dlg" role="dialog" aria-label={`${sp.name} nói`} aria-live="polite">
      <span className="dlg-ava" aria-hidden>{sp.icon}</span>
      <div className="dlg-main">
        <b className="dlg-name">{sp.name}{step && <span className="dlg-step">{DIALOGUE_UI.step} {step.n}/{step.total}</span>}</b>
        <p className="dlg-text">{line.text}</p>
      </div>
      <div className="dlg-btns">
        <button className="btn sm dlg-skip" onClick={onSkip}>{DIALOGUE_UI.skip}</button>
        {onBack && <button className="btn sm" disabled={step?.n === 1} onClick={onBack}>{DIALOGUE_UI.back}</button>}
        <button className="btn sm primary" onClick={onNext}>{last ? DIALOGUE_UI.done : DIALOGUE_UI.next}</button>
      </div>
    </div>
  );
}
