import type { GameState } from './types';

/** Mọi hệ thống logic trả về Result thay vì ném lỗi, để UI hiển thị toast dễ dàng. */
export type Result = { ok: true; state: GameState; message?: string } | { ok: false; error: string };

export const ok = (state: GameState, message?: string): Result => ({ ok: true, state, message });
export const fail = (error: string): Result => ({ ok: false, error });
