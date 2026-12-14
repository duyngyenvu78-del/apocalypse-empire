import { useState } from 'react';
import { useActions } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { Modal } from './Modal';

export function NightReportModal() {
  const report = useUiStore((s) => s.nightReport);
  const close = useUiStore((s) => s.showNightReport);
  const act = useActions();
  const [doubled, setDoubled] = useState(false);
  if (!report) return null;
  return (
    <Modal title={`🌙 Đêm qua đi — Ngày ${report.newDay}`} onClose={() => close(null)}>
      {report.lines.map((l, i) => (
        <p key={i} style={{ margin: '6px 0' }}>{l}</p>
      ))}
      {report.restHeal > 0 && !doubled && (
        <button
          className="btn ad block"
          style={{ marginTop: 10 }}
          onClick={() => void act.doubleRest(report.restHeal).then((okd) => okd && setDoubled(true))}
        >
          📺 Xem quảng cáo – nhân đôi hồi phục (+{report.restHeal} ❤️)
        </button>
      )}
      <button className="btn primary block" style={{ marginTop: 10 }} onClick={() => { setDoubled(false); close(null); }}>
        Tiếp tục sinh tồn
      </button>
    </Modal>
  );
}
