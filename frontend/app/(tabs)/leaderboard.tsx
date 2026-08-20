import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
  type ViewToken,
} from 'react-native';

import { LeaderboardRow } from '@/src/components/leaderboard/LeaderboardRow';
import { PodiumHeader } from '@/src/components/leaderboard/PodiumHeader';
import { ScopeSwitcher } from '@/src/components/leaderboard/ScopeSwitcher';
import { EmptyState, Screen, SkeletonRow } from '@/src/components/ui';
import { useLeaderboard } from '@/src/hooks/useLeaderboard';
import { useMe } from '@/src/hooks/useProfile';
import { colors, spacing, typography } from '@/src/theme';
import type {
  LeaderboardEntry,
  LeaderboardMetric,
  LeaderboardPeriod,
  LeaderboardScope,
} from '@/src/types/leaderboard';

const SKELETON_KEYS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'];

const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 60 } as const;

export default function LeaderboardScreen() {
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const [metric, setMetric] = useState<LeaderboardMetric>('area');
  const [period, setPeriod] = useState<LeaderboardPeriod>('all');
  const [isMeVisible, setIsMeVisible] = useState(false);

  const tabBarHeight = useBottomTabBarHeight();
  // The iOS tab bar floats above the content, so lists must pad themselves.
  const bottomInset = Platform.OS === 'ios' ? tabBarHeight : 0;

  const meProfile = useMe();
  const city = meProfile.data?.city ?? null;
  const missingCity = scope === 'city' && !city;

  const { entries, me, isLoading, isRefetching, isError, refetch } = useLeaderboard({
    scope,
    metric,
    period,
    city: scope === 'city' && city ? city : undefined,
    limit: 50,
  });

  const podium = useMemo(() => entries.filter((entry) => entry.rank <= 3), [entries]);
  const listData = useMemo(() => entries.filter((entry) => entry.rank > 3), [entries]);

  const handleViewableItemsChanged = useCallback(
    (info: { viewableItems: ViewToken[] }) => {
      const visible = info.viewableItems.some((token) => {
        const item = token.item as LeaderboardEntry | null | undefined;
        return item?.isMe === true;
      });
      setIsMeVisible(visible);
    },
    [],
  );

  const [viewabilityConfigCallbackPairs] = useState(() => [
    { viewabilityConfig: VIEWABILITY_CONFIG, onViewableItemsChanged: handleViewableItemsChanged },
  ]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<LeaderboardEntry>) => (
      <LeaderboardRow entry={item} metric={metric} />
    ),
    [metric],
  );

  const keyExtractor = useCallback((item: LeaderboardEntry) => item.userId, []);

  const header = (
    <View style={styles.header}>
      <ScopeSwitcher
        scope={scope}
        metric={metric}
        period={period}
        onScopeChange={setScope}
        onMetricChange={setMetric}
        onPeriodChange={setPeriod}
      />
      {podium.length > 0 && !missingCity ? (
        <PodiumHeader entries={podium} metric={metric} />
      ) : null}
    </View>
  );

  const empty = useMemo(() => {
    if (isLoading) {
      return (
        <View style={styles.skeletons}>
          {SKELETON_KEYS.map((key) => (
            <SkeletonRow key={key} trailing />
          ))}
        </View>
      );
    }
    if (missingCity) {
      return (
        <EmptyState
          icon="business-outline"
          tone="info"
          title="Şehrin seçili değil"
          description="Şehir sıralamasında yer almak için profilinden şehrini belirle."
          actionLabel="Profile git"
          actionIcon="person-outline"
          onAction={() => router.push('/(tabs)/profile')}
        />
      );
    }
    if (isError) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          tone="danger"
          title="Sıralama yüklenemedi"
          description="Bağlantını kontrol edip tekrar dene."
          actionLabel="Tekrar dene"
          actionIcon="refresh"
          onAction={refetch}
        />
      );
    }
    if (scope === 'friends') {
      return (
        <EmptyState
          icon="people-outline"
          tone="info"
          title="Sıralamada kimse yok"
          description="Arkadaş ekleyerek rekabete başla."
          actionLabel="Arkadaş ekle"
          actionIcon="person-add-outline"
          onAction={() => router.push('/(tabs)/friends')}
        />
      );
    }
    return (
      <EmptyState
        icon="map-outline"
        title="Sıralama boş"
        description="Henüz kimse bölge fethetmemiş."
      />
    );
  }, [isError, isLoading, missingCity, refetch, scope]);

  // The podium already shows the top three, so a podium finisher is never pinned.
  const isMeOnPodium = podium.some((entry) => entry.isMe);
  const showPinnedMe =
    Boolean(me) && !isMeVisible && !isMeOnPodium && !missingCity && entries.length > 0;

  return (
    <Screen title="Sıralama" padded={false}>
      <FlatList
        data={missingCity ? [] : listData}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xxxl + bottomInset }]}
        showsVerticalScrollIndicator={false}
        viewabilityConfigCallbackPairs={viewabilityConfigCallbackPairs}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      />

      {showPinnedMe && me ? (
        <View style={[styles.pinned, { paddingBottom: spacing.md + bottomInset }]}>
          <Text style={styles.pinnedLabel}>Senin sıran</Text>
          <LeaderboardRow entry={me} metric={metric} elevated />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxxl,
    flexGrow: 1,
  },
  header: {
    gap: spacing.sm,
    paddingBottom: spacing.sm,
  },
  skeletons: {
    paddingTop: spacing.md,
  },
  pinned: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.xs,
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pinnedLabel: {
    ...typography.caption,
    color: colors.textFaint,
    paddingLeft: spacing.xs,
  },
});
