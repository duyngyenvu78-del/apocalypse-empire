import type { CSSProperties, ReactNode } from 'react';

interface Props {
  value: number;
  max: number;
  kind: 'hp' | 'enemy' | 'grow' | 'ok';
  label?: ReactNode;
  /** Vạch mốc, mỗi giá trị là tỉ lệ 0–1 trên thanh. */
  marks?: number[];
}

export function ProgressBar({ value, max, kind, label, marks }: Props) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div className={`bar de-progress ${kind}`}>
      <i style={{ '--p': pct } as CSSProperties} />
      {marks?.map((m) => <b key={m} style={{ '--at': `${m * 100}%` } as CSSProperties} />)}
      {label !== undefined && <span>{label}</span>}
    </div>
  );
}
