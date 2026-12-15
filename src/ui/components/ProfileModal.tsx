import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { playSfx, getAudioSettings, isMuted, setAudioSettings, setMuted, subscribeMuted } from '@/audio/audio';
import { GAME_TIMEZONE, secToNextDay, zonedParts } from '@/systems/clock';
import { myAllianceName } from '@/systems/territory';
import { getCosmetic } from '@/data/cosmetics';
import { useActions, useGame } from '@/store/gameStore';
import { RENAME_GEM_COST } from '@/core/balance';
import { normalizeName, validateName } from '@/systems/cosmetics';
import { useUiStore } from '@/store/uiStore';
import { cloudEnabled, currentUser, isGuest, linkEmail, linkGoogle, signOutKeepSave } from '@/services/cloud';
import type { User } from '@supabase/supabase-js';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { fmt } from '../format';

const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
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

const MAX_UPLOAD = 10 * 1024 * 1024;
const AVATAR_PX = 160;

/** 8 avatar có sẵn: SVG nhỏ (nền + đầu + thân), lưu thẳng vào avatarUrl dạng data URL. */
const PRESETS: string[] = [
  ['#2f4a2a', '#e8c39e', '#3b2a1a'], ['#4a2a2a', '#f1d0b0', '#111111'], ['#2a3d4a', '#d9a97c', '#7a4b1e'], ['#3d2a4a', '#f3d5b5', '#c9a227'],
  ['#4a3d2a', '#c68863', '#222222'], ['#2a4a45', '#efc9a5', '#a8341c'], ['#44442a', '#b9835c', '#e8e8e8'], ['#2a2a2a', '#e0b890', '#5b3a8a'],
].map(([bg, skin, hair], i) => {
  const body = ['#6b8f3a', '#a33a2e', '#3a6f9a', '#8a5aa8', '#b88a2e', '#2e9a8a', '#7a7a7a', '#c4682e'][i];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${bg}"/><path d="M10 64c2-16 12-22 22-22s20 6 22 22z" fill="${body}"/><circle cx="32" cy="27" r="12" fill="${skin}"/><path d="M19 25c0-9 6-14 13-14s13 5 13 14c-4-4-9-6-13-6s-9 2-13 6z" fill="${hair}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
});

/** Đọc ảnh theo đúng hướng EXIF (createImageBitmap, dự phòng <img> – trình duyệt hiện đại tự xoay). */
async function loadBitmap(file: File): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void }> {
  try {
    const b = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { src: b, w: b.width, h: b.height, done: () => b.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
    } catch (e) { URL.revokeObjectURL(url); throw e; }
  }
}

/** Cắt vuông ở giữa → thu nhỏ tối đa 160x160 → JPEG 0.7 (base64). */
async function fileToAvatar(file: File): Promise<string> {
  const bm = await loadBitmap(file);
  try {
    if (!bm.w || !bm.h) throw new Error('empty');
    const side = Math.min(bm.w, bm.h), out = Math.min(AVATAR_PX, side);
    const c = document.createElement('canvas');
    c.width = c.height = out;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.fillStyle = '#18201a';
    ctx.fillRect(0, 0, out, out);
    ctx.drawImage(bm.src, (bm.w - side) / 2, (bm.h - side) / 2, side, side, 0, 0, out, out);
    return c.toDataURL('image/jpeg', 0.7);
  } finally { bm.done(); }
}

