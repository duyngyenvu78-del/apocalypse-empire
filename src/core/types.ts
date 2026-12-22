// Toàn bộ kiểu dữ liệu dùng chung. Không import từ nơi khác để tránh vòng lặp phụ thuộc.

export type ResourceId = 'food' | 'medicine' | 'scrap' | 'wood' | 'cloth' | 'chemical' | 'ammo' | 'fuel' | 'fragEpic' | 'fragLegend' | 'fragMythic';
export type Resources = Record<ResourceId, number>;

export type WeaponType = 'knife' | 'club' | 'sword' | 'gun';
export type WeaponTier = 'basic' | 'intermediate' | 'advanced' | 'rare' | 'mythic';
/** Ô trang bị: cận chiến/tầm xa dùng chung ô vũ khí; vật tiêu hao không mặc được. */
export type GearSlot = 'melee' | 'ranged' | 'helmet' | 'armor' | 'boots' | 'accessory' | 'sidearm' | 'consumable';
export type WearSlot = 'helmet' | 'armor' | 'boots' | 'accessory' | 'sidearm';
export type StructKind = 'fence' | 'house';
/** Việc nâng cấp đang chạy: `upgradeEndTime` là timestamp (ms) hoàn thành, lưu trong save. */
export interface UpgradeJob { to: number; startedAt: number; upgradeEndTime: number }
export type BuildingId = 'storage' | 'housing' | 'armory' | 'kitchen' | 'clinic' | 'watchtower' | 'generator' | 'purifier' | 'greenhouse' | 'radio';

export type LocationId = 'supermarket' | 'store' | 'hospital';
export type CropId = 'potato' | 'corn' | 'tomato' | 'herb';
export type MonsterSpecial = 'swift' | 'armored' | 'regen' | 'toxic';
export type AdPlacement = 'gold' | 'gems' | 'energy' | 'chest' | 'heal' | 'doubleLoot' | 'doubleRest' | 'speedUp' | 'idleDouble' | 'crateDouble' | 'expDouble';
export type MachineKind = 'tower' | 'spikes' | 'flamer' | 'generator';

/* ---------- Định nghĩa tĩnh (data/) ---------- */

export interface ResourceDef {
  id: ResourceId;
  name: string;
  icon: string;
  /** Giá trị cơ bản: bán = value, mua = value × BUY_MULT. */
  value: number;
}

export interface WeaponDef {
  id: string;
  /** Mẫu trang bị (dòng trong bảng GEAR.templates). */
  tpl: string;
  slot: GearSlot;
  /** Dạng hiển thị/đánh của vũ khí (cảnh PoiScene). */
  type: WeaponType;
  tier: WeaponTier;
  name: string;
  icon: string;
  /** Giá cửa hàng (vàng/kim cương) và cấp người chơi tối thiểu để mua. */
  shopGold: number;
  shopGems: number;
  minLevel: number;
  atk: number;
  critRate: number;
  stunRate: number;
  /** Tỉ lệ bỏ qua giáp (0..1). */
  armorPierce: number;
  usesAmmo: boolean;
  /** Tốc độ đánh (vũ khí: >1 có thể đánh liên tiếp). */
  speed: number;
  /** Tầm (vũ khí tầm xa kéo giãn khoảng cách, quái mất lượt). */
  range: number;
  /** Độ bền tối đa (0 = vật tiêu hao). */
  durability: number;
  /** Giảm sát thương nhận vào (0..1), né đòn, hồi máu mỗi lần hạ quái (tỉ lệ máu tối đa). */
  def: number;
  dodge: number;
  regen: number;
  /** Tốc độ di chuyển cộng thêm (0..1, chủ yếu giày). */
  move: number;
  /** Tỉ lệ gây cháy / chảy máu (choáng dùng stunRate). */
  fire: number;
  bleed: number;
  /** Vật tiêu hao: tỉ lệ máu hồi. */
  heal: number;
  set?: string;
  goldPrice: number;
  gemPrice: number;
  sellPrice: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  icon: string;
  minDay: number;
  weight: number;
  hp: number;
  atk: number;
  gold: number;
  special?: MonsterSpecial;
  boss?: boolean;
}

export interface LootEntry {
  resource: ResourceId;
  weight: number;
  min: number;
  max: number;
}

