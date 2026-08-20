import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import { Button, type ButtonVariant } from './Button';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface EmptyStateProps {
  /** Turkish headline, e.g. "Henüz bölge fethetmedin". */
  title: string;
  /** Supporting Turkish sentence. */
  description?: string;
  icon?: IoniconName;
  /** Accent colour of the icon halo. */
  tone?: 'primary' | 'accent' | 'warning' | 'danger' | 'info' | 'neutral';
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: ButtonVariant;
  actionIcon?: IoniconName;
  /** Tighter layout for use inside cards. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const TONE_COLOR: Record<NonNullable<EmptyStateProps['tone']>, string> = {
  primary: colors.primary,
  accent: colors.accent,
  warning: colors.warning,
  danger: colors.danger,
  info: colors.info,
  neutral: colors.textMuted,
};

export function EmptyState({
  title,
  description,
  icon = 'map-outline',
  tone = 'primary',
  actionLabel,
  onAction,
  actionVariant = 'secondary',
  actionIcon,
  compact = false,
  style,
  testID,
}: EmptyStateProps) {
  const toneColor = TONE_COLOR[tone];
  const haloSize = compact ? 56 : 76;

  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={description ? `${title}. ${description}` : title}
      style={[styles.container, compact ? styles.compact : null, style]}
    >
      <View
        style={[
          styles.halo,
          {
            width: haloSize,
            height: haloSize,
            borderRadius: haloSize / 2,
            backgroundColor: withAlpha(toneColor, 0.1),
            borderColor: withAlpha(toneColor, 0.24),
          },
        ]}
      >
        <Ionicons name={icon} size={compact ? 26 : 34} color={toneColor} />
      </View>

      <View style={styles.texts}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>

      {actionLabel && onAction ? (
        <Button
          // Button defaults to `alignSelf: 'flex-start'`, which overrides this
          // container's `alignItems: 'center'` and throws the action against the
          // left edge while the icon and text stay centred.
          style={styles.action}
          label={actionLabel}
          onPress={onAction}
          variant={actionVariant}
          size={compact ? 'sm' : 'md'}
          icon={actionIcon}
        />
      ) : null}
    </View>
  );
}

export default EmptyState;

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxxl,
  },
  compact: {
    flexGrow: 0,
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  halo: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  texts: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  action: {
    alignSelf: 'center',
  },
  title: {
    ...typography.subtitle,
    color: colors.text,
    textAlign: 'center',
  },
  description: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 320,
  },
});
