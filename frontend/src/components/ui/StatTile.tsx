import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import { formatNumber } from '@/src/utils/format';

export type StatTileTone = 'neutral' | 'primary' | 'accent' | 'warning' | 'danger' | 'info';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface StatTileProps {
  label: string;
  value: string | number;
  /** Small suffix rendered next to the value (e.g. "km", "m²"). */
  unit?: string;
  /** Signed change; rendered green ▲ / red ▼. */
  delta?: number | null;
  /** Text shown instead of the formatted delta number. */
  deltaLabel?: string;
  /** When true a NEGATIVE delta is the good one (e.g. tempo, sıralama). */
  invertDelta?: boolean;
  icon?: IoniconName;
  tone?: StatTileTone;
  /** Draw the surface/border box around the tile (default true). */
  boxed?: boolean;
  align?: 'left' | 'center';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  valueStyle?: StyleProp<TextStyle>;
  testID?: string;
}

const TONE_COLOR: Record<StatTileTone, string> = {
  neutral: colors.text,
  primary: colors.primary,
  accent: colors.accent,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
};

export function StatTile({
  label,
  value,
  unit,
  delta,
  deltaLabel,
  invertDelta = false,
  icon,
  tone = 'neutral',
  boxed = true,
  align = 'left',
  onPress,
  style,
  valueStyle,
  testID,
}: StatTileProps) {
  const toneColor = TONE_COLOR[tone];
  const hasDelta = typeof delta === 'number' && Number.isFinite(delta);
  const rawDelta = hasDelta ? (delta as number) : 0;
  const isUp = rawDelta > 0;
  const isFlat = rawDelta === 0;
  const good = invertDelta ? rawDelta < 0 : rawDelta > 0;
  const deltaColor = isFlat ? colors.textFaint : good ? colors.success : colors.danger;
  const deltaText =
    deltaLabel ?? (isFlat ? '0' : formatNumber(Math.abs(rawDelta), Number.isInteger(rawDelta) ? 0 : 1));

  const accessibilityLabel = `${label}: ${value}${unit ? ` ${unit}` : ''}`;

  const body = (
    <>
      <View style={[styles.labelRow, align === 'center' ? styles.centered : null]}>
        {icon ? (
          <View style={[styles.iconWrap, { backgroundColor: withAlpha(toneColor, 0.14) }]}>
            <Ionicons name={icon} size={13} color={toneColor} />
          </View>
        ) : null}
        <Text style={styles.label} numberOfLines={1}>
          {label.toLocaleUpperCase('tr-TR')}
        </Text>
      </View>

      <View style={[styles.valueRow, align === 'center' ? styles.centered : null]}>
        <Text
          style={[styles.value, tone !== 'neutral' ? { color: toneColor } : null, valueStyle]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {value}
        </Text>
        {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      </View>

      {hasDelta || deltaLabel ? (
        <View style={[styles.deltaRow, align === 'center' ? styles.centered : null]}>
          <Text style={[styles.deltaGlyph, { color: deltaColor }]}>
            {isFlat ? '•' : isUp ? '▲' : '▼'}
          </Text>
          <Text style={[styles.deltaText, { color: deltaColor }]} numberOfLines={1}>
            {deltaText}
          </Text>
        </View>
      ) : null}
    </>
  );

  const containerStyle: StyleProp<ViewStyle> = [
    styles.tile,
    boxed ? styles.boxed : null,
    align === 'center' ? styles.centeredBox : null,
    style,
  ];

  if (!onPress) {
    return (
      <View style={containerStyle} testID={testID} accessible accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [containerStyle, pressed ? styles.pressed : null]}
    >
      {body}
    </Pressable>
  );
}

export default StatTile;

const styles = StyleSheet.create({
  tile: {
    gap: spacing.xs,
    minWidth: 96,
  },
  boxed: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  centeredBox: {
    alignItems: 'center',
  },
  centered: {
    justifyContent: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconWrap: {
    width: 20,
    height: 20,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  value: {
    ...typography.title,
    color: colors.text,
    flexShrink: 1,
  },
  unit: {
    ...typography.bodyStrong,
    color: colors.textMuted,
  },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  deltaGlyph: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
  },
  deltaText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  pressed: {
    opacity: 0.85,
  },
});
