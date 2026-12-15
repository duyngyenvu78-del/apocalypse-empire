import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Lưới an toàn cuối: lỗi render không bao giờ để lại màn hình đen câm nín – luôn hiện nguyên nhân + cách thoát. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[ErrorBoundary]', error, info.componentStack); }

  /** Xóa save cục bộ (mọi tài khoản) rồi tải lại – chỉ khi người chơi xác nhận. */
  private resetSave = () => {
    if (!window.confirm('Xóa toàn bộ tiến độ lưu trên thiết bị này và bắt đầu lại? Không thể hoàn tác.')) return;
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('apocalypse-empire.save')).forEach((k) => localStorage.removeItem(k));
    } catch { /* bỏ qua */ }
    location.reload();
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div role="alert" style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 20, background: '#0e110f', color: '#e8ece6', fontFamily: 'system-ui, sans-serif', overflow: 'auto' }}>
        <div style={{ maxWidth: 440, width: '100%' }}>
          <h2 style={{ margin: '0 0 8px' }}>Có lỗi xảy ra</h2>
          <p style={{ opacity: 0.8, margin: '0 0 12px' }}>Game gặp lỗi khi hiển thị. Tiến độ của bạn chưa bị xóa. Hãy thử tải lại; nếu vẫn lỗi, báo cho nhà phát triển kèm dòng lỗi bên dưới.</p>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', background: '#1a1f1b', padding: 10, borderRadius: 8, fontSize: 12, maxHeight: 160, overflow: 'auto' }}>{String(error.stack ?? error.message ?? error).slice(0, 800)}</pre>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button className="btn primary" onClick={() => location.reload()}>Tải lại</button>
            <button className="btn ghost" onClick={this.resetSave}>Xóa save & bắt đầu lại</button>
          </div>
        </div>
      </div>
    );
  }
}
