import { atkScale, hpScale, rewardScale, maxHpOf, foodNeedOf } from '../src/core/balance';
import { WEAPONS, validateFreeAccess } from '../src/data/weapons';
import { auditGemShop } from '../src/data/shop';
import { RECIPES } from '../src/data/recipes';
import { RESOURCES } from '../src/data/resources';
import { MONSTERS } from '../src/data/monsters';

const freeErrors = validateFreeAccess();
if (freeErrors.length) { console.error('LỖI cân bằng:\n' + freeErrors.join('\n')); process.exitCode = 1; } else console.log('✔ Mọi trang bị Hiếm+ đều có nguồn miễn phí, giá tăng dần theo cấp.');

const audit = auditGemShop();
console.log('== MÓN BÁN BẰNG KIM CƯƠNG ==');
console.table(audit.rows.map((r) => ({ món: r.name, kimCương: r.gems, nguồnMiễnPhí: r.freeSources.join(', ') || '—', ngàyCày: r.days ?? '∞' })));
for (const w of audit.warnings) console.warn('⚠ ' + w);

console.log('== VŨ KHÍ ==');
console.table(
  WEAPONS.map((w) => ({
    id: w.id, atk: w.atk, crit: w.critRate, stun: w.stunRate, pierce: w.armorPierce,
    vàng: w.goldPrice, 'kim cương': w.gemPrice, bán: w.sellPrice, 'atk/1000g': +((w.atk / w.goldPrice) * 1000).toFixed(1),
  })),
);

console.log('== CÔNG THỨC (giá trị nguyên liệu / giá vàng) ==');
console.table(
  RECIPES.filter((r) => r.output.kind === 'weapon').map((r) => {
    const w = WEAPONS.find((x) => r.output.kind === 'weapon' && x.id === r.output.weaponId)!;
    const val = Object.entries(r.cost).reduce((a, [id, n]) => a + RESOURCES[id as keyof typeof RESOURCES].value * (n ?? 0), 0);
    return { id: r.id, cost: JSON.stringify(r.cost), val, price: w.goldPrice, ratio: +(val / w.goldPrice).toFixed(2) };
  }),
);

console.log('== SỐ HIT ĐỂ HẠ QUÁI "Zombie" & "Quái khổng lồ" bằng vũ khí cùng cấp (không chí mạng) ==');
const rows = [1, 5, 10, 20, 30, 40, 60].map((day) => {
  const z = MONSTERS[0], b = MONSTERS[5];
  const best = (tier: string) => Math.max(...WEAPONS.filter((w) => w.tier === tier).map((w) => w.atk));
  const tier = day < 8 ? 'basic' : day < 20 ? 'intermediate' : day < 40 ? 'advanced' : 'rare';
  const a = best(tier);
  const zh = z.hp * hpScale(day), bh = b.hp * hpScale(day) * 1.1;
  return {
    ngày: day, 'hpScale': +hpScale(day).toFixed(2), 'atkScale': +atkScale(day).toFixed(2), 'thưởng×': +rewardScale(day).toFixed(2),
    maxHp: maxHpOf(day), ăn: foodNeedOf(day), 'tier mạnh nhất': tier, atk: a,
    'hit/zombie': +(zh / a).toFixed(1), 'dmg nhận/zombie': Math.round(((zh / a) * z.atk * atkScale(day))),
    'hit/khổng lồ': +(bh / a).toFixed(1),
  };
});
console.table(rows);
