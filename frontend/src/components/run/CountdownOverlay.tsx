import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';

export interface CountdownOverlayProps {
  /** Fired once, after the last step has been shown. */
  onComplete: () => void;
  /** Steps rendered in order. Defaults to 3 · 2 · 1 · BAŞLA. */
  steps?: readonly string[];
  /** Milliseconds each step stays on screen. */
  stepDurationMs?: number;
  /** Turkish caption under the counter. */
  caption?: string;
  /** Mount-time switch; the countdown only runs while true. */
  visible?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const DEFAULT_STEPS = ['3', '2', '1', 'BAŞLA'] as const;

/**
 * Full-screen 3-2-1-BAŞLA gate shown before a run starts.
 * Every step scales in, holds, then blows up and fades out; each one ticks a haptic.
 */
export function CountdownOverlay({
  onComplete,
  steps = DEFAULT_STEPS,
  stepDurationMs = 800,
  caption = 'Bölgeni fethetmeye hazır ol',
  visible = true,
  style,
  testID,
}: CountdownOverlayProps) {
  const [index, setIndex] = useState(0);
  const completedRef = useRef(false);

  const scale = useSharedValue(0.5);
  const opacity = useSharedValue(0);
  const ring = useSharedValue(0);

  const total = steps.length;
  const label = steps[Math.min(index, total - 1)] ?? '';
  const isFinalStep = index >= total - 1;

  const complete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  // Advance one step per `stepDurationMs`, then hand control back to the screen.
  useEffect(() => {
    if (!visible) return;

    void Haptics.impactAsync(
      isFinalStep ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium,
    );
    if (isFinalStep) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    const holdMs = Math.max(240, stepDurationMs - 500);

    scale.value = 0.5;
    opacity.value = 0;
    ring.value = 0;

    opacity.value = withSequence(
      withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }),
      withDelay(holdMs, withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) })),
    );
    scale.value = withSequence(
      withSpring(1, { damping: 11, stiffness: 190, mass: 0.7 }),
      withDelay(holdMs, withTiming(isFinalStep ? 2.1 : 1.7, { duration: 200 })),
    );
    ring.value = withTiming(1, { duration: stepDurationMs, easing: Easing.out(Easing.cubic) });

    const timer = setTimeout(() => {
      if (index + 1 >= total) complete();
      else setIndex((i) => i + 1);
    }, stepDurationMs);

    return () => clearTimeout(timer);
  }, [index, isFinalStep, stepDurationMs, total, visible, complete, opacity, ring, scale]);

  const numberStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: (1 - ring.value) * 0.55,
    transform: [{ scale: 0.6 + ring.value * 0.9 }],
  }));

  if (!visible) return null;

  const accent = isFinalStep ? colors.primary : colors.text;

  return (
    <View
      style={[StyleSheet.absoluteFill, styles.overlay, style]}
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Geri sayım: ${label}`}
      pointerEvents="auto"
    >
      <View style={styles.stage}>
        <Animated.View
          style={[styles.ring, { borderColor: withAlpha(accent, 0.5) }, ringStyle]}
          pointerEvents="none"
        />
        <Animated.Text
          style={[
            styles.number,
            isFinalStep ? styles.numberFinal : null,
            { color: accent },
            numberStyle,
          ]}
          allowFontScaling={false}
          numberOfLines={1}
        >
          {label}
        </Animated.Text>
      </View>

      <Text style={styles.caption} numberOfLines={2}>
        {caption}
      </Text>
    </View>
  );
}

export default CountdownOverlay;

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxxl,
    backgroundColor: withAlpha(colors.background, 0.94),
    zIndex: 100,
  },
  stage: {
    width: 240,
    height: 240,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: radius.pill,
    borderWidth: 2,
  },
  number: {
    fontSize: 132,
    lineHeight: 150,
    fontWeight: '800',
    letterSpacing: -4,
    includeFontPadding: false,
    textAlign: 'center',
  },
  numberFinal: {
    fontSize: 56,
    lineHeight: 66,
    letterSpacing: 4,
  },
  caption: {
    ...typography.subtitle,
    color: colors.textMuted,
    textAlign: 'center',
    paddingHorizontal: spacing.xxl,
  },
});
