import { OFFLINE_POIS, type Poi } from '@/data/worldMap';
import type { WorldMapService } from './types';

/** Bản đồ giả/offline sinh từ seed. Thay bằng bản Supabase để nhiều người cùng thấy một bản đồ. */
export class OfflineWorldMapService implements WorldMapService {
  async getPois(): Promise<readonly Poi[]> {
    return OFFLINE_POIS;
  }
}
