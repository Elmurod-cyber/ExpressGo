const TASHKENT_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Toshkent vaqti bo'yicha bugungi 00:00. */
export function tashkentDayStart(now = Date.now()): number {
  return Math.floor((now + TASHKENT_MS) / DAY_MS) * DAY_MS - TASHKENT_MS;
}
