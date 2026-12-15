import type { WeaponDef } from '@/core/types';
import { GEAR_INFO, TIER_INFO, gearStatParts } from '@/data/weapons';

export function TierBadge({ tier }: { tier: WeaponDef['tier'] }) {
  const t = TIER_INFO[tier];
  return <span className="badge" style={{ color: t.color }}>{t.label}</span>;
}

export function WeaponStats({ w }: { w: WeaponDef }) {
  return <div className="muted">{GEAR_INFO[w.tpl].name} · {gearStatParts(w).join(' · ')}</div>;
}
