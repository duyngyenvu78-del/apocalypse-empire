/**
 * Bot mô phỏng một người chơi "trung bình" để kiểm tra nhịp kinh tế & độ khó.
 * Chạy: npm run sim [số_lần] — in ngày đạt được các mốc vũ khí và ngày tử vong.
 */
import { createInitialState } from '../src/core/stateUtils';
import { seededRng } from '../src/core/rng';
import type { GameState, LocationId, ResourceId } from '../src/core/types';
import { attack, closeRun, flee, proceed, retreat, startExpedition, useMedicine } from '../src/systems/expedition';
import { useMedicineAtBase } from '../src/systems/survival';
import { CYCLE_SEC, checkDailyReset, stepClock } from '../src/systems/clock';
import { plant, harvest, plotStatus } from '../src/systems/farming';
import { sellResource, equip, buyOffer } from '../src/systems/economy';
import { GOLD_OFFERS } from '../src/data/shop';
import { WEAPONS } from '../src/data/weapons';
import { maxHpOf } from '../src/core/balance';

const runs = Number(process.argv[2] ?? 20);
const MAX_DAYS = 80;
let simNow = Date.UTC(2030, 0, 1, 12);

function must(r: ReturnType<typeof attack>, s: GameState): GameState { return r.ok ? r.state : s; }
const power = (id: string) => { const w = WEAPONS.find((x) => x.id === id)!; return w.atk * (1 + w.critRate * 0.75) * (w.usesAmmo ? 1 : 1); };

function playDay(s: GameState, rng: () => number): GameState {
  // farm
  s.plots.forEach((p, i) => { if (plotStatus(p).status === 'ready') s = must(harvest(s, i), s); });
  s.plots.forEach((p, i) => { if (!p.cropId && s.gold > 60) s = must(plant(s, i, 'potato'), s); });
  // mua vũ khí tốt nhất có thể (ưu tiên mạnh nhất mua được, giữ lại 40 vàng)
  const canAmmo = s.resources.ammo >= 8 || s.gold >= 400;
  const affordable = GOLD_OFFERS.filter((o) => o.reward.kind === 'weapon' && o.price <= s.gold - 40)
    .map((o) => (o.reward as { weaponId: string }).weaponId).filter((id) => (canAmmo || !id.startsWith('gun')) && power(id) > power(s.equipped));
  if (affordable.length) { const best = affordable.sort((a, b) => power(b) - power(a))[0]; s = must(buyOffer(s, GOLD_OFFERS.find((o) => o.id === `buy_${best}`)!), s); s = must(equip(s, best), s); }
  // mua đạn nếu dùng súng
  if (s.equipped.startsWith('gun') && s.resources.ammo < 15 && s.gold > 100) s = must(buyOffer(s, GOLD_OFFERS.find((o) => o.id === 'buy_ammo_10')!), s);
  // chọn vũ khí tốt nhất đang có (súng chỉ tính khi còn đủ đạn)
  const usable = Object.keys(s.weapons).filter((id) => !id.startsWith('gun') || s.resources.ammo >= 8);
  const bestOwned = usable.sort((a, b) => power(b) - power(a))[0];
  if (bestOwned && bestOwned !== s.equipped) s = must(equip(s, bestOwned), s);
  // đi 3 chuyến
  while (s.energy > 0 && s.hp > 0) {
    // hồi máu ở căn cứ trước khi đi; quá yếu thì nghỉ qua đêm
    while (s.hp < maxHpOf(s.day) * 0.6 && s.resources.medicine > 0) s = must(useMedicineAtBase(s), s);
    if (s.hp < maxHpOf(s.day) * 0.5) break;
    const loc: LocationId = s.day >= 3 && rng() < 0.3 ? 'hospital' : rng() < 0.5 ? 'supermarket' : 'store';
    const st = startExpedition(s, loc, rng);
    if (!st.ok) break;
    s = st.state;
    let guard = 0;
    while (s.run && s.run.phase !== 'result' && guard++ < 400) {
      const max = maxHpOf(s.day);
      if (s.run.phase === 'combat') {
        if (s.hp < max * 0.4) {
          if (s.resources.medicine > 0) s = must(useMedicine(s, rng), s);
          else s = must(flee(s, rng), s);
        } else s = must(attack(s, rng), s);
      } else {
        if (s.hp < max * 0.5 && s.resources.medicine > 0) { s = must(useMedicine(s, rng), s); continue; }
        if (s.hp < max * 0.55 || s.run.room >= 3) s = must(retreat(s), s);
        else s = must(proceed(s, rng), s);
      }
    }
    if (s.run) s = must(closeRun(s), s);
  }
  // bán tài nguyên dư (giữ ăn, thuốc, đạn nếu súng)
  const keep: Partial<Record<ResourceId, number>> = { food: 12, medicine: 4, ammo: s.equipped.startsWith('gun') ? 20 : 0 };
  (Object.keys(s.resources) as ResourceId[]).forEach((id) => {
    const extra = s.resources[id] - (keep[id] ?? 0);
    if (id !== 'scrap' && id !== 'wood' && id !== 'cloth' && extra > 0) s = must(sellResource(s, id, extra), s);
    else if (extra > 0) s = must(sellResource(s, id, extra), s);
  });
  // Một ngày sinh tồn = mở game ngày thật kế tiếp; giữa chừng đồng hồ chạy trọn 1 chu kỳ ngày-đêm.
  for (let i = 0; i < CYCLE_SEC; i++) s = stepClock(s, 1).state;
  simNow += 86_400_000;
  return checkDailyReset(s, simNow).state;
}

const reached: Record<string, number[]> = {};
const deathsAt: number[] = [];
for (let r = 0; r < runs; r++) {
  const rng = seededRng(1000 + r);
  let s = createInitialState();
  for (let d = 0; d < MAX_DAYS; d++) {
    const before = s.stats.deaths;
    s = playDay(s, rng);
    if (s.stats.deaths > before) deathsAt.push(s.day);
    const tier = WEAPONS.find((w) => w.id === s.equipped)!.tier + ':' + s.equipped.split('_')[0];
    (reached[tier] ??= []).push(s.day);
    if (s.hp <= 0) break;
  }
  console.log(`run ${r}: day ${s.day} gold ${s.gold} weapon ${s.equipped} deaths ${s.stats.deaths} kills ${s.stats.kills}`);
}
const first = (arr: number[]) => (arr.length ? Math.min(...arr) : '-');
console.log('\nNgày sớm nhất đạt được trang bị:'); Object.entries(reached).forEach(([k, v]) => console.log(' ', k, first(v)));
console.log('Số lần gục ngã:', deathsAt.length, 'tại ngày:', deathsAt.sort((a, b) => a - b).join(','));
