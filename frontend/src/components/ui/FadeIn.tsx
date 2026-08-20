import React, { useEffect } from 'react';
import { type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

/**
 * Mount-time fade/slide, done with a style animation instead of a layout one.
 *
 * Reanimated's `entering={FadeInDown}` hands the view over to the layout
 * animation system, which re-creates views when their container is re-laid out.
 * On a form that is fatal: opening the keyboard changes the scroll insets, the
 * siblings get re-created, and the focused `TextInput` unmounts — the keyboard
 * pops up and instantly disappears again.
 *
 * This produces the same visual with `useAnimatedStyle`, which only ever touches
 * opacity and transform. It never participates in layout, so keyboard insets,
 * safe-area changes and scrolling leave it — and any input beside it — alone.
 */
export interface FadeInProps {
  children?: React.ReactNode;
  /** Delay before the animation starts, in ms. */
  delay?: number;
  /** Duration of the animation, in ms. */
  duration?: number;
  /** Distance travelled upward into place, in px. 0 fades without moving. */
  offsetY?: number;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
}

export function FadeIn({
  children,
  delay = 0,
  duration = 420,
  offsetY = 16,
  style,
  testID,
}: FadeInProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withTiming(1, { duration, easing: Easing.out(Easing.cubic) }),
    );
  }, [delay, duration, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * offsetY }],
  }));

  return (
    <Animated.View style={[style, animatedStyle]} testID={testID}>
      {children}
    </Animated.View>
  );
}

export default FadeIn;
