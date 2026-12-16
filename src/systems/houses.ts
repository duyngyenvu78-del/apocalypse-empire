import { ENERGY_SHOP, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, emptyHouse, hasResources } from '@/core/stateUtils';
import type { GameState, HouseRel } from '@/core/types';
import { VOICE, type HouseDef, type Intent } from '@/data/survivorHouses';
import { dayKeyOf } from './clock';
import { survivorCap } from './survivors';

/** Trạng thái quan hệ hiện trên bản đồ. */
export type Relation = 'stranger' | 'friendly' | 'welcome';
export const RELATION_LABEL: Record<Relation, string> = { stranger: 'Chưa quen', friendly: 'Thân thiện', welcome: 'Được phép vào nhà' };
export const FRIENDLY_AT = 30;
export const GIFT = { food: { cost: 5, gain: 8 }, medicine: { cost: 2, gain: 12 } } as const;
/** Thiện cảm tối đa kiếm được bằng trò chuyện mỗi ngày (quà tặng không tính). */
export const TALK_CAP = 25;
export const INVITE_AT = 80;

export const relOf = (g: GameState, h: HouseDef): HouseRel => g.houses[h.id] ?? { ...emptyHouse(), affinity: h.startAffinity };
export const relationOf = (g: GameState, h: HouseDef): Relation => { const r = relOf(g, h); return r.access ? 'welcome' : r.affinity >= FRIENDLY_AT ? 'friendly' : 'stranger'; };

