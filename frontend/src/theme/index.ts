import { colors, palette, territoryAlpha, territoryColors, withAlpha } from './colors';
import { elevation, radius, spacing } from './spacing';
import { typography } from './typography';

export * from './colors';
export * from './spacing';
export * from './typography';

export const theme = {
  colors,
  palette,
  spacing,
  radius,
  elevation,
  typography,
  territoryColors,
  territoryAlpha,
  withAlpha,
} as const;

export type Theme = typeof theme;

export default theme;
