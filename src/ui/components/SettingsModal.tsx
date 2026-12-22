import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAudioSettings, isMuted, playSfx, setAudioSettings, setMuted, subscribeMuted } from '@/audio/audio';
import type { Settings } from '@/core/types';
import { SAVE_VERSION } from '@/core/stateUtils';
import { GAME_TIMEZONE, secToNextDay, zonedParts } from '@/systems/clock';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { cloudEnabled, currentUser, isGuest, linkEmail, linkGoogle, signOutKeepSave } from '@/services/cloud';
import type { User } from '@supabase/supabase-js';
import { Modal } from './Modal';
import { Button, Card } from './ui';

const APP_VERSION = '0.1.0';
const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const p2 = (n: number) => String(n).padStart(2, '0');

/** Đăng xuất: hộp xác nhận (khách bị cảnh báo mất tiến độ + nút Liên kết). Save được lưu/đồng bộ lần cuối và KHÔNG bị xóa. */
function LogoutRow({ guest, onLink }: { guest: boolean; onLink: () => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const doLogout = async () => {
    setBusy(true);
    try { await signOutKeepSave(); } catch { /* vẫn đăng xuất cục bộ */ }
    useUiStore.getState().endSession();
  };
  return (
    <>
      <div className="item">
        <div className="grow muted">Tài khoản</div>
        <button className="btn sm danger" onClick={() => setAsk(true)}>Đăng xuất</button>
      </div>
      {ask && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={(e) => { e.stopPropagation(); setAsk(false); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Đăng xuất?</h3>
            {guest && <p style={{ color: '#ffb0a6' }}>Tài khoản khách không thể khôi phục sau khi đăng xuất — hãy liên kết email/Google trước.</p>}
            <p className="muted">Tiến độ sẽ được lưu lại trước khi thoát.</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {guest && <button className="btn primary grow" disabled={busy} onClick={() => { setAsk(false); onLink(); }}>Liên kết</button>}
              <button className="btn danger grow" disabled={busy} onClick={() => void doLogout()}>{busy ? '...' : 'Đăng xuất'}</button>
              <button className="btn grow" disabled={busy} onClick={() => setAsk(false)}>Hủy</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Tài khoản đám mây: hiện email, cho khách liên kết email/Google; luôn có nút Đăng xuất. */
function AccountRow() {
  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState(false);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { void currentUser().then(setUser); }, []);
  if (!cloudEnabled || !user) return <LogoutRow guest={false} onLink={() => {}} />;
  const guest = isGuest(user);
  const run = async (fn: () => Promise<void>, ok?: string) => { try { await fn(); setMsg(ok ?? ''); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="grow"><span className="muted">Tài khoản</span><br /><b>{guest ? '👤 Khách (chưa liên kết)' : user.email ?? 'Google'}</b></div>
      <LogoutRow guest={guest} onLink={() => setForm(true)} />
      {guest && !form && (
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn sm grow" onClick={() => setForm(true)}>Liên kết email</button>
          <button className="btn sm grow" onClick={() => void run(linkGoogle)}>Liên kết Google</button>
        </div>
      )}
      {guest && form && (
        <form style={{ display: 'grid', gap: 6, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void run(() => linkEmail(email, pw), 'Đã gửi email xác nhận – bấm link trong email để hoàn tất liên kết.'); }}>
          <input className="input" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" type="password" required minLength={6} placeholder="Mật khẩu (≥ 6 ký tự)" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn sm primary" type="submit">Liên kết</button>
        </form>
      )}
      {msg && <div className="muted" style={{ marginTop: 6 }}>{msg}</div>}
    </div>
  );
}


/** Chọn 1 trong nhiều giá trị (nút bấm ≥ 44px). */
function Seg<T extends string>({ value, opts, onPick, label }: { value: T; opts: [T, string][]; onPick: (v: T) => void; label: string }) {
  return (
    <div className="item" style={{ flexWrap: 'wrap' }}>
      <div className="grow muted">{label}</div>
      <div className="seg">{opts.map(([v, t]) => <button key={v} className={`btn sm ${v === value ? 'on' : ''}`} aria-pressed={v === value} onClick={() => onPick(v)}>{t}</button>)}</div>
    </div>
  );
}
function Toggle({ label, on, onChange, onText = 'Bật', offText = 'Tắt' }: { label: string; on: boolean; onChange: (v: boolean) => void; onText?: string; offText?: string }) {
  return (
    <div className="item">
      <div className="grow muted">{label}</div>
      <button className="btn sm" role="switch" aria-checked={on} onClick={() => onChange(!on)}>{on ? onText : offText}</button>
    </div>
  );
}

const encode = (o: unknown) => btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const decode = (t: string): unknown => {
  const s = t.trim();
  return JSON.parse(s.startsWith('{') ? s : decodeURIComponent(escape(atob(s))));
};

/** Kiểm tra gói sao lưu: đúng định dạng và không mới hơn phiên bản save hiện tại. Trả về game hoặc lỗi. */
function parseBackup(text: string): { game: unknown; audio?: unknown } | string {
  let o: { app?: string; version?: number; game?: { profile?: unknown; day?: unknown }; audio?: unknown };
  try { o = decode(text) as typeof o; } catch { return 'Dữ liệu không đọc được.'; }
  if (!o || o.app !== 'apocalypse-empire' || !o.game || typeof o.game !== 'object' || !o.game.profile || typeof o.game.day !== 'number') return 'Không phải bản sao lưu của game.';
  if (typeof o.version !== 'number') return 'Thiếu phiên bản save.';
  if (o.version > SAVE_VERSION) return `Bản sao lưu mới hơn (v${o.version}) so với game (v${SAVE_VERSION}). Hãy cập nhật game.`;
  return { game: o.game, audio: o.audio };
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const s = useGame((g) => g.settings);
  const act = useActions();
  const toast = useUiStore.getState().toast;
  const set = (p: Partial<Settings>) => act.setSettings(p);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const au = useSyncExternalStore(subscribeMuted, getAudioSettings);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const z = zonedParts(now), left = secToNextDay(now);
  const [layer, setLayer] = useState<null | 'wipe1' | 'wipe2' | 'terms' | 'privacy' | 'import'>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const escRef = useRef<() => void>(() => {});
  escRef.current = () => { if (layer) setLayer(null); else onClose(); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') escRef.current(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const bundle = () => ({ app: 'apocalypse-empire', version: SAVE_VERSION, exportedAt: new Date().toISOString(), game: useGameStore.getState().game, audio: { ...au, muted } });
  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(bundle())], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `apocalypse-empire-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Đã xuất tệp sao lưu');
  };
  const exportCode = async () => {
    try { await navigator.clipboard.writeText(encode(bundle())); toast('Đã sao chép mã sao lưu'); } catch { setCode(encode(bundle())); setLayer('import'); toast('Không tự sao chép được – hãy sao chép mã trong ô.', 'error'); }
  };
  const doImport = (text: string) => {
    const r = parseBackup(text);
    if (typeof r === 'string') { setErr(r); return; }
    act.importSave(r.game);
    const a = r.audio as { master?: number; music?: number; sfx?: number; vibrate?: boolean; musicOn?: boolean; muted?: boolean } | undefined;
    if (a && typeof a === 'object') {
      const { muted: m, ...rest } = a;
      setAudioSettings(rest);
      if (typeof m === 'boolean') setMuted(m);
    }
    setErr(''); setCode(''); setLayer(null);
    toast('Đã nhập dữ liệu');
  };
  const onFile = async (f: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { setErr('Tệp quá lớn.'); return; }
    doImport(await f.text());
  };
  const diag = () => `Apocalypse Empire v${APP_VERSION} · save v${SAVE_VERSION} · ${navigator.userAgent}`;
  const report = async () => {
    try { await navigator.clipboard.writeText(diag()); toast('Đã sao chép thông tin lỗi – hãy dán khi báo lỗi'); } catch { toast(diag()); }
  };

  return (
    <Modal onClose={onClose} className="st">
      <div className="row" style={{ alignItems: 'center' }}>
        <h3 className="grow" style={{ margin: 0 }}>⚙️ Cài đặt</h3>
        <button className="btn sm" style={{ minWidth: 44 }} aria-label="Đóng" onClick={onClose}>✕</button>
      </div>

      <h4>🔊 Âm thanh</h4>
      <Toggle label="Âm thanh" on={!muted} onChange={(v) => setMuted(!v)} />
      <Toggle label="Nhạc nền" on={au.musicOn} onChange={(v) => setAudioSettings({ musicOn: v })} />
      {([['master', 'Âm tổng'], ['music', 'Nhạc nền'], ['sfx', 'Hiệu ứng']] as const).map(([k, label]) => (
        <div className="item" key={k}>
          <div className="grow muted">{label}</div>
          <input type="range" min={0} max={1} step={0.05} value={au[k]} data-sfx="none" aria-label={label} style={{ width: 140, minHeight: 44 }}
            onChange={(e) => setAudioSettings({ [k]: Number(e.target.value) })} onPointerUp={() => playSfx('click')} />
        </div>
      ))}
      <Toggle label="Rung" on={au.vibrate} onChange={(v) => setAudioSettings({ vibrate: v })} />
      <div className="muted small" style={{ padding: '2px 4px' }}>iPhone: tắt chế độ im lặng để nghe âm thanh</div>

      <h4>🖥️ Đồ họa</h4>
      <Seg label="Chất lượng" value={s.quality} onPick={(quality) => set({ quality })} opts={[['high', 'Cao'], ['medium', 'Vừa'], ['low', 'Thấp'], ['auto', 'Tự động']]} />
      <Toggle label="Giảm chuyển động" on={s.reduceMotion} onChange={(reduceMotion) => set({ reduceMotion })} />

      <h4>🎮 Điều khiển</h4>
      <Toggle label="Chế độ tay trái" on={s.leftHand} onChange={(leftHand) => set({ leftHand })} />
      <Seg label="Cỡ nút" value={s.btnSize} onPick={(btnSize) => set({ btnSize })} opts={[['sm', 'Nhỏ'], ['md', 'Vừa'], ['lg', 'Lớn']]} />
      <Toggle label="Tự động nhắm" on={s.autoAim} onChange={(autoAim) => set({ autoAim })} />

      <h4>🎨 Giao diện</h4>
      <Seg label="Cỡ chữ" value={s.fontSize} onPick={(fontSize) => set({ fontSize })} opts={[['md', 'Vừa'], ['lg', 'Lớn']]} />
      <Toggle label="Gợi ý" on={s.hints} onChange={(hints) => set({ hints })} />

      <h4>⏱️ Thời gian</h4>
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{p2(z.h)}:{p2(z.mi)}:{p2(z.s)}</div>
        <div className="muted">{DOW[z.dow]}, {p2(z.d)}/{p2(z.mo)}/{z.y} · {GAME_TIMEZONE === 'Asia/Ho_Chi_Minh' ? 'Giờ Việt Nam' : GAME_TIMEZONE}</div>
        <div style={{ marginTop: 6 }}>⏳ Làm mới ngày sau <b style={{ fontVariantNumeric: 'tabular-nums' }}>{p2(Math.floor(left / 3600))}:{p2(Math.floor(left / 60) % 60)}:{p2(left % 60)}</b></div>
      </div>

      <h4>👤 Tài khoản</h4>
      <AccountRow />
      <div className="item">
        <div className="grow muted">Xóa dữ liệu</div>
        <button className="btn sm danger" onClick={() => setLayer('wipe1')}>🗑️ Xóa</button>
      </div>

      <h4>💾 Sao lưu</h4>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn sm grow" onClick={exportFile}>⬇️ Xuất tệp JSON</button>
        <button className="btn sm grow" onClick={() => void exportCode()}>📋 Sao chép mã</button>
        <button className="btn sm grow" onClick={() => { setErr(''); setLayer('import'); }}>⬆️ Nhập lại</button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />

      <h4>📖 Cốt truyện & hướng dẫn</h4>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn sm grow" onClick={() => { useUiStore.getState().setIntroOpen(true); onClose(); }}>▶ Đoạn mở đầu</button>
        <button className="btn sm grow" onClick={() => { useUiStore.getState().setStoryOpen(true); onClose(); }}>📖 Cốt truyện</button>
      </div>
      <Card>
        <div className="item">
          <div className="grow">
            <b>🧭 Xem lại hướng dẫn</b>
            <div className="muted small">Chạy lại hướng dẫn tân thủ từ Bước 1</div>
          </div>
          <Button variant="primary" className="sm" aria-label="Xem lại hướng dẫn" onClick={() => { onClose(); act.replayTutorial(); }}>Xem lại</Button>
        </div>
      </Card>

      <h4>ℹ️ Giới thiệu</h4>
      <div className="item"><div className="grow muted">Biểu tượng</div><span className="small">Tự vẽ SVG cho game, không dùng tài nguyên ngoài</span></div>
      <div className="item"><div className="grow muted">Phiên bản</div><b>{APP_VERSION} (save v{SAVE_VERSION})</b></div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button className="btn sm grow" onClick={() => setLayer('terms')}>Điều khoản</button>
        <button className="btn sm grow" onClick={() => setLayer('privacy')}>Quyền riêng tư</button>
        <button className="btn sm grow" onClick={() => void report()}>🐞 Báo lỗi</button>
      </div>
      <button className="btn primary" style={{ width: '100%', marginTop: 14 }} onClick={onClose}>Đóng</button>

      {layer && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={(e) => { e.stopPropagation(); setLayer(null); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {layer === 'wipe1' && (<>
              <h3>Xóa toàn bộ dữ liệu?</h3>
              <p className="muted">Tiến độ trên thiết bị này sẽ bị xóa. Bạn nên xuất sao lưu trước.</p>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn danger grow" onClick={() => setLayer('wipe2')}>Tiếp tục</button>
                <button className="btn grow" onClick={() => setLayer(null)}>Hủy</button>
              </div>
            </>)}
            {layer === 'wipe2' && (<>
              <h3>Xác nhận lần cuối</h3>
              <p style={{ color: '#ffb0a6' }}>Hành động này KHÔNG thể hoàn tác. Xóa vĩnh viễn?</p>
              <div className="row" style={{ gap: 8 }}>
                <button className="btn danger grow" onClick={() => { act.resetSave(); setLayer(null); toast('Đã xóa dữ liệu'); onClose(); }}>Xóa vĩnh viễn</button>
                <button className="btn grow" onClick={() => setLayer(null)}>Hủy</button>
              </div>
            </>)}
            {(layer === 'terms' || layer === 'privacy') && (<>
              <h3>{layer === 'terms' ? 'Điều khoản sử dụng' : 'Chính sách bảo mật'}</h3>
              <p className="muted">Trang tạm thời — nội dung chính thức sẽ được cập nhật trước khi phát hành. Tiến độ chơi được lưu trên thiết bị của bạn{cloudEnabled ? ' và đồng bộ lên tài khoản.' : '.'}</p>
              <button className="btn primary" style={{ width: '100%' }} onClick={() => setLayer(null)}>Đóng</button>
            </>)}
            {layer === 'import' && (<>
              <h3>Nhập dữ liệu</h3>
              <p className="muted">Dữ liệu hiện tại sẽ bị thay thế. Chọn tệp JSON hoặc dán mã sao lưu.</p>
              <button className="btn" style={{ width: '100%', marginBottom: 8 }} onClick={() => fileRef.current?.click()}>📁 Chọn tệp JSON</button>
              <textarea className="input" placeholder="Dán mã sao lưu…" value={code} onChange={(e) => { setCode(e.target.value); setErr(''); }} />
              {err && <div className="pf-err">{err}</div>}
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <button className="btn primary grow" disabled={!code.trim()} onClick={() => doImport(code)}>Nhập</button>
                <button className="btn grow" onClick={() => setLayer(null)}>Hủy</button>
              </div>
            </>)}
          </div>
        </div>
      )}
    </Modal>
  );
}
