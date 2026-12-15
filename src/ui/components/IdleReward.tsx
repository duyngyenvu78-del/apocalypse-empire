import type { IdleReward as Reward } from '@/systems/idle';
import { rewardParts } from '@/systems/idle';

/** Dòng chip hiển thị phần thưởng treo (không bao giờ có kim cương). */
export function IdleRewardChips({ r, mult = 1 }: { r: Reward; mult?: number }) {
  const parts = rewardParts(mult === 1 ? r : { gold: r.gold * mult, xp: r.xp * mult, res: Object.fromEntries(Object.entries(r.res).map(([k, v]) => [k, (v ?? 0) * mult])) });
  if (!parts.length) return <span className="muted small">Chưa có gì</span>;
  return <div className="chips" style={{ marginTop: 4 }}>{parts.map((p) => <span key={p} className="chip">{p}</span>)}</div>;
}
