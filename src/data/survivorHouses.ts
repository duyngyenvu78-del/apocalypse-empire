import type { Gender, Resources } from '@/core/types';
import { BLOCK, OFFLINE_POIS, TERRAIN, WORLD, idx } from './worldMap';
import type { LeaderboardEntry } from '@/services/remote/types';

/** Tính cách chủ nhà: quyết định giọng điệu phản hồi và ngưỡng thiện cảm để được mở cửa. */
export type Persona = 'guard' | 'gentle' | 'practical' | 'caring' | 'trader' | 'friendly';

export interface HouseDef {
  id: string;
  kind: 'survivor' | 'player';
  name: string;
  owner: string;
  role: string;
  icon: string;
  /** Vị trí trên bản đồ (đã tìm ô trống gần nhất quanh vị trí mong muốn). */
  x: number; y: number;
  charId: string;
  gender: Gender;
  persona: Persona;
  /** Thiện cảm khởi điểm và ngưỡng để chủ nhà mở cửa. */
  startAffinity: number; entryAt: number;
  intro: string;
  /** Cốt truyện ngắn hiện ở tab "Bên trong". */
  lore: string;
  /** Trao đổi vật phẩm hiếm (mỗi ngày một lần) và nhiệm vụ phụ (một lần). */
  trade?: { label: string; give: Partial<Resources>; get: Partial<Resources> };
  quest?: { text: string; need: Partial<Resources>; gold: number; reward?: Partial<Resources>; affinity: number };
  /** Đồ nội thất (emoji) cảnh bên trong nhà. */
  furniture: string[];
}

interface Raw extends Omit<HouseDef, 'x' | 'y'> { dx: number; dy: number }