export interface LocationDef {
  id: LocationId;
  name: string;
  icon: string;
  desc: string;
  minDay: number;
  rooms: number;
  /** Hệ số độ nguy hiểm (nhân vào máu/sát thương quái). */
  danger: number;
  /** Hệ số phần thưởng. */
  rewardMult: number;
  weaponDropChance: number;
  loot: LootEntry[];
}

export interface CropDef {
  id: CropId;
  name: string;
  icon: string;
  growDays: number;
  seedCost: number;
  yield: Partial<Resources>;
}

export type RecipeOutput =
  | { kind: 'weapon'; weaponId: string }
  | { kind: 'resource'; resourceId: ResourceId; amount: number };

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  group: 'supply' | 'weapon' | 'fragment';
  cost: Partial<Resources>;
  output: RecipeOutput;
}

/* ---------- Trạng thái game (được lưu) ---------- */

export interface Machine {
  id: string;
  kind: MachineKind;
  /** Chỉ số ô quanh rào. */
  slot: number;
  level: number;
  /** Lượng đạn/nhiên liệu còn trong máy (đơn vị bắn). */
  supply: number;
  /** Đang nâng cấp lên level+1 đến thời điểm `endsAt` (ms). */
  upgrade: { endsAt: number; startedAt: number } | null;
}

export interface Plot {
  cropId: CropId | null;
  /** Không còn dùng để tính độ lớn (giữ cho save cũ). */
  plantedDay: number;
  /** Số giây ban ngày cây đã lớn (chỉ tăng khi đồng hồ game ở ban ngày). */
  grown: number;
}

/** Diễn biến một đêm đang chạy (mô phỏng ở stepClock, không phụ thuộc canvas). */
export interface NightState {
  /** Ngày sinh tồn lúc đêm bắt đầu (để tính độ mạnh quái). */
  day: number;
  total: number;
  spawned: number;
  killed: number;
  /** Theo từng hướng [trên, phải, dưới, trái]. */
  dirTotal: number[];
  dirSpawned: number[];
  dirKilled: number[];
  dirFront: number[];
  /** Máu còn lại của con quái đang bị đánh (dư sát thương cộng dồn). */
  frontHp: number;
  fenceLost: number;
  breached: boolean;
  goldLost: number;
  foodLost: number;
  /** Đang có quái đập rào. */
  attacking: boolean;
}

/** Đồng hồ ngày-đêm của game (giây). Người chơi không điều khiển được. */
export interface CycleState {
  /** Vị trí trong chu kỳ: 0 = bình minh, [0, daySec) sáng, [daySec, daySec+nightSec) đêm. */
  t: number;
  night: NightState | null;
  /** Đã cảnh báo "Đêm đang đến!" trong chu kỳ này. */
  warned: boolean;
  /** Giây tích lũy cho hồi năng lượng. */
  energyAcc: number;
}

export interface Enemy {
  defId: string;
  name: string;
  icon: string;
  hp: number;
  maxHp: number;
  atk: number;
  /** Giảm sát thương nhận vào (0..1). */
  defense: number;
  dodge: number;
  special?: MonsterSpecial;
  elite: boolean;
  boss: boolean;
  goldDrop: number;
  stunned: boolean;
  /** Hiệu ứng thiêu đốt / chảy máu từ trang bị: sát thương mỗi lượt, số lượt còn lại. */
  burn?: { turns: number; dmg: number };
  bleed?: { turns: number; dmg: number };
}

/** Hiệu ứng của lượt gần nhất; `seq` tăng dần để UI chạy lại animation. */
export interface Fx {
  seq: number;
  toEnemy?: number;
  toPlayer?: number;
  crit?: boolean;
  miss?: boolean;
  heal?: number;
}

export interface RunReward {
  gold: number;
  loot: Partial<Resources>;
  weapons: string[];
}

export type RunOutcome = 'retreat' | 'complete' | 'fled' | 'dead';

export interface Run {
  locationId: LocationId;
  room: number;
  totalRooms: number;
  phase: 'combat' | 'room' | 'result';
  enemy: Enemy | null;
  loot: Partial<Resources>;
  gold: number;
  weaponDrops: string[];
  poison: { turns: number; dmg: number };
  kills: number;
  log: string[];
  fx: Fx;
  outcome?: RunOutcome;
  /** Boss cuối công trình (chế độ Tiêu diệt Zombie): giao tranh tự động theo luật lượt. */
  auto?: boolean;
  /** Phần thưởng thực nhận khi kết thúc (rỗng nếu thất bại). */
  reward?: RunReward;
  doubled?: boolean;
}

