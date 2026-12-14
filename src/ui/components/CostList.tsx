import type { Resources } from '@/core/types';
import { RESOURCES } from '@/data/resources';

/** Hiển thị nguyên liệu cần: đỏ nếu thiếu. */
export function CostList({ cost, have }: { cost: Partial<Resources>; have: Resources }) {
  return (
    <div className="cost">
      {(Object.entries(cost) as [keyof Resources, number][]).map(([id, n]) => (
        <span key={id} className={have[id] >= n ? '' : 'lack'}>
          {RESOURCES[id].icon} {have[id]}/{n}
        </span>
      ))}
    </div>
  );
}