/** Nhà người sống sót nằm rải rác quanh Căn cứ (offset so với nhà người chơi). */
const SURVIVORS: Raw[] = [
  { id: 'h_minh', kind: 'survivor', name: 'Trạm Gác Của Minh', owner: 'Minh', role: 'Lính gác', icon: '🗼', dx: -7, dy: -6, charId: 'soldier', gender: 'male', persona: 'guard', startAffinity: 5, entryAt: 45,
    intro: 'Một chiến sĩ già dặn đứng trên chòi canh, súng không rời tay.', lore: 'Minh từng là lính biên phòng. Anh canh con đường phía bắc để bọn quái không tràn về khu dân cư.',
    trade: { label: 'Đổi 6 đạn lấy 1 mảnh sử thi', give: { ammo: 6 }, get: { fragEpic: 1 } },
    quest: { text: 'Mang cho Minh 8 đạn để anh tiếp tục canh gác.', need: { ammo: 8 }, gold: 120, affinity: 15 }, furniture: ['🛏️', '🔦', '📻', '🪖'] },
  { id: 'h_lan', kind: 'survivor', name: 'Nhà Kính Bà Lan', owner: 'Bà Lan', role: 'Người trồng rau', icon: '🌿', dx: 8, dy: -5, charId: 'survivor', gender: 'female', persona: 'gentle', startAffinity: 12, entryAt: 25,
    intro: 'Bà cụ hiền hậu tưới những luống rau xanh trong nhà kính vá bằng nilon.', lore: 'Bà Lan giữ lại những hạt giống cuối cùng của cả khu. Bà tin rằng thức ăn là cách tử tế nhất để giữ con người ở lại.',
    trade: { label: 'Đổi 4 thức ăn lấy 1 thuốc', give: { food: 4 }, get: { medicine: 1 } },
    quest: { text: 'Bà cần 5 gỗ để chống lại mái nhà kính đang sập.', need: { wood: 5 }, gold: 90, reward: { food: 6 }, affinity: 15 }, furniture: ['🪴', '🥬', '🍵', '🧺'] },
  { id: 'h_hung', kind: 'survivor', name: 'Xưởng Cơ Khí Hùng', owner: 'Hùng', role: 'Thợ cơ khí', icon: '🔧', dx: -12, dy: -12, charId: 'engineer', gender: 'male', persona: 'practical', startAffinity: 0, entryAt: 35,
    intro: 'Tiếng búa gõ đều đặn vang ra từ xưởng, một người đàn ông lấm lem dầu mỡ ngẩng lên nhìn bạn.', lore: 'Hùng ráp máy phát điện từ xác xe cũ. Anh nói ít, nhưng ai giúp anh một lần thì anh nhớ cả đời.',
    trade: { label: 'Đổi 5 phế liệu lấy 2 nhiên liệu', give: { scrap: 5 }, get: { fuel: 2 } },
    quest: { text: 'Hùng cần 6 phế liệu để sửa máy phát điện.', need: { scrap: 6 }, gold: 150, affinity: 18 }, furniture: ['⚙️', '🔩', '🛠️', '🔋'] },
  { id: 'h_thao', kind: 'survivor', name: 'Trạm Y Tế Bác Sĩ Thảo', owner: 'Bác sĩ Thảo', role: 'Bác sĩ', icon: '⚕️', dx: 13, dy: -11, charId: 'medic', gender: 'female', persona: 'caring', startAffinity: 10, entryAt: 20,
    intro: 'Cô bác sĩ đeo khẩu trang đang băng bó cho một người bị thương, khẽ gật đầu chào bạn.', lore: 'Thảo mở trạm y tế dã chiến trong một chiếc xe cứu thương hỏng. Ai bị thương cô cũng cứu, không hỏi quá khứ.',
    trade: { label: 'Đổi 3 vải lấy 2 thuốc', give: { cloth: 3 }, get: { medicine: 2 } },
    quest: { text: 'Cô cần 3 thuốc để cứu một người bị nhiễm trùng.', need: { medicine: 3 }, gold: 100, reward: { fragEpic: 1 }, affinity: 20 }, furniture: ['🛏️', '💉', '🩺', '🧴'] },
  { id: 'h_tuan', kind: 'survivor', name: 'Kho Lương Của Tuấn', owner: 'Tuấn', role: 'Lái buôn', icon: '📦', dx: 1, dy: -16, charId: 'hunter', gender: 'male', persona: 'trader', startAffinity: 0, entryAt: 30,
    intro: 'Một gã lái buôn tươi cười ngồi trên đống thùng hàng, mắt liếc nhanh qua túi đồ của bạn.', lore: 'Tuấn buôn bán khắp các khu. Hắn không tin ai miễn phí, nhưng một thỏa thuận công bằng thì hắn luôn giữ.',
    trade: { label: 'Đổi 8 thức ăn lấy 1 mảnh sử thi', give: { food: 8 }, get: { fragEpic: 1 } },
    quest: { text: 'Tuấn muốn 10 thức ăn để lấp đầy lô hàng gửi đi khu khác.', need: { food: 10 }, gold: 200, affinity: 15 }, furniture: ['📦', '⚖️', '🧭', '💰'] },
  { id: 'h_vy', kind: 'survivor', name: 'Chòi Săn Của Vy', owner: 'Vy', role: 'Thợ săn', icon: '🏹', dx: -17, dy: -3, charId: 'hunter', gender: 'female', persona: 'friendly', startAffinity: 8, entryAt: 30,
    intro: 'Cô gái trẻ nhảy xuống từ ngọn cây, tay vẫn nắm cây cung đã lên dây.', lore: 'Vy lớn lên trong rừng, hiểu hết tiếng động của bầy quái. Cô kể rằng sắp có một đợt càn lớn từ phía nam.',
    trade: { label: 'Đổi 3 gỗ lấy 1 vải', give: { wood: 3 }, get: { cloth: 1 } },
    quest: { text: 'Vy cần 5 vải để may lại tấm ngụy trang.', need: { cloth: 5 }, gold: 110, affinity: 15 }, furniture: ['🏹', '🦌', '🔥', '🧣'] },
];

/** Nhà của người chơi khác (từ BXH): vị trí xếp theo thứ tự. */
const PLAYER_SLOTS: [number, number][] = [[15, -5], [-4, -10], [-14, -8]];

