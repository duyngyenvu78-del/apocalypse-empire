import { fail, ok, type Result } from '@/core/result';
import type { GameState } from '@/core/types';
import { COSMETIC_PRICE, NAME_RULES, RENAME_GEM_COST } from '@/core/balance';
import { getCosmetic, priceOf } from '@/data/cosmetics';

export function buyCosmetic(s: GameState, id: string): Result {
  const c = getCosmetic(id);
  if (!c) return fail('Vật phẩm không tồn tại.');
  if (s.cosmetics.owned.includes(id)) return fail('Bạn đã sở hữu rồi.');
  if (!(id in COSMETIC_PRICE)) return fail('Vật phẩm này chỉ nhận được từ sự kiện, không bán.');
  const price = priceOf(id);
  if (s.gems < price) return fail('Không đủ Kim cương.');
  return ok({ ...s, gems: s.gems - price, cosmetics: { ...s.cosmetics, owned: [...s.cosmetics.owned, id] } }, `Đã mua ${c.name}`);
}

export function equipCosmetic(s: GameState, id: string): Result {
  const c = getCosmetic(id);
  if (!c) return fail('Vật phẩm không tồn tại.');
  if (!s.cosmetics.owned.includes(id)) return fail('Bạn chưa sở hữu vật phẩm này.');
  return ok({ ...s, cosmetics: { ...s.cosmetics, equipped: { ...s.cosmetics.equipped, [c.kind]: id } } }, `Đã mặc ${c.name}`);
}

/** Chuẩn hóa tên: NFC, gộp khoảng trắng thừa, cắt hai đầu. */
export const normalizeName = (raw: string): string => raw.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Bỏ dấu tiếng Việt, về chữ thường để so khớp từ cấm/tên giả mạo. */
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

/** Trả về lỗi (tiếng Việt) nếu tên không hợp lệ, null nếu hợp lệ. Nhận tên đã chuẩn hóa. */
export function validateName(name: string): string | null {
  const len = [...name].length;
  if (len < NAME_RULES.min || len > NAME_RULES.max) return `Tên phải dài ${NAME_RULES.min}–${NAME_RULES.max} ký tự.`;
  if (!/^[\p{Script=Latin}0-9_ ]+$/u.test(name) || !/[\p{Script=Latin}0-9]/u.test(name)) return 'Tên chỉ gồm chữ, số, khoảng trắng và gạch dưới.';
  const f = fold(name);
  const compact = f.replace(/[^a-z0-9]/g, '');
  const tokens = f.split(/[ _]+/).filter(Boolean);
  if (NAME_RULES.reserved.some((r) => compact === r || tokens.includes(r))) return 'Tên này bị bảo lưu, hãy chọn tên khác.';
  if (NAME_RULES.banned.some((w) => compact.includes(w))) return 'Tên chứa từ không phù hợp.';
  return null;
}

/** Đổi tên: hợp lệ + đủ kim cương thì trừ phí, đổi tên và tăng renameCount trong cùng một lần cập nhật. */
export function renameProfile(s: GameState, raw: string): Result {
  const name = normalizeName(raw);
  const err = validateName(name);
  if (err) return fail(err);
  if (name === s.profile.name) return fail('Tên mới trùng tên hiện tại.');
  const cost = s.profile.renameCount >= 1 ? RENAME_GEM_COST : 0;
  if (s.gems < cost) return fail(`Không đủ Kim cương (cần ${cost} 💎).`);
  return ok({ ...s, gems: s.gems - cost, profile: { ...s.profile, name, renameCount: s.profile.renameCount + 1 } }, cost ? `Đã đổi tên (-${cost} 💎)` : 'Đã đổi tên miễn phí');
}
