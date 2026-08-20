import type { TextStyle } from 'react-native';
import { Platform } from 'react-native';

const monoFamily = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

/** Type scale (spec §3.1). */
export const typography = {
  display: {
    fontSize: 34,
    fontWeight: '700',
    lineHeight: 40,
    letterSpacing: -0.6,
  } as TextStyle,
  title: {
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
    letterSpacing: -0.3,
  } as TextStyle,
  subtitle: {
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: -0.1,
  } as TextStyle,
  body: {
    fontSize: 15,
    fontWeight: '400',
    lineHeight: 21,
    letterSpacing: 0,
  } as TextStyle,
  bodyStrong: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 21,
    letterSpacing: 0,
  } as TextStyle,
  caption: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
    letterSpacing: 0.8,
  } as TextStyle,
  mono: {
    fontFamily: monoFamily,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
    letterSpacing: 0.2,
  } as TextStyle,
} as const;

export type TypographyToken = keyof typeof typography;

export default typography;