/** Tìm ô đi được (không nước/chướng ngại/POI) gần nhất quanh (x, y). */
function freeCell(x: number, y: number, taken: { x: number; y: number }[]): { x: number; y: number } {
  const ok = (cx: number, cy: number) => cx >= 1 && cy >= 1 && cx < WORLD.cols - 1 && cy < WORLD.rows - 1
    && TERRAIN[idx(cx, cy)] !== 3 && !BLOCK[idx(cx, cy)] && !OFFLINE_POIS.some((p) => Math.abs(p.x - cx) <= 1 && Math.abs(p.y - cy) <= 1)
    && !taken.some((t) => Math.abs(t.x - cx) + Math.abs(t.y - cy) < 3) && (Math.abs(cx - WORLD.home.x) + Math.abs(cy - WORLD.home.y) >= 4);
  for (let r = 0; r < 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    if (ok(x + dx, y + dy)) return { x: x + dx, y: y + dy };
  }
  return { x: Math.max(1, Math.min(WORLD.cols - 2, x)), y: Math.max(1, Math.min(WORLD.rows - 2, y)) };
}

let cache: HouseDef[] | null = null;
/** Nhà người sống sót (cố định theo bản đồ). */
export function survivorHouses(): HouseDef[] {
  if (cache) return cache;
  const taken: { x: number; y: number }[] = [];
  cache = SURVIVORS.map(({ dx, dy, ...d }) => { const c = freeCell(WORLD.home.x + dx, WORLD.home.y + dy, taken); taken.push(c); return { ...d, ...c }; });
  return cache;
}

const hashOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Nhà của người chơi khác lấy từ BXH (tối đa 3). */
export function playerHouses(entries: readonly LeaderboardEntry[], selfId: string): HouseDef[] {
  const taken = survivorHouses().map((h) => ({ x: h.x, y: h.y }));
  return entries.filter((e) => e.playerId !== selfId).slice(0, PLAYER_SLOTS.length).map((e, i): HouseDef => {
    const [dx, dy] = PLAYER_SLOTS[i]!, c = freeCell(WORLD.home.x + dx, WORLD.home.y + dy, taken);
    taken.push(c);
    const h = hashOf(e.playerId);
    return {
      id: `ph_${e.playerId}`, kind: 'player', name: `Nhà của ${e.name}`, owner: e.name, role: `Người chơi · Ngày ${e.bestDay}`, icon: '🏡', ...c,
      charId: e.characterId?.replace(/^char_/, '') || 'survivor', gender: h % 2 ? 'female' : 'male', persona: 'friendly', startAffinity: 10, entryAt: 30,
      intro: `Căn cứ của ${e.name}, sống sót tới ngày ${e.bestDay}. Chủ nhà có thể không có mặt — bạn có thể để lại lời nhắn.`,
      lore: `${e.name} đã tiêu diệt ${e.kills} con quái. Căn nhà này là minh chứng cho sự bền bỉ của họ.`,
      furniture: ['🛏️', '📻', '🔥', '🗺️'],
    };
  });
}

export const HOUSE_RADIUS = 2.2;

/* ------------------------------ Lời thoại theo tính cách ------------------------------ */
export type Intent = 'greet' | 'enter' | 'trade' | 'gift_food' | 'gift_med' | 'help' | 'coop' | 'thanks' | 'rude' | 'threat' | 'other';

