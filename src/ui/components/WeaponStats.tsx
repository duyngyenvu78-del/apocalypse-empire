import type { WeaponDef } from '@/core/types';
import { TIER_INFO, TYPE_INFO } from '@/data/weapons';

export function TierBadge({ tier }: { tier: WeaponDef['tier'] }) {
  const t = TIER_INFO[tier];
  return <span className="badge" style={{ color: t.color }}>{t.label}</span>;
}

export function WeaponStats({ w }: { w: WeaponDef }) {
  const parts = [`ATK ${w.atk}`, `Chí mạng ${Math.round(w.critRate * 100)}%`];
  if (w.stunRate) parts.push(`Choáng ${Math.round(w.stunRate * 100)}%`);
  if (w.armorPierce) parts.push(`Xuyên giáp ${Math.round(w.armorPierce * 100)}%`);
  if (w.usesAmmo) parts.push('Tốn 1 đạn/phát');
  return <div className="muted">{TYPE_INFO[w.type].label} · {parts.join(' · ')}</div>;
}
