import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Avatar, EmptyState } from '@/src/components/ui';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { RunVictim } from '@/src/types/run';
import { colorForUser } from '@/src/utils/color';
import { formatArea, formatNumber, formatUsername } from '@/src/utils/format';

/** `RunVictim` plus the optional display name the API sends alongside it. */
export type VictimListItem = RunVictim & { displayName?: string | null };

export interface VictimListProps {
  victims: readonly VictimListItem[];
  /** Section heading; pass null to render the rows bare. */
  title?: string | null;
  /** Row press handler — used to route to `/user/[id]`. */
  onPressVictim?: (victim: VictimListItem) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

interface VictimRowProps {
  victim: VictimListItem;
  onPress?: (victim: VictimListItem) => void;
}

function VictimRow({ victim, onPress }: VictimRowProps) {
  const accent = colorForUser(victim.userId, victim.color);
  const name = (victim.displayName ?? '').trim() || victim.username;
  const cells = Math.max(0, Math.round(victim.cellsTaken));

  return (
    <View
      style={[styles.row, { borderColor: withAlpha(accent, 0.25) }]}
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${name}, ${cells} bölge, ${formatArea(victim.areaTakenM2)}`}
    >
      <View style={[styles.accentBar, { backgroundColor: accent }]} />

      <Avatar
        name={name}
        username={victim.username}
        color={accent}
        userId={victim.userId}
        size="md"
        ring
        onPress={onPress ? () => onPress(victim) : undefined}
        style={styles.avatar}
      />

      <View style={styles.texts}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.username} numberOfLines={1}>
          {formatUsername(victim.username)}
        </Text>
      </View>

      <View style={styles.metrics}>
        <Text style={[styles.cells, { color: accent }]} numberOfLines={1}>
          {`${formatNumber(cells)} bölge`}
        </Text>
        <Text style={styles.area} numberOfLines={1}>
          {formatArea(victim.areaTakenM2)}
        </Text>
      </View>
    </View>
  );
}

/** "Fethettiklerin" — everyone this run took territory from. */
export function VictimList({
  victims,
  title = 'Fethettiklerin',
  onPressVictim,
  style,
  testID,
}: VictimListProps) {
  const items = Array.isArray(victims) ? victims : [];

  return (
    <View style={[styles.container, style]} testID={testID}>
      {title ? (
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          title="Bu koşuda kimseden bölge almadın."
          description="Rakiplerin bölgelerinden geçerek onları fethedebilirsin."
          icon="flag-outline"
          tone="neutral"
          compact
        />
      ) : (
        <View style={styles.rows}>
          {items.map((victim) => (
            <VictimRow key={victim.userId} victim={victim} onPress={onPressVictim} />
          ))}
        </View>
      )}
    </View>
  );
}

export default VictimList;

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  title: {
    ...typography.subtitle,
    color: colors.text,
  },
  rows: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: spacing.md,
    paddingRight: spacing.lg,
    paddingLeft: spacing.md,
    overflow: 'hidden',
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  avatar: {
    marginLeft: spacing.xs,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  username: {
    ...typography.caption,
    letterSpacing: 0.2,
    color: colors.textMuted,
  },
  metrics: {
    alignItems: 'flex-end',
    gap: 2,
  },
  cells: {
    ...typography.bodyStrong,
  },
  area: {
    ...typography.caption,
    letterSpacing: 0.2,
    color: colors.textFaint,
  },
});
