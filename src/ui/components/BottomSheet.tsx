import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

interface BottomSheetProps {
  compact: ReactNode;
  title: string;
  children: ReactNode;
  /** Mở sẵn (vd. khi vừa chọn một điểm/vật phẩm). */
  defaultOpen?: boolean;
  /** Có onClose: thu gọn bảng xong sẽ đóng hẳn (gọi onClose). */
  onClose?: () => void;
}

export function BottomSheet({ compact, title, children, defaultOpen = false, onClose }: BottomSheetProps) {
  const [open, setOpen] = useState(defaultOpen);
  const startY = useRef<number | null>(null);

  const close = () => { setOpen(false); onClose?.(); };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    startY.current = event.clientY;
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    const delta = event.clientY - startY.current;
    if (delta > 24) close();
    if (delta < -24) setOpen(true);
    startY.current = null;
  };

  return (
    <>
      {open && <button className="bottom-sheet-backdrop" aria-label="Đóng bảng" onClick={close} />}
      <section className={`bottom-sheet de-bottom-sheet ${open ? 'open' : 'collapsed'}`}>
        <div
          className="bottom-sheet-head"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        >
          <button className="sheet-grip" aria-label={open ? 'Thu gọn bảng' : 'Mở bảng'} onClick={() => setOpen((value) => !value)}>
            <span />
          </button>
          <button className="sheet-compact" aria-label={`Mở ${title}`} onClick={() => setOpen(true)}>
            {compact}
          </button>
          {onClose
            ? <button className="sheet-info" aria-label="Đóng" onClick={close}>✕</button>
            : <button className="sheet-info" aria-label={`Thông tin ${title}`} onClick={() => setOpen(true)}>i</button>}
        </div>
        {open && <div className="bottom-sheet-body"><h3>{title}</h3>{children}</div>}
      </section>
    </>
  );
}
