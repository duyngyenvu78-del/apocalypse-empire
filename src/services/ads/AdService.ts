import type { AdPlacement } from '@/core/types';

export interface AdResult {
  /** true nếu người chơi xem hết quảng cáo và đủ điều kiện nhận thưởng. */
  completed: boolean;
}

/** Cổng quảng cáo. Thay MockAdService bằng AdMob/AdSense… mà không đụng tới UI hay logic game. */
export interface AdService {
  show(placement: AdPlacement): Promise<AdResult>;
}
