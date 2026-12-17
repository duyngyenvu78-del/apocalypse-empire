import type { AdPlacement } from '@/core/types';
import { CHEST_AD_DURATION_SEC } from '@/systems/ads';
import type { AdResult, AdService } from './AdService';

export interface AdRequest {
  placement: AdPlacement;
  durationSec: number;
  resolve: (r: AdResult) => void;
}

type Listener = () => void;

/** Quảng cáo mô phỏng: rương sinh tồn chờ 5 giây, các vị trí khác dùng thời lượng mặc định. */
export class MockAdService implements AdService {
  private current: AdRequest | null = null;
  private listeners = new Set<Listener>();

  constructor(private durationSec = 3) {}

  show(placement: AdPlacement): Promise<AdResult> {
    if (this.current) return Promise.resolve({ completed: false });
    return new Promise((resolve) => {
      this.current = {
        placement,
        durationSec: placement === 'chest' ? CHEST_AD_DURATION_SEC : this.durationSec,
        resolve: (r) => {
          this.current = null;
          this.emit();
          resolve(r);
        },
      };
      this.emit();
    });
  }

  // useSyncExternalStore API
  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getSnapshot = (): AdRequest | null => this.current;

  private emit() {
    this.listeners.forEach((l) => l());
  }
}
