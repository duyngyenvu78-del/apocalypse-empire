import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/global.css';
import { initAudioOnFirstGesture } from './audio/audio';
import { AppShell } from './ui/layout/AppShell';

initAudioOnFirstGesture();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
