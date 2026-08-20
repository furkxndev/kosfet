import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar, Badge, Button, Divider, Sheet } from '@/src/components/ui';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { TerritoryCell } from '@/src/types/territory';
import { colorForUser } from '@/src/utils/color';
import { formatArea, formatNumber, formatRelativeTime, formatUsername } from '@/src/utils/format';

/**
 * The server sends `ownerDisplayName` and `captureCount` alongside every cell
 * (CONTRACTS → TerritoryFeatureDto); both stay optional here so the sheet also
 * works with the leaner locally-derived cells.
 */
export type TerritoryCellDetail = TerritoryCell & {
  ownerDisplayName?: string | null;
  captureCount?: number | null;
};

export interface CellDetailSheetProps {
  visible: boolean;
  cell: TerritoryCellDetail | null;
  onClose: () => void;
  testID?: string;
}

interface DetailRowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
}

function DetailRow({ icon, label, value }: DetailRowProps) {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailIcon}>
        <Ionicons name={icon} size={15} color={colors.textMuted} />
      </View>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

/** Details of a tapped hexagon: who owns it, how big it is, how contested it is. */
export function CellDetailSheet({ visible, cell, onClose, testID }: CellDetailSheetProps) {
  const router = useRouter();

  const handleProfile = useCallback(() => {
    if (!cell) return;
    onClose();
    router.push(`/user/${cell.ownerId}`);
  }, [cell, onClose, router]);

  if (!cell) {
    return <Sheet visible={visible} onClose={onClose} title="Bölge" testID={testID} />;
  }

  const ownerColor = colorForUser(cell.ownerId, cell.ownerColor ?? (cell.isMine ? colors.primary : null));
  const displayName = (cell.ownerDisplayName ?? '').trim() || cell.ownerUsername;
  const captureCount = typeof cell.captureCount === 'number' ? cell.captureCount : 1;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Bölge detayı"
      testID={testID}
      footer={
        cell.isMine ? null : (
          <Button
            label="Profili gör"
            icon="person-circle-outline"
            variant="secondary"
            fullWidth
            onPress={handleProfile}
          />
        )
      }
    >
      <View style={styles.owner}>
        <Avatar
          name={displayName}
          username={cell.ownerUsername}
          color={ownerColor}
          userId={cell.ownerId}
          size="lg"
          ring
        />
        <View style={styles.ownerTexts}>
          <Text style={styles.ownerName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.ownerHandle} numberOfLines={1}>
            {formatUsername(cell.ownerUsername)}
          </Text>
          <View style={styles.badges}>
            {cell.isMine ? (
              <Badge label="Senin bölgen" tone="primary" icon="flag" />
            ) : cell.isFriend ? (
              <Badge label="Arkadaşın" tone="info" icon="people" />
            ) : (
              <Badge label="Rakip" tone="accent" icon="flash" />
            )}
          </View>
        </View>
      </View>

      <Divider gap={spacing.lg} />

      <View style={[styles.areaCard, { borderColor: withAlpha(ownerColor, 0.4) }]}>
        <Text style={styles.areaLabel}>ALAN</Text>
        <Text style={[styles.areaValue, { color: ownerColor }]}>{formatArea(cell.areaM2)}</Text>
      </View>

      <View style={styles.details}>
        <DetailRow icon="time-outline" label="Fethedildi" value={formatRelativeTime(cell.capturedAt)} />
        <DetailRow
          icon="swap-horizontal-outline"
          label="El değiştirme"
          value={`${formatNumber(captureCount)} kez el değiştirdi`}
        />
        <DetailRow icon="grid-outline" label="Hücre" value={cell.h3Index} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  owner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  ownerTexts: {
    flex: 1,
    gap: 2,
  },
  ownerName: {
    ...typography.subtitle,
    color: colors.text,
  },
  ownerHandle: {
    ...typography.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  badges: {
    flexDirection: 'row',
    marginTop: spacing.xs,
  },
  areaCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    gap: 2,
  },
  areaLabel: {
    ...typography.caption,
    color: colors.textFaint,
  },
  areaValue: {
    ...typography.title,
  },
  details: {
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailIcon: {
    width: 22,
    alignItems: 'center',
  },
  detailLabel: {
    ...typography.body,
    fontSize: 13.5,
    color: colors.textMuted,
  },
  detailValue: {
    ...typography.bodyStrong,
    fontSize: 13.5,
    color: colors.text,
    flex: 1,
    textAlign: 'right',
  },
});

export default CellDetailSheet;
