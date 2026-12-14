const KEY = 'apocalypse-empire.mock-epoch';

/** Số giờ kể từ lần chơi đầu – dùng để bot "tăng điểm" theo thời gian thực mà không cần máy chủ. */
export function mockHoursElapsed(now = Date.now()): number {
  let t = now;
  try {
    const saved = Number(localStorage.getItem(KEY));
    if (saved > 0) t = saved;
    else localStorage.setItem(KEY, String(now));
  } catch {
    /* ignore */
  }
  return Math.max(0, (now - t) / 3_600_000);
}
