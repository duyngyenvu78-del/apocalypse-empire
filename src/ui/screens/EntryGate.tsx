import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { initAudioOnFirstGesture, playSfx } from '@/audio/audio';
import { useUiStore } from '@/store/uiStore';
import {
  cloudEnabled, currentUser, pullMerge, switchAccount, resetPassword, setNewPassword, signIn, signInGoogle, signInGuest, signUp, startAutosync, supabase,
} from '@/services/cloud';
import { Intro } from './Intro';
import { Backdrop } from './Backdrop';
import { Story } from './Story';
import { useGameStore } from '@/store/gameStore';
import { Character3D } from '../components/Character3D';
import { CharacterCanvas } from '../components/CharacterCanvas';
import { appearanceOf } from '@/systems/appearance';
import { enterFullscreenLandscape } from '../format';

const INTRO_KEY = 'apocalypse-empire.introSeen';
const OFFLINE_KEY = 'apocalypse-empire.offline';
type Stage = 'tap' | 'intro' | 'login' | 'sync' | 'enter' | 'game';
type Mode = 'in' | 'up' | 'forgot' | 'newpass';

const TERMS_KEY = 'apocalypse-empire.termsOk';
const REMEMBER_KEY = 'apocalypse-empire.remember'; // chỉ là cờ '0'/'1'; mật khẩu KHÔNG BAO GIỜ được lưu
const ALIVE_KEY = 'apocalypse-empire.alive'; // sessionStorage: phân biệt phiên trình duyệt mới
const SOON = 'Sắp ra mắt';

function LegalModal({ kind, onClose }: { kind: 'terms' | 'privacy'; onClose: () => void }) {
  return (
    <div className="legal" onClick={onClose}>
      <div className="legal-box" onClick={(e) => e.stopPropagation()}>
        <b>{kind === 'terms' ? 'Điều khoản sử dụng' : 'Chính sách bảo mật'}</b>
        <p className="muted">Trang tạm thời — nội dung chính thức sẽ được cập nhật trước khi phát hành. Tiến độ chơi được lưu trên thiết bị của bạn{cloudEnabled ? ' và đồng bộ lên tài khoản.' : '.'}</p>
        <button className="btn primary" onClick={onClose}>Đóng</button>
      </div>
    </div>
  );
}

