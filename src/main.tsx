import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import { initAudioOnFirstGesture } from './audio/audio';
import { validateFreeAccess } from './data/weapons';
import { AppShell } from './ui/layout/AppShell';
import { EntryGate } from './ui/screens/EntryGate';

initAudioOnFirstGesture();

// Dev: mọi trang bị Hiếm trở lên phải có nguồn miễn phí (không pay-to-win).
if (import.meta.env.DEV) {
  const errors = validateFreeAccess();
  if (errors.length) throw new Error(`Kiểm tra cân bằng thất bại:\n${errors.join('\n')}`);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <EntryGate>
      <AppShell />
    </EntryGate>
  </StrictMode>,
);
