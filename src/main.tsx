import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import { initAudioOnFirstGesture } from './audio/audio';
import { validateFreeAccess } from './data/weapons';
import { auditGemShop } from './data/shop';
import { AppShell } from './ui/layout/AppShell';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { EntryGate } from './ui/screens/EntryGate';

initAudioOnFirstGesture();

// Dev: mọi trang bị Hiếm trở lên phải có nguồn miễn phí (không pay-to-win).
if (import.meta.env.DEV) {
  const errors = validateFreeAccess();
  if (errors.length) throw new Error(`Kiểm tra cân bằng thất bại:\n${errors.join('\n')}`);
  const audit = auditGemShop();
  console.table(audit.rows.map((r) => ({ món: r.name, kimCương: r.gems, nguồnMiễnPhí: r.freeSources.join(', ') || '—', ngàyCày: r.days ?? '∞' })));
  if (audit.warnings.length) console.warn(`Món bán bằng kim cương không có nguồn miễn phí:\n${audit.warnings.join('\n')}`);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <div className="app-landscape-root">
      <ErrorBoundary>
        <EntryGate>
          <AppShell />
        </EntryGate>
      </ErrorBoundary>
    </div>
  </StrictMode>,
);
