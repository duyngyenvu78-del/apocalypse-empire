import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type SyntheticEvent, type ReactNode } from 'react';
import { LoadingScreen } from '../components/ui';
import { createPortal } from 'react-dom';
import { initAudioOnFirstGesture, isMuted, playSfx, setMuted, startIntroMusic, subscribeMuted } from '@/audio/audio';
import { useUiStore } from '@/store/uiStore';
import {
  cloudEnabled, currentUser, pullMerge, switchAccount, resetPassword, setNewPassword, signIn, signInGoogle, signInGuest, signUp, startAutosync, supabase,
} from '@/services/cloud';
import { Intro } from './Intro';
import { Backdrop } from './Backdrop';
import { Story } from './Story';
import { useGameStore } from '@/store/gameStore';
import { Character3D } from '../components/Character3D';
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

const VERSION = 'v0.1.0';

/** Skyline thành phố đổ nát (SVG data-URI, ghép lặp ngang). Sinh có seed để ổn định giữa các lần chạy. */
function skylineUri(seed: number, hMin: number, hMax: number, fill: string, lit: boolean): string {
  let r = seed;
  const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
  const W = 1200, H = 300;
  let body = '', win = '', x = 0;
  while (x < W) {
    const w = Math.min(W - x, 36 + rnd() * 90), top = H - (hMin + rnd() * (hMax - hMin)), kind = rnd();
    if (kind < 0.38) body += `M${x.toFixed(0)} ${H}V${(top + rnd() * 26).toFixed(0)}L${(x + w * 0.45).toFixed(0)} ${top.toFixed(0)}L${(x + w * 0.62).toFixed(0)} ${(top + 22 + rnd() * 30).toFixed(0)}L${(x + w).toFixed(0)} ${(top + 6).toFixed(0)}V${H}Z`;
    else if (kind < 0.55) body += `M${x.toFixed(0)} ${H}V${top.toFixed(0)}H${(x + w).toFixed(0)}V${H}ZM${(x + w * 0.5).toFixed(0)} ${top.toFixed(0)}V${(top - 18 - rnd() * 26).toFixed(0)}h2V${top.toFixed(0)}Z`;
    else body += `M${x.toFixed(0)} ${H}V${top.toFixed(0)}H${(x + w).toFixed(0)}V${H}Z`;
    if (lit) for (let k = 0; k < 3; k++) if (rnd() < 0.35) win += `M${(x + 6 + rnd() * (w - 16)).toFixed(0)} ${(top + 20 + rnd() * (H - top - 40)).toFixed(0)}h4v6h-4Z`;
    x += w + rnd() * 6;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path fill="${fill}" d="${body}"/>${win ? `<path fill="#d0652a" opacity=".55" d="${win}"/>` : ''}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Hạt tro / tàn lửa (Fire) / khói tím (Void) bằng Canvas. Tự giảm số hạt trên điện thoại/máy yếu, dừng khi ẩn tab. */
function runParticles(canvas: HTMLCanvasElement, fireEl: HTMLElement, voidEl: HTMLElement): () => void {
  const g = canvas.getContext('2d');
  if (!g) return () => {};
  const mobile = window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 600;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  let n = mobile ? 18 : 40;
  if ((navigator.hardwareConcurrency || 4) <= 4 || mem <= 2) n = Math.max(10, Math.round(n * 0.6));
  const lite = n < 24, dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 1.5);
  const sprite = (rgb: string) => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d')!, gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.4, `rgba(${rgb},.45)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    return c;
  };
  const sprites = [sprite('196,176,156'), sprite('255,118,40'), sprite('176,112,255')];
  type Box = { x: number; y: number; w: number; h: number };
  let W = 1, H = 1, fr: Box = { x: 0, y: 0, w: 0, h: 0 }, vr = fr;
  const layout = () => {
    const b = canvas.getBoundingClientRect();
    W = b.width; H = b.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const rel = (el: HTMLElement): Box => { const r = el.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }; };
    fr = rel(fireEl); vr = rel(voidEl);
  };
  type P = { x: number; y: number; vx: number; vy: number; s: number; age: number; max: number; k: number; a: number; ph: number };
  const spawn = (p: P, k: number, initial: boolean) => {
    const rd = Math.random;
    p.k = k; p.ph = rd() * 6.28; p.age = initial ? rd() * 5 : 0;
    if (k === 0) { p.x = rd() * W; p.y = initial ? rd() * H : H + 8; p.vx = (rd() - 0.5) * 12; p.vy = -(6 + rd() * 12); p.s = 3 + rd() * 5; p.max = 12 + rd() * 10; p.a = 0.25 + rd() * 0.25; }
    else if (k === 1) { p.x = fr.x + fr.w * (0.1 + rd() * 0.8); p.y = fr.y + fr.h * (0.45 + rd() * 0.5); p.vx = (rd() - 0.5) * 24; p.vy = -(26 + rd() * 36); p.s = 4 + rd() * 6; p.max = 2.5 + rd() * 2.5; p.a = 0.85; }
    else { p.x = vr.x + vr.w * (0.05 + rd() * 0.9); p.y = vr.y + vr.h * (0.3 + rd() * 0.65); p.vx = (rd() - 0.5) * 14; p.vy = -(14 + rd() * 18); p.s = 14 + rd() * 18; p.max = 3 + rd() * 3; p.a = 0.3; }
  };
  layout();
  const ps: P[] = Array.from({ length: n }, (_, i) => { const p = {} as P; spawn(p, i % 10 < 4 ? 0 : i % 10 < 7 ? 1 : 2, true); return p; });
  let raf = 0, last = 0;
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    const step = (t - last) / 1000;
    if (step < (lite ? 0.032 : 0.015)) return;
    last = t;
    const dt = Math.min(step, 0.1);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.age += dt;
      if (p.age >= p.max) { spawn(p, p.k, false); continue; }
      p.x += (p.vx + Math.sin(p.ph + p.age * 1.3) * 8) * dt; p.y += p.vy * dt;
      g.globalAlpha = Math.sin((p.age / p.max) * Math.PI) * p.a;
      g.drawImage(sprites[p.k]!, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
  };
  const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const vis = () => (document.hidden ? stop() : start());
  const lay = window.setTimeout(layout, 1000); // sau hiệu ứng vào cảnh
  window.addEventListener('resize', layout); document.addEventListener('visibilitychange', vis);
  start();
  return () => { stop(); window.clearTimeout(lay); window.removeEventListener('resize', layout); document.removeEventListener('visibilitychange', vis); };
}

