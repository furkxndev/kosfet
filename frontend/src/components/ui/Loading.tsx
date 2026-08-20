import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, spacing, typography } from '@/src/theme';

export interface LoadingProps {
  /** Turkish caption under the spinner, e.g. "Bölgeler yükleniyor…". */
  label?: string;
  size?: 'small' | 'large';
  /** Fill the available space and centre the spinner. */
  fill?: boolean;
  color?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export interface SkeletonBlockProps {
  width?: DimensionValue;
  height?: number;
  /** Corner radius, defaults to the control radius. */
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export interface SkeletonRowProps {
  /** Show a leading circular placeholder. */
  avatar?: boolean;
  /** Number of text lines (default 2). */
  lines?: number;
  /** Show a trailing value placeholder. */
  trailing?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Shared 0.35 → 0.9 opacity pulse used by every skeleton surface. */
function useShimmerStyle() {
  const pulse = useSharedValue(0.35);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(0.9, { duration: 850, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse]);

  return useAnimatedStyle(() => ({ opacity: pulse.value }));
}

export function Loading({
  label,
  size = 'large',
  fill = true,
  color = colors.primary,
  style,
  testID,
}: LoadingProps) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Yükleniyor'}
      style={[styles.loading, fill ? styles.fill : null, style]}
    >
      <ActivityIndicator size={size} color={color} />
      {label ? <Text style={styles.loadingLabel}>{label}</Text> : null}
    </View>
  );
}

export function SkeletonBlock({
  width = '100%',
  height = 14,
  borderRadius = radius.sm,
  style,
  testID,
}: SkeletonBlockProps) {
  const shimmer = useShimmerStyle();
  return (
    <Animated.View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.block, { width, height, borderRadius }, shimmer, style]}
    />
  );
}

export function SkeletonRow({
  avatar = true,
  lines = 2,
  trailing = false,
  style,
  testID,
}: SkeletonRowProps) {
  const lineCount = Math.max(1, lines);
  const widths: DimensionValue[] = ['62%', '38%', '48%'];

  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.row, style]}
    >
      {avatar ? <SkeletonBlock width={44} height={44} borderRadius={radius.pill} /> : null}
      <View style={styles.rowLines}>
        {Array.from({ length: lineCount }, (_, index) => (
          <SkeletonBlock
            key={index}
            width={widths[index % widths.length]}
            height={index === 0 ? 14 : 11}
          />
        ))}
      </View>
      {trailing ? <SkeletonBlock width={56} height={20} /> : null}
    </View>
  );
}

export default Loading;

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  fill: {
    flex: 1,
  },
  loadingLabel: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  block: {
    backgroundColor: colors.surfaceAlt,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowLines: {
    flex: 1,
    gap: spacing.sm,
  },
});
