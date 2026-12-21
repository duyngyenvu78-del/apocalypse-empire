import type { ReactNode } from 'react';

interface Props {
  value: number;
  max: number;
  kind: 'hp' | 'enemy' | 'grow';
  label?: ReactNode;
}

export function ProgressBar({ value, max, kind, label }: Props) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={`bar de-progress ${kind}`}>
      <i style={{ width: `${pct}%` }} />
      {label !== undefined && <span>{label}</span>}
    </div>
  );
}
