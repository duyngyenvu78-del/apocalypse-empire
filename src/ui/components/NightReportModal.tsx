import { useUiStore } from '@/store/uiStore';
import { Modal } from './Modal';

export function NightReportModal() {
  const report = useUiStore((s) => s.nightReport);
  const close = useUiStore((s) => s.showNightReport);
  if (!report) return null;
  return (
    <Modal title={`🌙 Đêm qua đi — Ngày ${report.newDay}`} onClose={() => close(null)}>
      {report.lines.map((l, i) => (
        <p key={i} style={{ margin: '6px 0' }}>{l}</p>
      ))}
      <button className="btn primary block" style={{ marginTop: 10 }} onClick={() => close(null)}>
        Tiếp tục sinh tồn
      </button>
    </Modal>
  );
}
