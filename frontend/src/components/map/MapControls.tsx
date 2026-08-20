import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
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

import { useMapStore } from '@/src/store/mapStore';
import { colors, elevation, radius, spacing, withAlpha } from '@/src/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 } as const;
const BUTTON_SIZE = 44;

interface ControlButtonProps {
  icon: IoniconName;
  label: string;
  onPress: () => void;
  active?: boolean;
  busy?: boolean;
  spinning?: boolean;
  testID?: string;
}

function ControlButton({
  icon,
  label,
  onPress,
  active = false,
  busy = false,
  spinning = false,
  testID,
}: ControlButtonProps) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (spinning) {
      rotation.value = withRepeat(
        withTiming(360, { duration: 900, easing: Easing.linear }),
        -1,
        false,
      );
    } else {
      rotation.value = withTiming(0, { duration: 150 });
    }
  }, [rotation, spinning]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const tint = active ? colors.primary : colors.text;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={busy}
      hitSlop={HIT_SLOP}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled: busy }}
      style={({ pressed }) => [
        styles.button,
        active ? styles.buttonActive : null,
        pressed ? styles.buttonPressed : null,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={tint} />
      ) : (
        <Animated.View style={iconStyle}>
          <Ionicons name={icon} size={21} color={tint} />
        </Animated.View>
      )}
    </Pressable>
  );
}

export interface MapControlsProps {
  /** Recentre the camera on the user's current position. */
  onLocate: () => void;
  /** Re-run the territory query for the current viewport. */
  onRefresh: () => void;
  /** Shows a spinner on the locate button while a fix is being acquired. */
  locating?: boolean;
  /** Spins the refresh glyph while the territory query is in flight. */
  refreshing?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Right-hand vertical stack of circular map controls. */
export function MapControls({
  onLocate,
  onRefresh,
  locating = false,
  refreshing = false,
  style,
  testID,
}: MapControlsProps) {
  const showOnlyMine = useMapStore((s) => s.showOnlyMine);
  const setShowOnlyMine = useMapStore((s) => s.setShowOnlyMine);

  const handleLocate = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onLocate();
  }, [onLocate]);

  const handleToggleMine = useCallback(() => {
    void Haptics.selectionAsync();
    setShowOnlyMine(!showOnlyMine);
  }, [setShowOnlyMine, showOnlyMine]);

  const handleRefresh = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onRefresh();
  }, [onRefresh]);

  return (
    <View style={[styles.container, style]} testID={testID}>
      <ControlButton
        icon="locate"
        label="Konumuma git"
        onPress={handleLocate}
        busy={locating}
        testID="map-control-locate"
      />
      <ControlButton
        icon="layers"
        label="Sadece benim bölgelerim"
        onPress={handleToggleMine}
        active={showOnlyMine}
        testID="map-control-layers"
      />
      <ControlButton
        icon="refresh"
        label="Bölgeleri yenile"
        onPress={handleRefresh}
        spinning={refreshing}
        testID="map-control-refresh"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  button: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: withAlpha(colors.surface, 0.92),
    ...elevation.card,
  },
  buttonActive: {
    borderColor: withAlpha(colors.primary, 0.6),
    backgroundColor: withAlpha(colors.primary, 0.16),
  },
  buttonPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.96 }],
  },
});

export default MapControls;
