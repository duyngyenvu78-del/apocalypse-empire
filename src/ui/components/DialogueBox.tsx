import { useEffect, useState } from 'react';
import { DIALOGUE_UI, SHOW_NPC_TUTORIAL, SPEAKERS, type DialogueLine } from '@/data/dialogues';

/** Có BottomSheet đang mở không (theo DOM, không cần sửa BottomSheet). */
function useSheetOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const upd = () => setOpen(!!document.querySelector('.bottom-sheet.open'));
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
  onSkip: () => void;
}

/** Thanh thoại cố định phía trên thanh tab: ảnh đại diện, tên, nội dung, Bỏ qua / Tiếp theo. Ẩn khi BottomSheet mở. */
export function DialogueBox({ line, last, onNext, onSkip }: Props) {
  const sheetOpen = useSheetOpen();
  const sp = SPEAKERS[line.speaker];
  if (!SHOW_NPC_TUTORIAL || sheetOpen) return null;
  return (
    <div className="dlg" role="dialog" aria-label={`${sp.name} nói`} aria-live="polite">
      <span className="dlg-ava" aria-hidden>{sp.icon}</span>
      <div className="dlg-main">
        <b className="dlg-name">{sp.name}</b>
        <p className="dlg-text">{line.text}</p>
      </div>
      <div className="dlg-btns">
        <button className="btn sm" onClick={onSkip}>{DIALOGUE_UI.skip}</button>
        <button className="btn sm primary" onClick={onNext}>{last ? DIALOGUE_UI.done : DIALOGUE_UI.next}</button>
      </div>
    </div>
  );
}