/** Thiếu ảnh nhân vật → ẩn <img>, hiện bóng đen tạm. */
const missing = (e: SyntheticEvent<HTMLImageElement>) => { const t = e.currentTarget; t.style.display = 'none'; t.closest('.entry-hero')?.classList.add('hero-missing'); };

function Poster({ leaving, onStart }: { leaving: boolean; onStart: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fireRef = useRef<HTMLDivElement>(null);
  const voidRef = useRef<HTMLDivElement>(null);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const city = useMemo(() => ({ far: skylineUri(7, 90, 230, '#2a0f1a', false), near: skylineUri(23, 50, 170, '#0c0608', true) }), []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('entry-open');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.motion === 'reduce';
    const stopP = !reduce && canvasRef.current && fireRef.current && voidRef.current ? runParticles(canvasRef.current, fireRef.current, voidRef.current) : () => {};
    const vis = () => rootRef.current?.classList.toggle('entry-paused', document.hidden);
    document.addEventListener('visibilitychange', vis);
    return () => { root.classList.remove('entry-open'); stopP(); document.removeEventListener('visibilitychange', vis); };
  }, []);

  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStart(); } };

  return createPortal(
    <div ref={rootRef} className={`entry${leaving ? ' entry-leaving' : ''}`} role="button" tabIndex={0} aria-label="Nhấn để tiếp tục" onClick={onStart} onKeyDown={onKey}>
      <div className="entry-sky" aria-hidden="true" />
      <div className="entry-moon" aria-hidden="true" />
      <div className="entry-city entry-city-far" style={{ backgroundImage: city.far }} aria-hidden="true" />
      <div className="entry-beam" aria-hidden="true" />
      <div className="entry-fog entry-fog-c" aria-hidden="true" />
      <div className="entry-city entry-city-near" style={{ backgroundImage: city.near }} aria-hidden="true" />
      <div className="entry-fog entry-fog-a" aria-hidden="true" />
      <div className="entry-ground" aria-hidden="true" />
      <div className="entry-stage" aria-hidden="true">
        <div ref={fireRef} className="entry-hero entry-hero-fire">
          <i className="hero-shadow" />
          <div className="hero-bob">
            <i className="hero-aura hero-aura-fire" />
            <img className="hero-img" src="/assets/hero/fire.png" alt="" width={579} height={839} fetchPriority="high" decoding="async" draggable={false} onError={missing} />
            <img className="hero-refl" src="/assets/hero/fire.png" alt="" decoding="async" draggable={false} onError={missing} />
          </div>
        </div>
        <div ref={voidRef} className="entry-hero entry-hero-void">
          <i className="hero-shadow" />
          <div className="hero-bob">
            <i className="hero-aura hero-aura-void" />
            <i className="hero-smoke hero-smoke-1" />
            <i className="hero-smoke hero-smoke-2" />
            <img className="hero-img" src="/assets/hero/void.png" alt="" width={468} height={757} fetchPriority="high" decoding="async" draggable={false} onError={missing} />
            <img className="hero-refl" src="/assets/hero/void.png" alt="" decoding="async" draggable={false} onError={missing} />
          </div>
        </div>
      </div>
      <div className="entry-fog entry-fog-b entry-fog-low" aria-hidden="true" />
      <canvas ref={canvasRef} className="entry-canvas" aria-hidden="true" />
      <div className="entry-vignette" aria-hidden="true" />
      <div className="entry-copy">
        <p className="entry-kicker">NHẬT KÝ CUỐI CÙNG · NGÀY 01</p>
        <h1 className="entry-title">APOCALYPSE<br />EMPIRE</h1>
        <p className="entry-subtitle">Khi tín hiệu tắt, hy vọng là thứ cuối cùng còn lại.</p>
        <button className="entry-start-cta" type="button" data-sfx="none" tabIndex={-1}>NHẤN ĐỂ TIẾP TỤC ›</button>
      </div>
      <div className="entry-foot">
        <button className="entry-mute" type="button" aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'} onClick={(e) => { e.stopPropagation(); setMuted(!muted); }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9v6h4l5 4V5L8 9H4z" />
            {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
          </svg>
        </button>
        <span className="entry-ver">{VERSION}</span>
      </div>
      <div className="entry-flash" aria-hidden="true" />
    </div>,
    document.body,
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
    playSfx('start'); // tiếng "thịch" trầm
    const seen = !!localStorage.getItem(INTRO_KEY);
    if (seen) startIntroMusic(8); // lần đầu thì màn Intro tự phát nhạc mở đầu
    window.setTimeout(() => {
      if (seen) void proceed();
      else setStage('intro');
    }, 650);
  };

  if (stage === 'tap') return <Poster leaving={leavingPoster} onStart={startFromPoster} />;
  if (stage === 'intro') return <Intro onDone={afterIntro} />;
  if (stage === 'login' || stage === 'sync' || stage === 'enter') {
    return createPortal(
      <div className={`gate-stack${fromIntro ? ' fade-in' : ''}`}>
        <Backdrop from={fromIntro ? 0 : 0.6} />
        {stage === 'login' && <Login recovery={recovery} onDone={() => { setRecovery(false); void proceed(); }} />}
        {stage === 'sync' && <LoadingScreen />}
        {stage === 'enter' && (useGameStore.getState().game.seenPrologue ? (
          <div className="gate transparent enter">
            <h1 className="gate-title">APOCALYPSE<br />EMPIRE</h1>
            <button className="btn primary enter-btn" onClick={() => { enterFullscreenLandscape(); setStage('game'); }}>BẮT ĐẦU HÀNH TRÌNH</button>
          </div>
        ) : (
          <Story onStart={() => { enterFullscreenLandscape(); useGameStore.getState().actions.markPrologueSeen(); setStage('game'); }} />
        ))}
      </div>,
      document.body,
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
