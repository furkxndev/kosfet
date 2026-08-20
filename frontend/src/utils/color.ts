import { palette, parseHex, territoryColors, withAlpha } from '@/src/theme/colors';

const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** FNV-1a — stable across platforms and JS engines. */
function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Territory colour for a user: prefer the server-assigned colour, otherwise
 * derive a stable one from the user id.
 */
export function colorForUser(userId: string, fallbackColor?: string | null): string {
  if (typeof fallbackColor === 'string' && HEX_RE.test(fallbackColor.trim())) {
    return fallbackColor.trim();
  }
  const key = typeof userId === 'string' && userId.length > 0 ? userId : 'anonymous';
  return territoryColors[hashString(key) % territoryColors.length];
}

/** `hexToRgba('#22D3A8', 0.35)` → "rgba(34, 211, 168, 0.35)" */
export function hexToRgba(hex: string, alpha = 1): string {
  return withAlpha(hex, alpha);
}

/** Blend a colour towards white. `amount` is 0..1. */
export function lighten(hex: string, amount: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const t = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0));
  const mix = (channel: number) => Math.round(channel + (255 - channel) * t);
  return rgbToHex(mix(rgb.r), mix(rgb.g), mix(rgb.b));
}

/** Blend a colour towards black. `amount` is 0..1. */
export function darken(hex: string, amount: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const t = Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0));
  const mix = (channel: number) => Math.round(channel * (1 - t));
  return rgbToHex(mix(rgb.r), mix(rgb.g), mix(rgb.b));
}

/** Relative luminance, 0 (black) .. 1 (white). */
export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** Readable foreground colour for a given background. */
export function contrastText(hex: string): string {
  return luminance(hex) > 0.45 ? palette.textInverse : palette.text;
}

function rgbToHex(r: number, g: number, b: number): string {
  const part = (v: number) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

export { rgbToHex };