export const VOICE: Record<Persona, Record<Exclude<Intent, 'enter'> | 'open' | 'deny' | 'repeat' | 'nogift', string[]>> = {
  guard: {
    greet: ['Đứng lại đó. ... Được rồi, trông anh không giống quái. Chào.'], thanks: ['Ghi nhận. Đừng làm chuyện thừa.'],
    open: ['Vào đi. Nhưng nhớ: ở đây phải có kỷ luật.'], deny: ['Chưa được. Tôi chưa đủ tin anh. Cho tôi thấy một chút thành ý đã.'],
    trade: ['Trao đổi? Được, nhưng nhanh gọn. Đạn thì tôi luôn cần.'], gift_food: ['...Cảm ơn. Lính canh cũng biết đói.'], gift_med: ['Thuốc? Anh làm tôi nợ ân huệ rồi đấy.'],
    help: ['Giúp thì tốt, nhưng đừng cản đường khi tôi bắn.'], coop: ['Hợp tác phòng thủ à? Nghe hợp lý. Tôi thích người biết nghĩ cho chiến tuyến.'],
    rude: ['Nói thêm câu nữa là tôi nâng súng đấy.'], threat: ['Cút! Tôi đã cảnh cáo rồi!'], other: ['Tôi đang nghe. Nói rõ ràng hơn.'], repeat: ['Anh vừa nói rồi. Đừng lặp lại.'], nogift: ['Anh có gì đâu mà tặng. Đừng nói suông.'],
  },
  gentle: {
    greet: ['Ôi chào con, lại đây ngồi chơi, trời lạnh lắm.'], thanks: ['Con ngoan quá, bà vui lắm.'],
    open: ['Vào đi con, bà pha trà nóng. Cửa lúc nào cũng mở cho người tử tế.'], deny: ['Để bà làm quen con thêm chút nữa nhé. Thời buổi này bà phải cẩn thận.'],
    trade: ['Con muốn đổi gì thì cứ nói, bà không khắt khe đâu.'], gift_food: ['Trời, con tặng bà thật sao? Cảm ơn con, bà nhớ mãi.'], gift_med: ['Thuốc quý lắm đấy con. Bà cảm ơn nhiều.'],
    help: ['Con thật có lòng. Nhà kính của bà lúc nào cũng cần thêm đôi tay.'], coop: ['Cùng nhau thì ấm áp hơn. Bà ủng hộ con.'],
    rude: ['Sao con lại nói vậy... bà buồn lắm.'], threat: ['Đừng làm bà sợ... làm ơn đi đi!'], other: ['Ừ, bà nghe đây con.'], repeat: ['Con nói rồi mà, bà nhớ rồi.'], nogift: ['Con không cần cố tặng gì đâu, bà biết con còn thiếu.'],
  },
  practical: {
    greet: ['Ừ. Có việc gì cứ nói thẳng.'], thanks: ['Không có gì. Làm xong việc là được.'],
    open: ['Vào. Đừng đụng vào đồ trên bàn là được.'], deny: ['Chưa. Tôi không cho người lạ vào xưởng. Giúp tôi một việc đã.'],
    trade: ['Đúng thứ tôi muốn nghe. Phế liệu và nhiên liệu — tôi luôn nhận.'], gift_food: ['Hơi bất ngờ, nhưng cảm ơn. Cái bụng tôi cũng biết điều.'], gift_med: ['Có ích đấy. Tôi ghi nợ.'],
    help: ['Có việc đây — nhưng chỉ làm nếu tay nghề ổn.'], coop: ['Hợp tác thì được, chia công bằng. Tôi ghét kẻ ăn không.'],
    rude: ['Nói tử tế hoặc ra khỏi cổng.'], threat: ['Tôi có cờ lê và không ngại dùng nó.'], other: ['Tôi nghe. Nói ngắn thôi.'], repeat: ['Nói rồi. Đừng lặp.'], nogift: ['Đồ đâu? Tay không thì đừng hứa.'],
  },
  caring: {
    greet: ['Chào bạn! Bạn có bị thương không? Để tôi xem nào.'], thanks: ['Đừng khách sáo. Giúp được ai là tôi vui.'],
    open: ['Vào đi, trạm lúc nào cũng có chỗ cho người cần nghỉ. Cẩn thận bậc cửa nhé.'], deny: ['Tôi muốn hiểu bạn thêm chút. Nhưng nếu bạn bị thương nặng thì cứ nói ngay.'],
    trade: ['Tôi chỉ trao đổi những thứ cứu được người. Bạn cần gì?'], gift_food: ['Ôi, cảm ơn bạn. Bệnh nhân của tôi sẽ có bữa tối nay.'], gift_med: ['Thuốc ư? Bạn làm tôi xúc động thật sự. Cảm ơn!'],
    help: ['Thật tốt khi có người sẵn lòng. Chúng tôi luôn thiếu tay.'], coop: ['Ước gì ai cũng nghĩ như bạn. Tôi rất muốn hợp tác.'],
    rude: ['Nếu căng thẳng thì hít thở sâu đi. Nhưng đừng nói thế.'], threat: ['Dừng lại! Ở đây toàn người bệnh!'], other: ['Tôi nghe đây, bạn cứ nói.'], repeat: ['Tôi nghe rõ rồi, bạn nhắc lại làm gì?'], nogift: ['Bạn không có đủ mà. Đừng tự làm khó mình.'],
  },
  trader: {
    greet: ['Khách quý! Ghé xem hàng đi, hôm nay giá mềm.'], thanks: ['Biết điều thì làm ăn lâu dài!'],
    open: ['Vào đi, vào đi! Với khách như bạn, cửa kho luôn mở.'], deny: ['Mới gặp mà đòi vào kho? Làm ăn có qua có lại — tặng chút quà đã.'],
    trade: ['Ha! Đây mới là chuyện tôi thích nghe. Nói giá đi.'], gift_food: ['Quà biếu à? Bạn khôn đấy, tôi thích người khôn.'], gift_med: ['Thuốc! Hàng hiếm, giá cao. Tôi nợ bạn một lần.'],
    help: ['Giúp thì có công, có công thì có thưởng. Hợp lý.'], coop: ['Hợp tác? Chia lợi nhuận thế nào?'],
    rude: ['Nói vậy là mất khách đấy.'], threat: ['Bảo vệ đâu! Có kẻ định cướp!'], other: ['Ừ, tiếp đi. Thời gian là tiền bạc.'], repeat: ['Nói rồi mà. Đừng lãng phí thời gian của tôi.'], nogift: ['Trên miệng thì ai chả tặng. Đưa hàng ra xem!'],
  },
  friendly: {
    greet: ['Chào bạn! Lâu lắm mới có người ghé qua.'], thanks: ['Có gì đâu, bạn bè giúp nhau mà.'],
    open: ['Vào nhà đi, cứ tự nhiên như ở nhà nhé!'], deny: ['Chờ chút, mình chưa quen bạn lắm. Nói chuyện thêm đã nhé.'],
    trade: ['Trao đổi à? Được thôi, cái gì hợp lý mình đều đồng ý.'], gift_food: ['Wow, cảm ơn nhiều! Bạn thật tốt bụng.'], gift_med: ['Thuốc luôn! Cảm ơn bạn rất nhiều!'],
    help: ['Có bạn giúp thì tuyệt quá!'], coop: ['Hợp tác nghe hay đấy, mình tham gia.'],
    rude: ['Ơ kìa, sao lại nói vậy?'], threat: ['Này! Mình gọi cả khu đấy!'], other: ['Ừ ừ, mình đang nghe nè.'], repeat: ['Bạn vừa nói rồi mà 😅'], nogift: ['Không cần tặng đâu, mình biết bạn có ý là được.'],
  },
};

/** Câu trả lời gợi ý (nút chọn nhanh trong khung hội thoại). */
export const QUICK_REPLIES: { text: string; icon: string }[] = [
  { text: 'Xin chào, tôi chỉ đi ngang qua.', icon: '👋' },
  { text: 'Cho tôi xin vào nhà được không?', icon: '🚪' },
  { text: 'Tôi muốn trao đổi vật phẩm.', icon: '🔄' },
  { text: 'Tặng bạn ít thức ăn.', icon: '🍖' },
  { text: 'Tặng bạn một ít thuốc.', icon: '💊' },
  { text: 'Tôi muốn hợp tác bảo vệ khu này.', icon: '🤝' },
  { text: 'Bạn có cần giúp gì không?', icon: '🛠️' },
];
