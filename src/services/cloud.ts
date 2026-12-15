/**
 * Supabase Auth + đồng bộ save lên bảng `saves`. localStorage vẫn là bản chính khi offline:
 * mỗi lần đăng nhập lấy bản MỚI HƠN giữa local và cloud; khi online đẩy lên định kỳ.
 * Chỉ dùng anon key (đọc từ biến môi trường) – tuyệt đối không dùng service_role ở client.
 */
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { useGameStore } from '@/store/gameStore';
import { createInitialState } from '@/core/stateUtils';
import { flushSave, getSaveTs, saveKeyOf, setActiveSaveId, setSaveTs } from './storage/localStorageAdapter';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null;
export const cloudEnabled = supabase !== null;
const sb = (): SupabaseClient => {
  if (!supabase) throw new Error('Chưa cấu hình Supabase (thiếu VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
  return supabase;
};
const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export const isGuest = (u: User | null | undefined): boolean => !!u?.is_anonymous;

export async function currentUser(): Promise<User | null> {
  if (!supabase) return null;
  return (await supabase.auth.getSession()).data.session?.user ?? null;
}
/** Trả về true nếu đã có phiên ngay (false = cần xác nhận email). */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await sb().auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
  fail(error);
  return !!data.session;
}
export async function signIn(email: string, password: string): Promise<void> {
  fail((await sb().auth.signInWithPassword({ email, password })).error);
}
export async function resetPassword(email: string): Promise<void> {
  fail((await sb().auth.resetPasswordForEmail(email, { redirectTo: location.origin })).error);
}
export async function setNewPassword(password: string): Promise<void> {
  fail((await sb().auth.updateUser({ password })).error);
}
export async function signInGoogle(): Promise<void> {
  fail((await sb().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })).error);
}
export async function signInGuest(): Promise<void> {
  fail((await sb().auth.signInAnonymously()).error);
}
/** Khách → tài khoản thật (giữ nguyên user_id nên không mất save). */
export async function linkEmail(email: string, password: string): Promise<void> {
  fail((await sb().auth.updateUser({ email, password })).error);
}
export async function linkGoogle(): Promise<void> {
  fail((await sb().auth.linkIdentity({ provider: 'google', options: { redirectTo: location.origin } })).error);
}
/** Chuyển sang save của tài khoản `id` ("guest" khi chưa đăng nhập). Chưa có save thì bắt đầu mới — không bao giờ dùng lẫn save tài khoản khác. */
export async function switchAccount(id: string): Promise<void> {
  setActiveSaveId(id);
  if (localStorage.getItem(saveKeyOf()) !== null) await useGameStore.persist.rehydrate();
  else useGameStore.setState({ game: createInitialState() });
}

/** Lưu lần cuối + đồng bộ cloud rồi đăng xuất. KHÔNG xóa save cục bộ. */
export async function signOutKeepSave(): Promise<void> {
  useGameStore.getState().actions.syncTime();
  await push().catch(() => {});
  await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
}

async function push(): Promise<void> {
  flushSave();
  const raw = localStorage.getItem(saveKeyOf());
  const user = await currentUser();
  if (!raw || !user) return;
  const { error } = await sb().from('saves').upsert({
    user_id: user.id,
    data: JSON.parse(raw),
    updated_at: new Date(getSaveTs() || Date.now()).toISOString(),
  });
  fail(error);
}

/** Lấy bản mới hơn giữa local và cloud. Lỗi mạng → giữ local. */
export async function pullMerge(): Promise<void> {
  flushSave();
  const user = await currentUser();
  if (!supabase || !user) return;
  const { data, error } = await supabase.from('saves').select('data, updated_at').eq('user_id', user.id).maybeSingle();
  if (error) return;
  const hasLocal = localStorage.getItem(saveKeyOf()) !== null;
  const cloudTs = data ? Date.parse(data.updated_at) : 0;
  if (data && cloudTs > (hasLocal ? getSaveTs() : 0)) {
    localStorage.setItem(saveKeyOf(), JSON.stringify(data.data));
    await useGameStore.persist.rehydrate();
    setSaveTs(cloudTs);
  } else if (hasLocal) {
    await push().catch(() => {});
  }
}

/** Đẩy save lên cloud tối đa 15s/lần khi có thay đổi, và khi ẩn tab. Trả về hàm dừng. */
export function startAutosync(): () => void {
  let dirty = false;
  const unsub = useGameStore.subscribe(() => { dirty = true; });
  const flush = () => {
    if (!dirty) return;
    dirty = false;
    push().catch(() => { dirty = true; });
  };
  const id = setInterval(flush, 15000);
  const onHide = () => { if (document.hidden) flush(); };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', flush);
  return () => { unsub(); clearInterval(id); document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', flush); };
}
