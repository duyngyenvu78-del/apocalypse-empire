import { botBoard } from '@/systems/territory';
import type { BotScore, TerritoryService } from './types';

/** Điểm bot giả, tăng dần theo giờ thực trong tuần. Thay bằng bản Supabase để dùng điểm thật của mọi liên minh. */
export class OfflineTerritoryService implements TerritoryService {
  async board(weekId: number, now = Date.now()): Promise<Record<string, BotScore[]>> {
    return botBoard(weekId, now);
  }
}
