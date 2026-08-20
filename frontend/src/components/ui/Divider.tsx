import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, spacing, typography } from '@/src/theme';

export interface DividerProps {
  /** Left/right inset in px, or `true` for the default 16 px inset. */
  inset?: boolean | number;
  /** Centred caption drawn between two hairlines. */
  label?: string;
  /** Vertical margin around the divider. */
  gap?: number;
  /** Render a 1 px vertical rule instead of a horizontal one. */
  vertical?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const DEFAULT_INSET = spacing.lg;

export function Divider({
  inset = false,
  label,
  gap = 0,
  vertical = false,
  style,
  testID,
}: DividerProps) {
  const insetValue = inset === true ? DEFAULT_INSET : typeof inset === 'number' ? inset : 0;

  if (vertical) {
    return (
      <View
        testID={testID}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.vertical,
          { marginHorizontal: gap, marginVertical: insetValue },
          style,
        ]}
      />
    );
  }

  if (label) {
    return (
      <View
        testID={testID}
        style={[
          styles.labelRow,
          { marginVertical: gap, marginHorizontal: insetValue },
          style,
        ]}
      >
        <View style={styles.flexLine} />
        <Text style={styles.label} numberOfLines={1}>
          {label.toLocaleUpperCase('tr-TR')}
        </Text>
        <View style={styles.flexLine} />
      </View>
    );
  }

  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.line, { marginVertical: gap, marginHorizontal: insetValue }, style]}
    />
  );
}

export default Divider;

const styles = StyleSheet.create({
  line: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    alignSelf: 'stretch',
  },
  vertical: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: colors.border,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flexLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  label: {
    ...typography.caption,
    color: colors.textFaint,
  },
});
