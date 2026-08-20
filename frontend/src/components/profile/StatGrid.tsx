import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { StatTile, type StatTileProps } from '@/src/components/ui';
import { spacing } from '@/src/theme';
import type { UserStats } from '@/src/types/user';
import {
  formatArea,
  formatDistance,
  formatNumber,
  formatPace,
} from '@/src/utils/format';

export interface StatGridProps {
  stats: UserStats;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

type Tile = Pick<StatTileProps, 'label' | 'value' | 'icon' | 'tone'> & { key: string };

function buildTiles(stats: UserStats): Tile[] {
  return [
    {
      key: 'ownedCells',
      label: 'Toplam bölge',
      value: formatNumber(stats.ownedCells),
      icon: 'grid-outline',
      tone: 'primary',
    },
    {
      key: 'ownedArea',
      label: 'Toplam alan',
      value: formatArea(stats.ownedAreaM2),
      icon: 'map-outline',
      tone: 'primary',
    },
    {
      key: 'totalRuns',
      label: 'Koşu sayısı',
      value: formatNumber(stats.totalRuns),
      icon: 'walk-outline',
      tone: 'neutral',
    },
    {
      key: 'totalDistance',
      label: 'Toplam mesafe',
      value: formatDistance(stats.totalDistanceM),
      icon: 'navigate-outline',
      tone: 'neutral',
    },
    {
      key: 'conquered',
      label: 'Fethedilen',
      value: formatNumber(stats.cellsGained + stats.cellsStolen),
      icon: 'flag-outline',
      tone: 'accent',
    },
    {
      key: 'lost',
      label: 'Kaybedilen',
      value: formatNumber(stats.cellsLost),
      icon: 'trending-down-outline',
      tone: 'danger',
    },
    {
      key: 'longestRun',
      label: 'En uzun koşu',
      value: formatDistance(stats.longestRunM),
      icon: 'trending-up-outline',
      tone: 'info',
    },
    {
      key: 'bestPace',
      label: 'En iyi tempo',
      value: formatPace(stats.bestPaceSPerKm),
      icon: 'speedometer-outline',
      tone: 'info',
    },
    {
      key: 'streak',
      label: 'Seri (gün)',
      value: formatNumber(stats.currentStreakDays),
      icon: 'flame-outline',
      tone: 'warning',
    },
  ];
}

export function StatGrid({ stats, style, testID }: StatGridProps) {
  const tiles = buildTiles(stats);

  return (
    <View testID={testID} style={[styles.grid, style]}>
      {tiles.map((tile) => (
        <StatTile
          key={tile.key}
          label={tile.label}
          value={tile.value}
          icon={tile.icon}
          tone={tile.tone}
          style={styles.tile}
        />
      ))}
    </View>
  );
}

export default StatGrid;

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '46%',
  },
});