function Login({ recovery, onDone }: { recovery: boolean; onDone: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'newpass' : 'in');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [agree, setAgree] = useState(() => localStorage.getItem(TERMS_KEY) === '1');
  const [remember, setRemember] = useState(() => localStorage.getItem(REMEMBER_KEY) !== '0');
  const [legal, setLegal] = useState<null | 'terms' | 'privacy'>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);

  const run = async (fn: () => Promise<string | void>, needTerms = true) => {
    if (needTerms && !agree) { setMsg({ text: 'Bạn cần tick đồng ý Điều khoản để tiếp tục.', err: true }); return; }
    setBusy(true); setMsg(null);
    try {
      const m = await fn();
      if (m) setMsg({ text: m });
    } catch (e) { setMsg({ text: (e as Error).message, err: true }); }
    setBusy(false);
  };
  const finish = () => {
    localStorage.setItem(TERMS_KEY, '1');
    localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0');
    sessionStorage.setItem(ALIVE_KEY, '1');
    playSfx('login');
    onDone();
  };
  const soon = () => setMsg({ text: SOON });
  const submit = () => run(async () => {
    if (mode === 'forgot') { await resetPassword(email); return 'Đã gửi email đặt lại mật khẩu. Hãy kiểm tra hộp thư.'; }
    if (mode === 'newpass') { await setNewPassword(pw); finish(); return; }
    if (mode === 'up') { if (!(await signUp(email, pw))) return 'Đã gửi email xác nhận. Xác nhận xong hãy quay lại đăng nhập.'; finish(); return; }
    await signIn(email, pw); finish();
  }, mode !== 'forgot');
  const title = { in: 'Đăng nhập', up: 'Tạo tài khoản', forgot: 'Quên mật khẩu', newpass: 'Đặt mật khẩu mới' }[mode];
  const off = !cloudEnabled;

  return (
    <div className="gate login2">
      <h1 className="gate-title">APOCALYPSE<br />EMPIRE</h1>
      <div style={{ width: 'min(240px, 60%)' }}><Character3D characterId={useGameStore.getState().game.equippedCharacter} outfitId="" height={200} optional /></div>
      <div className="login-panel">
        <form className="login-col" onSubmit={(e) => { e.preventDefault(); if (off) soon(); else void submit(); }}>
          <b>{title}</b>
          {mode !== 'newpass' && <input className="input" type="email" required={!off} disabled={off} placeholder="Tài khoản (email)" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          {mode !== 'forgot' && (
            <div className="pw-wrap">
              <input className="input" type={showPw ? 'text' : 'password'} required={!off} minLength={6} disabled={off} placeholder={mode === 'newpass' ? 'Mật khẩu mới (≥ 6 ký tự)' : 'Mật khẩu (≥ 6 ký tự)'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} />
              <button type="button" className="pw-eye" aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPw(!showPw)}>{showPw ? 'Ẩn' : 'Hiện'}</button>
            </div>
          )}
          {mode === 'in' && <label className="chk"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Ghi nhớ đăng nhập (chỉ lưu phiên)</label>}
          <button className="btn primary block" type="submit" disabled={busy}>{busy ? '...' : title}{off && <small className="soon"> · {SOON}</small>}</button>
          {mode === 'in' && (
            <div className="row login-links">
              <button type="button" className="btn sm" onClick={() => (off ? soon() : setMode('up'))}>Đăng ký{off && <small className="soon"> · {SOON}</small>}</button>
              <button type="button" className="link" onClick={() => (off ? soon() : setMode('forgot'))}>Quên mật khẩu?</button>
            </div>
          )}
          {mode !== 'in' && <button type="button" className="link" onClick={() => setMode('in')}>← Quay lại đăng nhập</button>}
        </form>
        <div className="login-col">
          <button type="button" className="btn primary block" disabled={busy} onClick={() => void run(async () => {
            if (cloudEnabled) await signInGuest(); else localStorage.setItem(OFFLINE_KEY, '1');
            finish();
          })}>▶ Chơi ngay (khách)</button>
          <button type="button" className="btn block" disabled={busy} onClick={() => (off ? soon() : void run(signInGoogle))}>Đăng nhập bằng Google{off && <small className="soon"> · {SOON}</small>}</button>
          <p className="muted">Khách: tiến độ lưu trên máy này.</p>
        </div>
      </div>
      {msg && <div className={msg.err ? 'login-err' : 'muted'} role="status">{msg.text}</div>}
      <label className="chk terms">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>Tôi đã đọc và đồng ý với <button type="button" className="link" onClick={() => setLegal('terms')}>Điều khoản</button> / <button type="button" className="link" onClick={() => setLegal('privacy')}>Chính sách bảo mật</button></span>
      </label>
      {legal && <LegalModal kind={legal} onClose={() => setLegal(null)} />}
    </div>
  );
}

