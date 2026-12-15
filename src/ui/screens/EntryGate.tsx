import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { initAudioOnFirstGesture } from '@/audio/audio';
import { useUiStore } from '@/store/uiStore';
import {
  cloudEnabled, currentUser, pullMerge, resetPassword, setNewPassword, signIn, signInGoogle, signInGuest, signUp, startAutosync, supabase,
} from '@/services/cloud';
import { Intro } from './Intro';

const INTRO_KEY = 'apocalypse-empire.introSeen';
const OFFLINE_KEY = 'apocalypse-empire.offline';
type Stage = 'tap' | 'intro' | 'login' | 'sync' | 'game';
type Mode = 'in' | 'up' | 'forgot' | 'newpass';

function Login({ recovery, onDone }: { recovery: boolean; onDone: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'newpass' : 'in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setMsg(null);
    try { const m = await fn(); if (m) setMsg({ text: m }); } catch (e) { setMsg({ text: (e as Error).message, err: true }); }
    setBusy(false);
  };
  const submit = () => run(async () => {
    if (mode === 'forgot') { await resetPassword(email); return 'Đã gửi email đặt lại mật khẩu. Hãy kiểm tra hộp thư.'; }
    if (mode === 'newpass') { await setNewPassword(pw); onDone(); return; }
    if (mode === 'up') { if (!(await signUp(email, pw))) return 'Đã gửi email xác nhận. Xác nhận xong hãy quay lại đăng nhập.'; onDone(); return; }
    await signIn(email, pw); onDone();
  });
  const title = { in: 'Đăng nhập', up: 'Tạo tài khoản', forgot: 'Quên mật khẩu', newpass: 'Đặt mật khẩu mới' }[mode];

  return (
    <div className="gate login">
      <h1 className="gate-title">APOCALYPSE<br />EMPIRE</h1>
      {!cloudEnabled ? (
        <div className="login-box">
          <p className="muted">Chưa cấu hình Supabase (thiếu biến môi trường) nên chưa thể đăng nhập. Bạn vẫn chơi được, tiến độ lưu trên máy này.</p>
          <button className="btn primary block" onClick={() => { localStorage.setItem(OFFLINE_KEY, '1'); onDone(); }}>Chơi offline</button>
        </div>
      ) : (
        <form className="login-box" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <b>{title}</b>
          {mode !== 'newpass' && <input className="input" type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          {mode !== 'forgot' && <input className="input" type="password" required minLength={6} placeholder={mode === 'newpass' ? 'Mật khẩu mới (≥ 6 ký tự)' : 'Mật khẩu (≥ 6 ký tự)'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />}
          <button className="btn primary block" type="submit" disabled={busy}>{busy ? '...' : title}</button>
          {msg && <div className={msg.err ? 'login-err' : 'muted'}>{msg.text}</div>}
          {mode === 'in' && <div className="row login-links"><button type="button" className="link" onClick={() => setMode('up')}>Tạo tài khoản</button><button type="button" className="link" onClick={() => setMode('forgot')}>Quên mật khẩu?</button></div>}
          {(mode === 'up' || mode === 'forgot') && <button type="button" className="link" onClick={() => setMode('in')}>← Quay lại đăng nhập</button>}
          {mode === 'in' && (
            <>
              <button type="button" className="btn block" disabled={busy} onClick={() => void run(signInGoogle)}>Đăng nhập bằng Google</button>
              <button type="button" className="btn ghost block" disabled={busy} onClick={() => void run(async () => { await signInGuest(); onDone(); })}>👤 Chơi khách</button>
            </>
          )}
        </form>
      )}
    </div>
  );
}

/** Cổng vào game: Chạm để bắt đầu → (lần đầu) mở đầu → đăng nhập (tự bỏ qua nếu đã có phiên) → game. */
export function EntryGate({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>('tap');
  const [recovery, setRecovery] = useState(false);
  const introOpen = useUiStore((s) => s.introOpen);
  const setIntroOpen = useUiStore((s) => s.setIntroOpen);

  useEffect(() => {
    const sub = supabase?.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => sub?.data.subscription.unsubscribe();
  }, []);

  const proceed = useCallback(async () => {
    if (recovery) return setStage('login');
    const user = await currentUser();
    if (user) {
      setStage('sync');
      await Promise.race([pullMerge().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
      return setStage('game');
    }
    setStage(!cloudEnabled && localStorage.getItem(OFFLINE_KEY) ? 'game' : 'login');
  }, [recovery]);

  const afterIntro = useCallback(() => {
    localStorage.setItem(INTRO_KEY, '1');
    void proceed();
  }, [proceed]);

  useEffect(() => { if (stage === 'game' && cloudEnabled) return startAutosync(); }, [stage]);

  if (stage === 'tap') {
    return (
      <div className="gate tap" onClick={() => { initAudioOnFirstGesture(); if (localStorage.getItem(INTRO_KEY)) void proceed(); else setStage('intro'); }}>
        <h1 className="gate-title">APOCALYPSE<br />EMPIRE</h1>
        <div className="tap-hint">Chạm để bắt đầu</div>
      </div>
    );
  }
  if (stage === 'intro') return <Intro onDone={afterIntro} />;
  if (stage === 'login') return <Login recovery={recovery} onDone={() => { setRecovery(false); void proceed(); }} />;
  if (stage === 'sync') return <div className="gate tap"><div className="tap-hint">Đang đồng bộ tiến độ…</div></div>;
  return (
    <>
      {children}
      {introOpen && <Intro onDone={() => setIntroOpen(false)} />}
    </>
  );
}
