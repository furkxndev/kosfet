import { format as formatDateFns, formatDistanceToNow, isValid, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';

const LOCALE = 'tr-TR';

function num(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function nf(minimumFractionDigits: number, maximumFractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat(LOCALE, { minimumFractionDigits, maximumFractionDigits });
}

/** `formatNumber(12400)` → "12.400" */
export function formatNumber(value: number | null | undefined, fractionDigits = 0): string {
  return nf(fractionDigits, fractionDigits).format(num(value));
}

/** `formatDistance(4200)` → "4,2 km"; `formatDistance(850)` → "850 m" */
export function formatDistance(meters: number | null | undefined): string {
  const m = num(meters);
  if (m < 1000) {
    return `${nf(0, 0).format(Math.round(m))} m`;
  }
  const km = m / 1000;
  const digits = km >= 100 ? 1 : km >= 10 ? 1 : 2;
  return `${nf(1, digits).format(km)} km`;
}

/** `formatDuration(3852)` → "1:04:12"; `formatDuration(1471)` → "24:31" */
export function formatDuration(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.round(num(seconds)));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** `formatPace(332)` → "5'32\"/km". Returns "—" for missing/absurd values. */
export function formatPace(secondsPerKm: number | null | undefined): string {
  const p = num(secondsPerKm);
  if (p <= 0 || p > 3600 * 4) return '—';
  const total = Math.round(p);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}'${String(s).padStart(2, '0')}"/km`;
}

/** `formatArea(12400)` → "12.400 m²"; `formatArea(1_240_000)` → "1,24 km²" */
export function formatArea(squareMeters: number | null | undefined): string {
  const a = num(squareMeters);
  const abs = Math.abs(a);
  if (abs < 1_000_000) {
    return `${nf(0, 0).format(Math.round(a))} m²`;
  }
  const km2 = a / 1_000_000;
  const digits = Math.abs(km2) >= 100 ? 1 : 2;
  return `${nf(digits, digits).format(km2)} km²`;
}

/** `formatSpeedKmh(3.5)` → "12,6 km/s" */
export function formatSpeedKmh(metersPerSecond: number | null | undefined): string {
  const kmh = num(metersPerSecond) * 3.6;
  return `${nf(1, 1).format(kmh)} km/s`;
}

/** `formatXp(1240)` → "1.240 XP" */
export function formatXp(xp: number | null | undefined): string {
  return `${nf(0, 0).format(Math.round(num(xp)))} XP`;
}

function toDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date =
    value instanceof Date ? value : typeof value === 'number' ? new Date(value) : parseISO(value);
  return isValid(date) ? date : null;
}

/** `formatRelativeTime('2026-08-19T10:00:00Z')` → "2 saat önce" */
export function formatRelativeTime(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  if (!date) return '—';
  return formatDistanceToNow(date, { addSuffix: true, locale: tr });
}

/** `formatDate(iso)` → "19 Ağu 2026" (pattern overridable). */
export function formatDate(
  value: string | number | Date | null | undefined,
  pattern = 'd MMM yyyy',
): string {
  const date = toDate(value);
  if (!date) return '—';
  return formatDateFns(date, pattern, { locale: tr });
}

/** `formatDateTime(iso)` → "19 Ağu 2026 13:45" */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  return formatDate(value, 'd MMM yyyy HH:mm');
}

/** Prefixes a signed number: "+12" / "-3" / "0". */
export function formatSigned(value: number | null | undefined, fractionDigits = 0): string {
  const n = num(value);
  const body = nf(fractionDigits, fractionDigits).format(Math.abs(n));
  if (n > 0) return `+${body}`;
  if (n < 0) return `-${body}`;
  return body;
}

/** "@kullanici" */
export function formatUsername(username: string | null | undefined): string {
  const u = (username ?? '').trim();
  return u.length > 0 ? `@${u}` : '';
}