/** Bỏ dấu + chữ thường để dò từ khóa tiếng Việt. */
export const fold = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const has = (t: string, ...ws: string[]) => ws.some((w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(t));

/** Phân tích ý định tin nhắn theo từ khóa ngữ cảnh. Thứ tự: nguy hiểm > xin vào > quà > trao đổi > hợp tác > giúp > cảm ơn > chào. */
export function intentOf(text: string): Intent {
  const t = fold(text);
  if (has(t, 'cuop', 'giet', 'tan cong', 'dot nha', 'bat coc')) return 'threat';
  if (has(t, 'ngu', 'cut', 'chet di', 'im di', 'khon nan', 'do rac')) return 'rude';
  if (has(t, 'xin vao', 'vao nha', 'cho vao', 'mo cua', 'vao trong', 'tru nho', 'tro nho', 'ghe nha', 'duoc vao', 'vao duoc')) return 'enter';
  if (has(t, 'tang', 'bieu', 'cho ban', 'cho ba')) return has(t, 'thuoc', 'bang gac', 'y te') ? 'gift_med' : 'gift_food';
  if (has(t, 'thuc an', 'do an', 'luong thuc', 'gao') && has(t, 'tang', 'bieu', 'mang')) return 'gift_food';
  if (has(t, 'trao doi', 'doi do', 'doi vat pham', 'giao dich', 'mua ban', 'buon ban')) return 'trade';
  if (has(t, 'hop tac', 'ket hop', 'lien minh', 'cung nhau', 'ket ban', 'bao ve')) return 'coop';
  if (has(t, 'giup', 'ho tro', 'can giup', 'cuu')) return 'help';
  if (has(t, 'cam on', 'xin loi', 'nho ban')) return 'thanks';
  if (has(t, 'chao', 'hello', 'hi', 'xin chao', 'co ai')) return 'greet';
  return 'other';
}

const BASE_DELTA: Record<Intent, number> = { greet: 2, enter: 0, trade: 1, gift_food: 0, gift_med: 0, help: 4, coop: 4, thanks: 2, rude: -10, threat: -15, other: 1 };

const pick = <T,>(a: T[], seed: number): T => a[Math.abs(seed) % a.length]!;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const push = (log: HouseRel['log'], from: 'me' | 'owner', text: string, at: number) => [...log, { from, text, at }].slice(-60);

/**
 * Người chơi nói với chủ nhà: phân tích ý định, đổi thiện cảm, quyết định mở cửa. Tin nhắn + phản hồi lưu vào lịch sử.
 * Quà tặng trừ tài nguyên thật; trò chuyện thường kiếm tối đa TALK_CAP thiện cảm/ngày để không bị spam.
 */
export function talk(g: GameState, h: HouseDef, text: string, now = Date.now()): Result {
  const msg = text.trim().slice(0, 200);
  if (!msg) return fail('Hãy nhập tin nhắn.');
  const rel = relOf(g, h), V = VOICE[h.persona], day = dayKeyOf(now), it = intentOf(msg), seed = msg.length + rel.log.length;
  const last = [...rel.log].reverse().find((m) => m.from === 'me');
  const repeated = !!last && fold(last.text) === fold(msg) && now - last.at < 60_000;
  let res = g.resources, delta = BASE_DELTA[it], reply = '', access = rel.access;
  const gainedToday = rel.gainDay === day ? rel.gained : 0;
  let spentTalk = 0;
  if (repeated) { delta = 0; reply = pick(V.repeat, seed); }
  else if (it === 'gift_food' || it === 'gift_med') {
    const k = it === 'gift_food' ? 'food' : 'medicine';
    if (!hasResources(res, { [k]: GIFT[k].cost })) { delta = 0; reply = pick(V.nogift, seed); }
    else { res = addResources(res, { [k]: GIFT[k].cost }, -1); delta = GIFT[k].gain; reply = pick(V[it], seed); }
  } else if (it === 'enter') {
    if (access) reply = 'Bạn đã được phép vào rồi mà. Cứ tự nhiên.';
    else if (rel.affinity >= h.entryAt) { access = true; delta = 3; reply = pick(V.open, seed); }
    else reply = `${pick(V.deny, seed)} (Cần thiện cảm ${h.entryAt}+, hiện ${rel.affinity}.)`;
  } else {
    reply = pick(V[it], seed);
    if (delta > 0) { const room = Math.max(0, TALK_CAP - gainedToday); spentTalk = Math.min(delta, room); delta = spentTalk; if (room <= 0) reply += ' (Hôm nay hai bên đã trò chuyện khá nhiều rồi.)'; }
  }
  if (it === 'enter' && access && !rel.access) spentTalk = 0;
  const affinity = clamp(rel.affinity + delta);
  // Mất thiện cảm quá nhiều: chủ nhà thu hồi quyền vào nhà.
  if (access && affinity < Math.min(h.entryAt, FRIENDLY_AT) - 15) { access = false; reply += ' Từ nay đừng bước vào nhà tôi nữa.'; }
  const next: HouseRel = { ...rel, affinity, access, gainDay: day, gained: gainedToday + spentTalk, log: push(push(rel.log, 'me', msg, now), 'owner', reply, now + 1) };
  return ok({ ...g, resources: res, houses: { ...g.houses, [h.id]: next } });
}

/** Ghé thăm: tăng số lần ghé; lần đầu chủ nhà chào theo tính cách. */
export function visit(g: GameState, h: HouseDef, now = Date.now()): Result {
  const rel = relOf(g, h);
  const log = rel.visits === 0 && rel.log.length === 0 ? push(rel.log, 'owner', h.intro, now) : rel.log;
  return ok({ ...g, houses: { ...g.houses, [h.id]: { ...rel, visits: rel.visits + 1, log } } });
}

const needAccess = (g: GameState, h: HouseDef): string | null => (relOf(g, h).access ? null : 'Chủ nhà chưa cho bạn vào.');

/** Nghỉ ngơi miễn phí: hồi đầy máu + 1 năng lượng; mỗi nhà một lần mỗi ngày. */
export function rest(g: GameState, h: HouseDef, now = Date.now()): Result {
  const e = needAccess(g, h); if (e) return fail(e);
  const rel = relOf(g, h), day = dayKeyOf(now);
  if (rel.restDay === day) return fail('Hôm nay bạn đã nghỉ ở đây rồi.');
  const energy = Math.min(Math.max(ENERGY_SHOP.cap, g.energy), g.energy + 1);
  const log = push(rel.log, 'owner', h.kind === 'player' ? 'Cứ nằm nghỉ thoải mái nhé.' : 'Nằm nghỉ chút đi, tôi canh cho.', now);
  return ok({ ...g, hp: maxHpOf(g.day), energy, houses: { ...g.houses, [h.id]: { ...rel, restDay: day, log } } }, '😴 Nghỉ ngơi: hồi đầy máu, +1 ⚡');
}

/** Trao đổi vật phẩm hiếm (mỗi ngày một lần mỗi nhà). */
export function trade(g: GameState, h: HouseDef, now = Date.now()): Result {
  const e = needAccess(g, h); if (e) return fail(e);
  if (!h.trade) return fail('Chủ nhà không có gì để trao đổi.');
  const rel = relOf(g, h), day = dayKeyOf(now);
  if (rel.tradeDay === day) return fail('Hôm nay đã trao đổi với nhà này rồi.');
  if (!hasResources(g.resources, h.trade.give)) return fail('Bạn chưa đủ vật phẩm để trao đổi.');
  const res = addResources(addResources(g.resources, h.trade.give, -1), h.trade.get);
  return ok({ ...g, resources: res, houses: { ...g.houses, [h.id]: { ...rel, tradeDay: day, affinity: clamp(rel.affinity + 3) } } }, '🔄 Trao đổi thành công.');
}

/** Nhiệm vụ phụ: giao vật phẩm một lần, nhận vàng + thiện cảm. */
export function doQuest(g: GameState, h: HouseDef, now = Date.now()): Result {
  const e = needAccess(g, h); if (e) return fail(e);
  const q = h.quest, rel = relOf(g, h);
  if (!q) return fail('Nhà này chưa có nhiệm vụ.');
  if (rel.questDone) return fail('Bạn đã hoàn thành nhiệm vụ này.');
  if (!hasResources(g.resources, q.need)) return fail('Bạn chưa mang đủ vật phẩm.');
  const res = addResources(addResources(g.resources, q.need, -1), q.reward ?? {});
  return ok({ ...g, gold: g.gold + q.gold, resources: res, houses: { ...g.houses, [h.id]: { ...rel, questDone: true, affinity: clamp(rel.affinity + q.affinity), log: push(rel.log, 'owner', 'Cảm ơn bạn rất nhiều. Tôi sẽ không quên chuyện này.', now) } } }, `✅ Hoàn thành nhiệm vụ: +${q.gold}🪙`);
}

/** Mời người sống sót về hỗ trợ căn cứ (cần thiện cảm cao + còn chỗ ở). */
export function invite(g: GameState, h: HouseDef, now = Date.now()): Result {
  const e = needAccess(g, h); if (e) return fail(e);
  const rel = relOf(g, h);
  if (h.kind !== 'survivor') return fail('Chỉ có thể mời người sống sót.');
  if (rel.invited) return fail('Người này đã về căn cứ của bạn rồi.');
  if (rel.affinity < INVITE_AT) return fail(`Cần thiện cảm ${INVITE_AT}+ để mời về căn cứ.`);
  if (g.survivors.count >= survivorCap(g)) return fail('Căn cứ hết chỗ ở. Hãy nâng cấp Nhà ở hoặc mở thêm ô.');
  return ok({ ...g, survivors: { ...g.survivors, count: g.survivors.count + 1 }, houses: { ...g.houses, [h.id]: { ...rel, invited: true, log: push(rel.log, 'owner', 'Được, tôi sẽ thu dọn đồ và về căn cứ của bạn.', now) } } }, `🧍 ${h.owner} đã về căn cứ của bạn!`);
}

/** Nhà người chơi khác: gửi lời mời kết bạn (bot chấp nhận khi đủ thiện cảm). */
export function friendRequest(g: GameState, h: HouseDef, now = Date.now()): Result {
  if (h.kind !== 'player') return fail('Chỉ gửi lời mời cho người chơi khác.');
  const rel = relOf(g, h);
  if (rel.friend) return fail('Hai bạn đã là bạn bè.');
  const okay = rel.affinity >= 20;
  const log = push(push(rel.log, 'me', '🤝 Lời mời kết bạn', now), 'owner', okay ? 'Mình đồng ý kết bạn! Cứ ghé chơi nhé.' : 'Mình chưa quen bạn lắm, trò chuyện thêm đã nhé.', now + 1);
  return ok({ ...g, houses: { ...g.houses, [h.id]: { ...rel, friend: okay, affinity: clamp(rel.affinity + (okay ? 5 : 0)), log } } }, okay ? '🤝 Đã kết bạn.' : 'Chưa được chấp nhận.');
}

