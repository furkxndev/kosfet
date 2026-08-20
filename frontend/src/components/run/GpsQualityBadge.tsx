import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Badge, type BadgeTone } from '@/src/components/ui';
import type { GpsQuality } from '@/src/hooks/useRunSession';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import { formatNumber } from '@/src/utils/format';

export interface GpsQualityBadgeProps {
  quality: GpsQuality;
  /** Raw horizontal accuracy from the last fix, in metres. */
  accuracyM: number | null;
  /** Hide the "±N m" subtitle. */
  hideAccuracy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const QUALITY_LABEL: Record<GpsQuality, string> = {
  good: 'GPS İyi',
  fair: 'GPS Orta',
  poor: 'GPS Zayıf',
};

const QUALITY_TONE: Record<GpsQuality, BadgeTone> = {
  good: 'primary',
  fair: 'warning',
  poor: 'danger',
};

const QUALITY_COLOR: Record<GpsQuality, string> = {
  good: colors.primary,
  fair: colors.warning,
  poor: colors.danger,
};

/** Signal-strength pill for the live HUD, with the raw accuracy underneath. */
export function GpsQualityBadge({
  quality,
  accuracyM,
  hideAccuracy = false,
  style,
  testID,
}: GpsQualityBadgeProps) {
  const hasAccuracy = typeof accuracyM === 'number' && Number.isFinite(accuracyM);
  const accuracyText = hasAccuracy ? `±${formatNumber(Math.round(accuracyM))} m` : 'sinyal yok';

  return (
    <View
      style={[styles.container, style]}
      testID={testID}
      accessible
      accessibilityLabel={`${QUALITY_LABEL[quality]}, doğruluk ${accuracyText}`}
    >
      <Badge
        label={QUALITY_LABEL[quality]}
        tone={QUALITY_TONE[quality]}
        size="sm"
        icon="radio-outline"
        style={styles.badge}
      />
      {hideAccuracy ? null : (
        <Text style={[styles.accuracy, { color: withAlpha(QUALITY_COLOR[quality], 0.85) }]} numberOfLines={1}>
          {accuracyText}
        </Text>
      )}
    </View>
  );
}

export default GpsQualityBadge;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 3,
    backgroundColor: withAlpha(colors.background, 0.88),
    borderRadius: radius.pill,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  badge: {
    alignSelf: 'center',
  },
  accuracy: {
    ...typography.caption,
    fontSize: 10,
    letterSpacing: 0.4,
  },
});