/** Cổng vào game: Chạm để bắt đầu → (lần đầu) mở đầu → đăng nhập (tự bỏ qua nếu đã có phiên) → game. */
export function EntryGate({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>('tap');
  const [leavingPoster, setLeavingPoster] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [fromIntro, setFromIntro] = useState(false);
  const introOpen = useUiStore((s) => s.introOpen);
  const setIntroOpen = useUiStore((s) => s.setIntroOpen);
  const storyOpen = useUiStore((s) => s.storyOpen);
  const setStoryOpen = useUiStore((s) => s.setStoryOpen);

  useEffect(() => {
    const sub = supabase?.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => sub?.data.subscription.unsubscribe();
  }, []);

  const proceed = useCallback(async () => {
    if (recovery) return setStage('login');
    // "Không ghi nhớ": phiên trình duyệt mới thì đăng xuất cục bộ (không đụng tới save).
    if (supabase && localStorage.getItem(REMEMBER_KEY) === '0' && !sessionStorage.getItem(ALIVE_KEY)) await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    const user = await currentUser();
    if (user) {
      sessionStorage.setItem(ALIVE_KEY, '1');
      setStage('sync');
      await switchAccount(user.id); // mỗi tài khoản một save riêng
      await Promise.race([pullMerge().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
      return setStage('enter');
    }
    if (!cloudEnabled && localStorage.getItem(OFFLINE_KEY) && localStorage.getItem(TERMS_KEY) === '1') {
      await switchAccount('guest');
      return setStage('enter');
    }
    setStage('login');
  }, [recovery]);

  const afterIntro = useCallback(() => {
    localStorage.setItem(INTRO_KEY, '1');
    setFromIntro(true);
    void proceed();
  }, [proceed]);

  // Đăng xuất: xóa cờ nhớ phiên/tự vào game rồi quay về màn Đăng nhập (save giữ nguyên).
  const sessionEnd = useUiStore((s) => s.sessionEnd);
  useEffect(() => {
    if (!sessionEnd) return;
    localStorage.removeItem(REMEMBER_KEY);
    localStorage.removeItem(OFFLINE_KEY);
    sessionStorage.removeItem(ALIVE_KEY);
    setFromIntro(false);
    setStage('login');
  }, [sessionEnd]);

  useEffect(() => { if (stage === 'game' && cloudEnabled) return startAutosync(); }, [stage]);

  const startFromPoster = () => {
    if (leavingPoster) return;
    setLeavingPoster(true);
    enterFullscreenLandscape();
    initAudioOnFirstGesture();
    window.setTimeout(() => {
      if (localStorage.getItem(INTRO_KEY)) void proceed();
      else setStage('intro');
    }, 350);
  };

  if (stage === 'tap') {
    return (
      <div className={`gate tap entry entry-poster${leavingPoster ? ' entry-leaving' : ''}`} onClick={startFromPoster}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width - 0.5;
          e.currentTarget.style.setProperty('--far-x', `${-x * 10}px`);
          e.currentTarget.style.setProperty('--mid-x', `${-x * 22}px`);
          e.currentTarget.style.setProperty('--near-x', `${-x * 38}px`);
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.setProperty('--far-x', '0px');
          e.currentTarget.style.setProperty('--mid-x', '0px');
          e.currentTarget.style.setProperty('--near-x', '0px');
        }}>
        <div className="entry-scene" aria-hidden="true">
          <div className="entry-haze haze-far" />
          <div className="entry-beacon"><i /></div>
          <div className="entry-ruins ruins-far">{Array.from({ length: 13 }, (_, i) => <i key={i} />)}</div>
          <div className="entry-smoke smoke-far" />
          <div className="entry-ruins ruins-mid">{Array.from({ length: 11 }, (_, i) => <i key={i} />)}</div>
          <div className="entry-haze haze-near" />
          <div className="entry-ground" />
          <div className="entry-ruins ruins-near">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</div>
          <div className="entry-embers">
            <i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i />
          </div>
        </div>
        <div className="entry-survivor" aria-hidden="true">
          <CharacterCanvas A={appearanceOf(useGameStore.getState().game)} className="entry-person" />
        </div>
        <div className="entry-copy">
          <p className="entry-kicker">NHẬT KÝ CUỐI CÙNG · NGÀY 01</p>
          <h1>APOCALYPSE<br />EMPIRE</h1>
          <p className="entry-subtitle">Khi tín hiệu tắt, hy vọng là thứ cuối cùng còn lại.</p>
          <button className="entry-start-cta" type="button" onClick={(e) => { e.stopPropagation(); startFromPoster(); }}>
            NHẤN ĐỂ TIẾP TỤC <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>
    );
  }
  if (stage === 'intro') return <Intro onDone={afterIntro} />;
  if (stage === 'login' || stage === 'sync' || stage === 'enter') {
    return (
      <div className={`gate-stack${fromIntro ? ' fade-in' : ''}`}>
        <Backdrop from={fromIntro ? 0 : 0.6} />
        {stage === 'login' && <Login recovery={recovery} onDone={() => { setRecovery(false); void proceed(); }} />}
        {stage === 'sync' && <div className="gate transparent"><div className="tap-hint">Đang đồng bộ tiến độ…</div></div>}
        {stage === 'enter' && (useGameStore.getState().game.seenPrologue ? (
          <div className="gate transparent enter">
            <h1 className="gate-title">APOCALYPSE<br />EMPIRE</h1>
            <button className="btn primary enter-btn" onClick={() => { enterFullscreenLandscape(); setStage('game'); }}>BẮT ĐẦU HÀNH TRÌNH</button>
          </div>
        ) : (
          <Story onStart={() => { enterFullscreenLandscape(); useGameStore.getState().actions.markPrologueSeen(); setStage('game'); }} />
        ))}
      </div>
    );
  }
  return (
    <>
      {children}
      {introOpen && <Intro onDone={() => setIntroOpen(false)} />}
      {storyOpen && <Story replay onStart={() => setStoryOpen(false)} />}
    </>
  );
}
