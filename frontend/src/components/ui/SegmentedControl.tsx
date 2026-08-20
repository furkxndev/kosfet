import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, radius, spacing, withAlpha } from '@/src/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface SegmentedControlOption<T extends string> {
  value: T;
  label: string;
  icon?: IoniconName;
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  /** Accent colour of the selection pill (defaults to the brand primary). */
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

const TRACK_PADDING = 4;

const SIZE_HEIGHT: Record<NonNullable<SegmentedControlProps<string>['size']>, number> = {
  sm: 34,
  md: 42,
};

const SIZE_FONT: Record<NonNullable<SegmentedControlProps<string>['size']>, number> = {
  sm: 12.5,
  md: 14,
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  color = colors.primary,
  disabled = false,
  style,
  accessibilityLabel,
  testID,
}: SegmentedControlProps<T>) {
  const [trackWidth, setTrackWidth] = useState(0);
  const offset = useSharedValue(0);
  const initialized = useRef(false);

  const count = Math.max(1, options.length);
  const foundIndex = options.findIndex((option) => option.value === value);
  const selectedIndex = foundIndex >= 0 ? foundIndex : 0;
  const segmentWidth = trackWidth > 0 ? (trackWidth - TRACK_PADDING * 2) / count : 0;
  const height = SIZE_HEIGHT[size];

  useEffect(() => {
    const next = selectedIndex * segmentWidth;
    if (!initialized.current) {
      offset.value = next;
      if (segmentWidth > 0) initialized.current = true;
      return;
    }
    offset.value = withTiming(next, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [offset, segmentWidth, selectedIndex]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    setTrackWidth(event.nativeEvent.layout.width);
  }, []);

  const handlePress = useCallback(
    (next: T) => {
      if (disabled || next === value) return;
      void Haptics.selectionAsync();
      onChange(next);
    },
    [disabled, onChange, value],
  );

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={handleLayout}
      style={[
        styles.track,
        { height: height + TRACK_PADDING * 2, padding: TRACK_PADDING },
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              width: segmentWidth,
              height,
              borderRadius: radius.sm,
              backgroundColor: withAlpha(color, 0.16),
              borderColor: withAlpha(color, 0.38),
            },
            pillStyle,
          ]}
        />
      ) : null}

      {options.map((option, index) => {
        const selected = index === selectedIndex;
        return (
          <Pressable
            key={option.value}
            onPress={() => handlePress(option.value)}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected, disabled }}
            style={[styles.segment, { height }]}
          >
            {option.icon ? (
              <Ionicons
                name={option.icon}
                size={size === 'sm' ? 13 : 15}
                color={selected ? color : colors.textMuted}
              />
            ) : null}
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { fontSize: SIZE_FONT[size], color: selected ? color : colors.textMuted },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default SegmentedControl;

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
  pill: {
    position: 'absolute',
    left: TRACK_PADDING,
    top: TRACK_PADDING,
    borderWidth: 1,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  label: {
    fontWeight: '700',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  disabled: {
    opacity: 0.5,
  },
});