export interface CampExp {
  id: string; poiId: string; tier: number; crew: number; startedAt: number; endsAt: number;
  /** Thưởng chụp lúc xuất phát (theo trang bị/dân lúc đó). */
  reward: { gold: number; xp: number; res: Partial<Resources> };
}
export interface WorldReport {
  poiName: string;
  icon: string;
  fights: number;
  wins: number;
  hpLost: number;
  gold: number;
  loot: Partial<Resources>;
  weapons: string[];
  /** Điểm đóng góp liên minh nhận được (dọn tổ quái). */
  contrib?: number;
  /** Điểm góp cho các điểm chiến lược gần tổ vừa dọn. */
  strategic?: number;
  zoneName?: string;
}

export interface WorldState {
  /** Chỉ số ô (y*cols+x) đã được khám phá (hết sương mù). */
  explored: number[];
  /** Ô đã thấy tín hiệu (rộng hơn explored): điểm hiện dạng "?". */
  seen: number[];
  /** Cấp Tháp quan sát của căn cứ (0 = chưa xây). */
  tower: number;
  /** Chuyến đi đang diễn ra từ bản đồ. */
  march: { poiId: string; startedAt: number; endsAt: number; /** điểm xuất phát (mặc định = Căn cứ). */ from?: { x: number; y: number }; /** id thành viên liên minh đi cùng (thiếu = solo). */ squad?: string[] } | null;
  report: WorldReport | null;
  /** Tồn kho còn lại + thời điểm hồi của từng điểm (thiếu = đầy). */
  poi: Record<string, { left: number; readyAt: number }>;
  /** Tổng điểm đóng góp liên minh. */
  contrib: number;
  /** Chỉ số các khu đã từng đặt chân tới. */
  zones: number[];
  /** Vị trí hiện tại của đội trên bản đồ (mặc định = Căn cứ). */
  partyPos: { x: number; y: number };
}

/** Đóng góp tuần cho điểm chiến lược. Khóa `contrib`/`supplied` là id điểm. */
export interface TerritoryState {
  /** Số thứ tự tuần đang theo dõi (0 = chưa khởi tạo). */
  weekId: number;
  /** Liên minh hiện tại của người chơi (đồng bộ từ AllianceService). */
  allianceId: string | null;
  allianceName: string;
  contrib: Record<string, number>;
  supplied: Record<string, number>;
  /** Kết quả tuần trước (chủ điểm + thưởng đã nhận). */
  last: { weekId: number; holders: Record<string, { id: string; name: string }>; won: string[]; message: string } | null;
}

export interface Settings {
  quality: 'high' | 'medium' | 'low' | 'auto';
  reduceMotion: boolean;
  leftHand: boolean;
  btnSize: 'sm' | 'md' | 'lg';
  autoAim: boolean;
  fontSize: 'md' | 'lg';
  hints: boolean;
}

export type Gender = 'male' | 'female';

/** Tin nhắn trong lịch sử trò chuyện với một ngôi nhà ('me' = người chơi, 'owner' = chủ nhà). */
export interface HouseMsg { from: 'me' | 'owner'; text: string; at: number }
/** Quan hệ với một ngôi nhà trên bản đồ (khóa = id nhà). */
export interface HouseRel {
  /** Thiện cảm 0–100. */ affinity: number;
  /** Đã được phép vào nhà. */ access: boolean;
  visits: number;
  log: HouseMsg[];
  /** Ngày (dayKey) đã nghỉ ngơi / trao đổi gần nhất; mỗi ngày một lần. */ restDay: string; tradeDay: string;
  /** Ngày + số thiện cảm đã kiếm được bằng trò chuyện trong ngày (giới hạn chống spam). */ gainDay: string; gained: number;
  questDone: boolean; invited: boolean; friend: boolean;
}

