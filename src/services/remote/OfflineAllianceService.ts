import type { Alliance, AllianceService } from './types';

const unavailable = () => Promise.reject(new Error('Liên minh cần kết nối máy chủ (sắp ra mắt).'));

export class OfflineAllianceService implements AllianceService {
  readonly available = false;
  list(): Promise<Alliance[]> {
    return Promise.resolve([]);
  }
  current(): Promise<Alliance | null> {
    return Promise.resolve(null);
  }
  create = unavailable as AllianceService['create'];
  join = unavailable as AllianceService['join'];
  leave = unavailable as AllianceService['leave'];
}
