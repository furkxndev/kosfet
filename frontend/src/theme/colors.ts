/**
 * Koşfet colour tokens — dark-first "map HUD" aesthetic.
 * Never use raw hex values in components; always import from `@/src/theme`.
 */

/** Raw palette. Hex values are normative (spec §3.1). */
export const palette = {
  // Surfaces
  bg: '#0B0F14',
  surface: '#131A22',
  surfaceAlt: '#1B242E',
  surfaceElevated: '#222D39',
  border: '#24303C',
  borderStrong: '#33414F',

  // Text
  text: '#E8EEF4',
  textMuted: '#8FA3B5',
  textFaint: '#5E7183',
  textInverse: '#08111A',

  // Brand
  primary: '#22D3A8',
  primaryDim: '#159C7B',
  primaryDark: '#0C5F4B',
  accent: '#FF7A45',
  accentDim: '#C4562C',

  // Feedback
  warning: '#FFC94D',
  gold: '#FFD166',
  danger: '#FF5A5F',
  info: '#4CC3FF',
  success: '#3DDC97',

  // Utility
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(4, 8, 12, 0.72)',
  scrim: 'rgba(11, 15, 20, 0.55)',
  transparent: 'transparent',
} as const;

/** Semantic aliases used across the app. */
export const colors = {
  background: palette.bg,
  surface: palette.surface,
  surfaceAlt: palette.surfaceAlt,
  surfaceElevated: palette.surfaceElevated,
  border: palette.border,
  borderStrong: palette.borderStrong,

  text: palette.text,
  textMuted: palette.textMuted,
  textFaint: palette.textFaint,
  textInverse: palette.textInverse,

  primary: palette.primary,
  primaryDim: palette.primaryDim,
  primaryDark: palette.primaryDark,
  accent: palette.accent,
  accentDim: palette.accentDim,

  warning: palette.warning,
  gold: palette.gold,
  danger: palette.danger,
  info: palette.info,
  success: palette.success,

  white: palette.white,
  black: palette.black,
  overlay: palette.overlay,
  scrim: palette.scrim,
  transparent: palette.transparent,
} as const;

export type ColorToken = keyof typeof colors;

/**
 * 12 well-separated, map-legible hues used as fallback territory owner colours
 * when the server did not assign one. Ordered so that neighbouring indexes are
 * visually distinct.
 */
export const territoryColors: string[] = [
  '#FF7A45', // orange
  '#4CC3FF', // sky
  '#FFD166', // gold
  '#B980FF', // violet
  '#FF5A5F', // coral red
  '#3DDC97', // green
  '#FF9FD2', // pink
  '#5B8CFF', // indigo
  '#F4A261', // sand
  '#00C2C7', // teal
  '#D4E157', // lime
  '#C1746B', // clay
];

/** Alpha values used for territory rendering (spec §3.1). */
export const territoryAlpha = {
  ownFill: 0.35,
  ownStroke: 0.9,
  otherFill: 0.28,
  otherStroke: 0.8,
  friendStroke: 0.95,
  previewFill: 0.22,
} as const;

const HEX_SHORT = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const HEX_LONG = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/** Parse a 3- or 6-digit hex string into RGB channels. Returns null when invalid. */
export function parseHex(hex: string): { r: number; g: number; b: number } | null {
  if (typeof hex !== 'string') return null;
  const value = hex.trim();
  const short = HEX_SHORT.exec(value);
  if (short) {
    return {
      r: parseInt(short[1] + short[1], 16),
      g: parseInt(short[2] + short[2], 16),
      b: parseInt(short[3] + short[3], 16),
    };
  }
  const long = HEX_LONG.exec(value);
  if (long) {
    return {
      r: parseInt(long[1], 16),
      g: parseInt(long[2], 16),
      b: parseInt(long[3], 16),
    };
  }
  return null;
}

/**
 * Convert a hex colour into an `rgba(...)` string with the given alpha (0..1).
 * Falls back to the primary brand colour when the input cannot be parsed.
 */
export const withAlpha = (hex: string, alpha: number): string => {
  const rgb = parseHex(hex) ?? parseHex(palette.primary)!;
  const a = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Number(a.toFixed(3))})`;
};

export default colors;
