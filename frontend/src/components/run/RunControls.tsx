import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const FINISH_SIZE = 108;
const FINISH_STROKE = 6;
const FINISH_RADIUS = (FINISH_SIZE - FINISH_STROKE) / 2;
const FINISH_CIRCUMFERENCE = 2 * Math.PI * FINISH_RADIUS;

export interface RunControlsProps {
  /** True while the session is paused — flips the primary circular button. */
  paused: boolean;
  onPause: () => void;
  onResume: () => void;
  /** Called once the hold-to-finish gesture completes. */
  onFinish: () => void;
  /** Called after the user confirms the cancel alert. */
  onCancel: () => void;
  /** Disables everything and shows a spinner on the finish button. */
  finishing?: boolean;
  /** How long the finish button must be held, in ms. */
  holdDurationMs?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Pause/resume, hold-to-finish and cancel — the bottom deck of the live run screen. */
export function RunControls({
  paused,
  onPause,
  onResume,
  onFinish,
  onCancel,
  finishing = false,
  holdDurationMs = 1200,
  style,
  testID,
}: RunControlsProps) {
  const [holding, setHolding] = useState(false);
  const progress = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const startHold = useCallback(() => {
    if (finishing) return;
    clearTimer();
    setHolding(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    progress.value = 0;
    progress.value = withTiming(1, { duration: holdDurationMs, easing: Easing.linear });
    pressScale.value = withTiming(0.94, { duration: 140 });

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      progress.value = withTiming(0, { duration: 220 });
      pressScale.value = withTiming(1, { duration: 160 });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onFinish();
    }, holdDurationMs);
  }, [clearTimer, finishing, holdDurationMs, onFinish, pressScale, progress]);

  const cancelHold = useCallback(() => {
    if (timerRef.current === null && !holding) return;
    clearTimer();
    setHolding(false);
    progress.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.quad) });
    pressScale.value = withTiming(1, { duration: 160 });
  }, [clearTimer, holding, pressScale, progress]);

  const handleTogglePause = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (paused) onResume();
    else onPause();
  }, [onPause, onResume, paused]);

  const handleCancelPress = useCallback(() => {
    Alert.alert(
      'Koşuyu iptal et?',
      'Bu koşu kaydedilmez ve fethettiğin bölgeler sayılmaz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'İptal et',
          style: 'destructive',
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            onCancel();
          },
        },
      ],
      { cancelable: true },
    );
  }, [onCancel]);

  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: FINISH_CIRCUMFERENCE * (1 - progress.value),
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  return (
    <View style={[styles.container, style]} testID={testID}>
      <View style={styles.row}>
        <Pressable
          onPress={handleTogglePause}
          disabled={finishing}
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Koşuya devam et' : 'Koşuyu duraklat'}
          style={({ pressed }) => [
            styles.circleButton,
            paused ? styles.circleButtonResume : null,
            pressed ? styles.pressed : null,
            finishing ? styles.disabled : null,
          ]}
        >
          <Ionicons
            name={paused ? 'play' : 'pause'}
            size={28}
            color={paused ? colors.textInverse : colors.text}
          />
        </Pressable>

        <Animated.View style={buttonStyle}>
          <Pressable
            onPressIn={startHold}
            onPressOut={cancelHold}
            disabled={finishing}
            accessibilityRole="button"
            accessibilityLabel="Bitirmek için basılı tut"
            accessibilityHint="Koşuyu bitirmek için düğmeyi basılı tut"
            style={styles.finishButton}
          >
            <Svg width={FINISH_SIZE} height={FINISH_SIZE} style={StyleSheet.absoluteFill}>
              <Circle
                cx={FINISH_SIZE / 2}
                cy={FINISH_SIZE / 2}
                r={FINISH_RADIUS}
                stroke={withAlpha(colors.danger, 0.22)}
                strokeWidth={FINISH_STROKE}
                fill="none"
              />
              <AnimatedCircle
                cx={FINISH_SIZE / 2}
                cy={FINISH_SIZE / 2}
                r={FINISH_RADIUS}
                stroke={colors.danger}
                strokeWidth={FINISH_STROKE}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${FINISH_CIRCUMFERENCE} ${FINISH_CIRCUMFERENCE}`}
                animatedProps={ringProps}
                originX={FINISH_SIZE / 2}
                originY={FINISH_SIZE / 2}
                rotation={-90}
              />
            </Svg>

            <View style={styles.finishInner}>
              {finishing ? (
                <ActivityIndicator size="small" color={colors.danger} />
              ) : (
                <>
                  <Ionicons name="flag" size={24} color={colors.danger} />
                  <Text style={styles.finishLabel} allowFontScaling={false}>
                    BİTİR
                  </Text>
                </>
              )}
            </View>
          </Pressable>
        </Animated.View>

        <View style={styles.circleSpacer} />
      </View>

      <Text style={[styles.hint, holding ? styles.hintActive : null]} numberOfLines={1}>
        {finishing ? 'Koşu tamamlanıyor…' : 'Bitirmek için basılı tut'}
      </Text>

      <Pressable
        onPress={handleCancelPress}
        disabled={finishing}
        hitSlop={HIT_SLOP}
        accessibilityRole="button"
        accessibilityLabel="Koşuyu iptal et"
        style={({ pressed }) => [styles.cancel, pressed ? styles.pressed : null]}
      >
        <Text style={styles.cancelLabel}>İptal</Text>
      </Pressable>
    </View>
  );
}

const HIT_SLOP = { top: 10, bottom: 10, left: 16, right: 16 } as const;

export default RunControls;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xl,
    width: '100%',
    paddingHorizontal: spacing.lg,
  },
  circleButton: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  circleButtonResume: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  circleSpacer: {
    width: 64,
    height: 64,
  },
  finishButton: {
    width: FINISH_SIZE,
    height: FINISH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishInner: {
    width: FINISH_SIZE - FINISH_STROKE * 2 - 8,
    height: FINISH_SIZE - FINISH_STROKE * 2 - 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: withAlpha(colors.danger, 0.12),
  },
  finishLabel: {
    ...typography.caption,
    fontSize: 11,
    letterSpacing: 1.4,
    fontWeight: '800',
    color: colors.danger,
  },
  hint: {
    ...typography.caption,
    color: colors.textMuted,
    letterSpacing: 0.6,
  },
  hintActive: {
    color: colors.danger,
  },
  cancel: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  cancelLabel: {
    ...typography.body,
    color: colors.textFaint,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.45,
  },
});