export interface GameState {
  version: number;
  /** Ngày thật (giờ địa phương, YYYY-MM-DD) của lần cập nhật "ngày sinh tồn" gần nhất. '' = chưa khởi tạo. */
  dayKey: string;
  /** Thứ Hai (YYYY-MM-DD) của tuần thật hiện tại. */
  weekKey: string;
  profile: {
    playerId: string; name: string; /** Thời điểm (ms) bắt đầu chơi. */ createdAt: number;
    /** Ảnh đại diện (data URL JPEG/SVG). '' = dùng avatar mặc định. */ avatarUrl: string;
    /** Số lần đã đổi tên (lần đầu miễn phí). */ renameCount: number;
    /** Giới tính nhân vật ('male' mặc định cho save cũ) + kiểu tóc (0–4, theo giới tính). */ gender: Gender; hairStyle: number;
  };
  /** Ngày sinh tồn: +1 mỗi ngày thật mới khi mở game. Quái mạnh lên theo số này. */
  day: number;
  bestDay: number;
  energy: number;
  /** Mốc thời gian thật (ms) tính hồi năng lượng tự nhiên; tiến theo bội số regenSec nên hồi cả khi thoát game. */
  energyAt: number;
  /** Lượt mua năng lượng hôm nay (reset khi `date` ≠ dayKey): số lần dùng vàng/kim cương + mốc hồi chiêu của quảng cáo. */
  energyShop: { date: string; gold: number; gems: number; /** Lượt "Hồi đầy máu" bằng kim cương hôm nay (save cũ thiếu = 0). */ heal?: number; adReadyAt: number };
  /** Kinh nghiệm (thưởng từ Treo). */
  xp: number;
  /** Treo: null = không treo. banked = ms đã tích lũy (≤ trần); lastSeen = mốc thật lần cuối cập nhật; eff = hiệu suất chụp theo trang bị. */
  idle: { poiId: string; banked: number; lastSeen: number; eff: number; /** Phần thưởng chờ nhận sau khi vắng mặt (lưu trong save): còn tồn tại = popup "Chào mừng trở lại" còn phải hiện; chỉ xóa khi bấm Nhận. awayMs = thời gian vắng (≤ 12 giờ). */ welcome?: { awayMs: number } } | null;
  /** Trại: hộp tiếp tế (mốc tích lũy, mỗi 2 giờ 1 hộp, tối đa 3) + thám hiểm hẹn giờ (rương nằm lại tới khi nhận) + kim cương thám hiểm đã nhận hôm nay. */
  camp: { crateSince: number; exps: CampExp[]; gemDate: string; gemToday: number };
  /** Mua bằng tiền thật (gói mua một lần). */
  iap: { starter: boolean; /** Gói kim cương đã mua lần đầu (nhận ×2). */ firstBuy?: string[] };
  hp: number;
  gold: number;
  gems: number;
  resources: Resources;
  /** weaponId → số lượng sở hữu. */
  weapons: Record<string, number>;
  equipped: string;
  /** Mũ/áo/giày/phụ kiện đang mặc (id trang bị, '' = trống); cấp nâng & độ bền theo id (thiếu = cấp 0 / bền đầy). */
  gear: { slots: Record<WearSlot, string>; lv: Record<string, number>; dur: Record<string, number> };
  /** Công trình căn cứ: cấp từng loại + hàng đợi xây (1 việc một lúc). */
  buildings: { levels: Partial<Record<BuildingId, number>>; queue: { id: BuildingId; to: number; startedAt: number; upgradeEndTime: number } | null; /** Nâng cấp Tường rào / Nhà ở (timestamp ms; chạy song song với hàng đợi công trình). */ struct: Partial<Record<StructKind, UpgradeJob>> };
  plots: Plot[];
  adsToday: Partial<Record<AdPlacement, number>>;
  /** dayKey của `adsToday`; khác hôm nay = đã hết hạn (coi như 0 lượt). */
  adsDate: string;
  /** Rương sinh tồn miễn phí: theo ngày thực, có thời gian hồi. */
  freeChest: { date: string; count: number; readyAt: number };
  stats: { kills: number; expeditions: number; deaths: number; /** Số lần gieo hạt / xuất phát từ bản đồ / đêm đã sống sót (dùng cho mục tiêu người mới). */ plants: number; trips: number; nights: number; /** Số lần chế tạo. */ crafts: number };
  /** Số lần đã dọn sạch từng công trình ở chế độ Tiêu diệt Zombie. */
  raidClears: Partial<Record<string, number>>;
  /** Trang trí đã mua + đang mặc (thuần thẩm mỹ). */
  /** Vật phẩm Cửa hàng (Xây dựng/Trang trí): đã sở hữu và đang đặt vào căn cứ. */
  shopItems: { owned: string[]; placed: string[] };
  cosmetics: { owned: string[]; equipped: { character: string; base: string; frame: string } };
  /** Nhiệm vụ hằng ngày: `date` là ngày địa phương (YYYY-MM-DD), qua ngày thì làm mới. */
  quests: { date: string; progress: Record<string, number>; claimed: string[]; /** Mốc rương ngày đã nhận (số nhiệm vụ cần xong). */ ms?: number[] };
  /** Nhiệm vụ tuần: `week` = weekKey (thứ Hai) của tuần đang tính. */
  questsWeek: { week: string; progress: Record<string, number>; claimed: string[]; /** Mốc rương tuần đã nhận. */ ms?: number[] };
  /** Thành tựu vĩnh viễn đã nhận thưởng. */
  achv: string[];
  /** Cửa hàng: giới hạn mua theo ngày/một lần, bộ đếm bảo hiểm rương, thẻ tăng tốc Treo (mốc ms), vé càn quét. */
  shop: { date: string; bought: Record<string, number>; once: string[]; pity: Record<string, number>; idleBoostUntil: number; sweep: number; /** Chìa khóa mở Rương Quân Nhu. */ keys: number };
  /** `open`: các ô đã mở (id 0-11, mỗi cạnh 3 ô: trên, phải, dưới, trái); `slots` = số ô đã mở. */
  machines: { slots: number; open: number[]; list: Machine[]; /** Máy đã tháo, chờ gắn lại (giữ nguyên cấp & nhiên liệu). */ stock: Machine[] };
  /** Dân sống sót: `workers` trồng trọt/nhặt đồ, `guards` canh Tháp súng, phần còn lại rảnh. */
  survivors: { count: number; workers: number; guards: number };
  /** Máu từng cạnh rào [trên, phải, dưới, trái]; mỗi cạnh tối đa = fenceMaxOf(day) / 4. */
  fenceSides: number[];
  /** Cấp Tường rào / Nhà ở (1-10) – chỉ số đến từ cấp; skin thuần thẩm mỹ. */
  fenceLv: number;
  houseLv: number;
  ownedSkins: string[];
  equippedFenceSkin: string;
  equippedHouseSkin: string;
  /** Nhân vật đang chọn (mở theo cấp), Bộ đồ Sử thi đang mặc ('' = không) và đã sở hữu (thuần thẩm mỹ). */
  equippedCharacter: string;
  equippedOutfit: string;
  ownedOutfits: string[];
  cycle: CycleState;
  world: WorldState;
  territory: TerritoryState;
  /** Chợ Liên minh: `spent` = điểm đóng góp đã tiêu (cộng dồn); `bought` = lượt mua trong tuần `weekKey` (reset mỗi tuần). */
  allianceShop: { weekKey: string; spent: number; bought: Record<string, number> };
  /** Mục tiêu người mới: `claimed` = số mục tiêu đã nhận thưởng (0-5); `dismissed` = đã ẩn gợi ý sau khi xong. */
  onboarding: { claimed: number; dismissed: boolean };
  /** Đã xem màn cốt truyện mở đầu (save cũ mặc định true). */
  seenPrologue: boolean;
  /** Đã xem/bỏ qua hướng dẫn spotlight (save cũ mặc định true). */
  seenTutorial: boolean;
  /** Đã qua lần hướng dẫn đầu: xem lại (seenTutorial = false) không được nhận vàng thưởng lần nữa. */
  tutorialRewarded: boolean;
  /** Nhật ký sự kiện sinh tồn: đã xem, sự kiện đang chờ và ngày cuối đã kể. */
  storyEvents: { seen: string[]; pending: string; daySeen: number };
  /** Cài đặt đồ họa/điều khiển/giao diện (âm thanh nằm riêng ở audio.ts). */
  settings: Settings;
  /** Quan hệ với các ngôi nhà người sống sót / người chơi khác trên bản đồ (khóa = id nhà). */
  houses: Record<string, HouseRel>;
  /** Chuyến đi đang diễn ra (null khi ở căn cứ). */
  run: Run | null;
}