/** Thử ghi thật vào localStorage trước khi lưu, tránh mất ảnh âm thầm khi bộ nhớ đầy. */
function canStore(data: string): boolean {
  const k = 'apocalypse-empire.probe';
  try { localStorage.setItem(k, data); localStorage.removeItem(k); return true; } catch { return false; }
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Bảng hồ sơ nhanh (bấm avatar): thông tin tài khoản + đồng hồ giờ VN + đếm ngược làm mới ngày. */
export function ProfileModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s);
  const act = useActions();
  const toast = useUiStore.getState().toast;
  const fileRef = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const free = g.profile.renameCount < 1;
  const draftName = normalizeName(draft);
  const draftErr = !draftName ? null : draftName === g.profile.name ? 'Tên mới trùng tên hiện tại.' : validateName(draftName);
  const saveAvatar = (url: string): boolean => {
    if (url && !canStore(url)) { toast('Bộ nhớ trình duyệt đã đầy, không lưu được ảnh.', 'error'); return false; }
    act.setAvatar(url);
    return true;
  };
  const onFile = async (f: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!f) return;
    if (f.size > MAX_UPLOAD) { toast('Ảnh quá lớn (tối đa 10MB).', 'error'); return; }
    if (!f.type.startsWith('image/')) { toast('Tệp không phải ảnh.', 'error'); return; }
    try {
      if (saveAvatar(await fileToAvatar(f))) toast('Đã cập nhật ảnh đại diện');
    } catch { toast('Không đọc được ảnh, hãy thử ảnh khác.', 'error'); }
  };
  const submitRename = () => {
    if (busy || !draftName || draftErr) return;
    setBusy(true);
    const okd = act.rename(draftName);
    setBusy(false);
    if (okd) { setConfirm(false); setEditing(false); }
    else setConfirm(false);
  };
  // Esc: đóng lớp trong cùng trước, rồi tới modal.
  const escRef = useRef<() => void>(() => {});
  escRef.current = () => { if (confirm) setConfirm(false); else if (editing) setEditing(false); else onClose(); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') escRef.current(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const au = useSyncExternalStore(subscribeMuted, getAudioSettings);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const z = zonedParts(now), left = secToNextDay(now);
  const start = zonedParts(g.profile.createdAt);
  const rows: [string, string][] = [
    ['ID', g.profile.playerId.slice(0, 8).toUpperCase()],
    ['Ngày sinh tồn', `Ngày ${g.day} (kỷ lục ${g.bestDay})`],
    ['Bắt đầu chơi', `${p2(start.d)}/${p2(start.mo)}/${start.y}`],
    ['Khung avatar', getCosmetic(g.cosmetics.equipped.frame)?.name ?? '—'],
    ['Liên minh', myAllianceName(g.territory)],
    ['Quái đã hạ', fmt(g.stats.kills)],
  ];
  return (
    <Modal onClose={onClose} className="pf">
      <button className="pf-x" aria-label="Đóng" onClick={onClose}>✕</button>
      <div className="who" style={{ marginBottom: 10 }}>
        <button className="pf-ava" aria-label="Đổi ảnh đại diện" onClick={() => fileRef.current?.click()}>
          <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.cosmetics.equipped.character} imageUrl={g.profile.avatarUrl} size="100%" />
          <span className="pf-cam" aria-hidden>📷</span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b style={{ fontSize: 18, overflowWrap: 'anywhere' }}>{g.profile.name}</b>
          <div style={{ marginTop: 4 }}>
            <button className="btn sm" style={{ minHeight: 44 }} onClick={() => { setDraft(g.profile.name); setEditing((v) => !v); }}>✏️ Đổi tên</button>
          </div>
        </div>
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <button className="btn sm" style={{ minHeight: 44 }} onClick={() => setPicking((v) => !v)}>🖼️ Avatar có sẵn</button>
        {g.profile.avatarUrl && <button className="btn sm danger" style={{ minHeight: 44 }} onClick={() => saveAvatar('')}>Xóa ảnh</button>}
      </div>
      {picking && (
        <div className="pf-presets">
          {PRESETS.map((u, i) => (
            <button key={i} className={g.profile.avatarUrl === u ? 'on' : ''} aria-label={`Avatar ${i + 1}`} onClick={() => saveAvatar(u)}><img src={u} alt="" /></button>
          ))}
        </div>
      )}
      {editing && (
        <div className="card" style={{ marginBottom: 10 }}>
          <input className="input" value={draft} maxLength={40} autoFocus placeholder="Tên mới (2–16 ký tự)" onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && draftName && !draftErr) { free ? submitRename() : setConfirm(true); } }} />
          <div className="muted" style={{ marginTop: 4 }}>{free ? 'Lần đầu: Miễn phí' : `Phí đổi tên: ${RENAME_GEM_COST} 💎`} · Bạn có {fmt(g.gems)} 💎</div>
          {draftErr && <div className="pf-err">{draftErr}</div>}
          <button className="btn primary" style={{ marginTop: 8, minHeight: 44, width: '100%' }} disabled={busy || !draftName || !!draftErr}
            onClick={() => (free ? submitRename() : setConfirm(true))}>{free ? 'Đổi tên' : `Đổi tên (-${RENAME_GEM_COST} 💎)`}</button>
        </div>
      )}
      {confirm && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={(e) => { e.stopPropagation(); setConfirm(false); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Xác nhận đổi tên</h3>
            <p>Đổi tên thành <b>{draftName}</b> và trừ <b>{RENAME_GEM_COST} 💎</b>?</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn primary grow" style={{ minHeight: 44 }} disabled={busy} onClick={submitRename}>Xác nhận</button>
              <button className="btn grow" style={{ minHeight: 44 }} disabled={busy} onClick={() => setConfirm(false)}>Hủy</button>
            </div>
          </div>
        </div>
      )}
      <div className="card" style={{ textAlign: 'center', marginBottom: 10 }}>
        <div style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{p2(z.h)}:{p2(z.mi)}:{p2(z.s)}</div>
        <div className="muted">{DOW[z.dow]}, {p2(z.d)}/{p2(z.mo)}/{z.y} · {GAME_TIMEZONE === 'Asia/Ho_Chi_Minh' ? 'Giờ Việt Nam' : GAME_TIMEZONE}</div>
        <div style={{ marginTop: 6 }}>⏳ Làm mới ngày sau <b style={{ fontVariantNumeric: 'tabular-nums' }}>{p2(Math.floor(left / 3600))}:{p2(Math.floor(left / 60) % 60)}:{p2(left % 60)}</b></div>
      </div>
      {rows.map(([k, v]) => (
        <div className="item" key={k}><div className="grow muted">{k}</div><b>{v}</b></div>
      ))}
      <div className="item">
        <div className="grow muted">Âm thanh</div>
        <button className="btn sm" onClick={() => setMuted(!muted)}>{muted ? '🔇 Tắt' : '🔊 Bật'}</button>
      </div>
      {([['master', 'Âm tổng'], ['music', 'Nhạc nền'], ['sfx', 'Hiệu ứng']] as const).map(([k, label]) => (
        <div className="item" key={k}>
          <div className="grow muted">{label}</div>
          <input type="range" min={0} max={1} step={0.05} value={au[k]} data-sfx="none" aria-label={label} style={{ width: 130 }}
            onChange={(e) => setAudioSettings({ [k]: Number(e.target.value) })}
            onPointerUp={() => playSfx('click')} />
        </div>
      ))}
      <div className="item">
        <div className="grow muted">Rung</div>
        <button className="btn sm" onClick={() => setAudioSettings({ vibrate: !au.vibrate })}>{au.vibrate ? '📳 Bật' : '📴 Tắt'}</button>
      </div>
      <div className="muted small" style={{ padding: '2px 4px 8px' }}>iPhone: tắt chế độ im lặng để nghe âm thanh</div>
      <div className="item">
        <div className="grow muted">Đoạn mở đầu</div>
        <button className="btn sm" onClick={() => { useUiStore.getState().setIntroOpen(true); onClose(); }}>▶ Xem lại</button>
      </div>
      <div className="item">
        <div className="grow muted">Cốt truyện</div>
        <button className="btn sm" onClick={() => { useUiStore.getState().setStoryOpen(true); onClose(); }}>📖 Xem lại cốt truyện</button>
      </div>
      <div className="item">
        <div className="grow muted">Hướng dẫn</div>
        <button className="btn sm" onClick={() => { onClose(); useUiStore.getState().setTutorialOpen(true); }}>🧭 Xem lại hướng dẫn</button>
      </div>
      <AccountRow />
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <button className="btn grow" onClick={() => { useUiStore.getState().setTab('profile'); onClose(); }}>Trang phục & đổi tên</button>
        <button className="btn primary" style={{ minHeight: 44 }} onClick={onClose}>Đóng</button>
      </div>
    </Modal>
  );
}
