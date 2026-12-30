/** Calendar days as `YYYY-MM-DD` in local time, so no time zone can shift an expiry date. */
export type IsoDate = string;

const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, '0');

export function toIsoDate(date: Date): IsoDate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function toUtc(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toUtc(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to`; negative when `to` is in the past. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** "Heute" or a short day such as "Do 31." */
export function dayLabel(date: IsoDate, today: IsoDate): string {
  if (date === today) return 'Heute';
  const weekday = formatDate(date, { weekday: 'short' }).replace('.', '');
  return `${weekday} ${Number(date.slice(8))}.`;
}

export function formatDate(date: IsoDate, options: Intl.DateTimeFormatOptions): string {
  return new Date(toUtc(date)).toLocaleDateString('de-DE', { ...options, timeZone: 'UTC' });
}
