import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { LevelProgress } from '@/src/components/profile/LevelProgress';
import { ProfileHeader } from '@/src/components/profile/ProfileHeader';
import { StatGrid } from '@/src/components/profile/StatGrid';
import { Button, Card, Divider, EmptyState, Loading, Screen, StatTile } from '@/src/components/ui';
import {
  useFriendRequests,
  useFriends,
  useRemoveFriend,
  useRespondFriendRequest,
  useSendFriendRequest,
} from '@/src/hooks/useFriends';
import { useUser } from '@/src/hooks/useProfile';
import { useTerritorySummary } from '@/src/hooks/useTerritories';
import { extractApiError } from '@/src/services/api/client';
import { useAuthStore } from '@/src/store/authStore';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import { colorForUser } from '@/src/utils/color';
import { formatArea, formatNumber } from '@/src/utils/format';

export default function UserProfileScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const userId = typeof params.id === 'string' ? params.id : '';

  const currentUserId = useAuthStore((s) => s.user?.id ?? null);
  const isSelf = currentUserId !== null && currentUserId === userId;

  const user = useUser(userId);
  const summary = useTerritorySummary(userId);
  const friends = useFriends();
  const outgoing = useFriendRequests('outgoing');
  const incoming = useFriendRequests('incoming');

  const sendRequest = useSendFriendRequest();
  const removeFriend = useRemoveFriend();
  const respond = useRespondFriendRequest();

  const isFriend = useMemo(
    () => (friends.data ?? []).some((friend) => friend.userId === userId),
    [friends.data, userId],
  );
  const outgoingRequest = useMemo(
    () => (outgoing.data ?? []).find((request) => request.userId === userId) ?? null,
    [outgoing.data, userId],
  );
  const incomingRequest = useMemo(
    () => (incoming.data ?? []).find((request) => request.userId === userId) ?? null,
    [incoming.data, userId],
  );

  const notFound = user.isError && extractApiError(user.error).statusCode === 404;

  const handleAdd = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendRequest.mutate({ userId });
  }, [sendRequest, userId]);

  const handleAccept = useCallback(() => {
    if (!incomingRequest) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    respond.mutate({ requestId: incomingRequest.id, action: 'accept' });
  }, [incomingRequest, respond]);

  const handleRemove = useCallback(() => {
    Alert.alert(
      'Arkadaşlıktan çıkar',
      'Bu oyuncuyu arkadaş listenden çıkarmak istiyor musun?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Çıkar',
          style: 'destructive',
          onPress: () => removeFriend.mutate(userId),
        },
      ],
      { cancelable: true },
    );
  }, [removeFriend, userId]);

  const handleOpenMap = useCallback(() => {
    router.push({ pathname: '/(tabs)', params: { ownerId: userId } });
  }, [userId]);

  const backButton = (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      accessibilityRole="button"
      accessibilityLabel="Geri"
      style={({ pressed }) => [styles.backButton, pressed ? styles.pressed : null]}
    >
      <Ionicons name="chevron-back" size={20} color={colors.text} />
    </Pressable>
  );

  if (user.isLoading) {
    return (
      <Screen>
        <View style={styles.topBar}>{backButton}</View>
        <Loading label="Profil yükleniyor…" />
      </Screen>
    );
  }

  if (notFound || (!user.data && user.isError)) {
    return (
      <Screen>
        <View style={styles.topBar}>{backButton}</View>
        <EmptyState
          icon="person-outline"
          tone="danger"
          title="Kullanıcı bulunamadı"
          description="Bu oyuncu silinmiş ya da bağlantı hatalı olabilir."
          actionLabel="Geri dön"
          actionIcon="arrow-back"
          onAction={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        />
      </Screen>
    );
  }

  const profile = user.data;
  if (!profile) {
    return (
      <Screen>
        <View style={styles.topBar}>{backButton}</View>
        <Loading label="Profil yükleniyor…" />
      </Screen>
    );
  }

  const ownerColor = colorForUser(profile.id, profile.color);
  const territory = summary.data;

  const friendAction = isSelf ? (
    <Button
      label="Profiline git"
      icon="person-circle-outline"
      variant="secondary"
      fullWidth
      onPress={() => router.push('/(tabs)/profile')}
    />
  ) : isFriend ? (
    <Button
      label="Arkadaşsınız"
      icon="checkmark-circle-outline"
      variant="secondary"
      fullWidth
      loading={removeFriend.isPending}
      onPress={handleRemove}
    />
  ) : incomingRequest ? (
    <Button
      label="İsteği kabul et"
      icon="person-add-outline"
      fullWidth
      loading={respond.isPending}
      onPress={handleAccept}
    />
  ) : outgoingRequest || sendRequest.isSuccess ? (
    <Button label="İstek gönderildi" icon="time-outline" variant="ghost" fullWidth disabled />
  ) : (
    <Button
      label="Arkadaş ekle"
      icon="person-add-outline"
      fullWidth
      loading={sendRequest.isPending}
      onPress={handleAdd}
    />
  );

  return (
    <Screen scroll padded>
      <View style={styles.topBar}>
        {backButton}
        <Text style={styles.topTitle} numberOfLines={1}>
          {profile.displayName}
        </Text>
        <View style={styles.topSpacer} />
      </View>

      <ProfileHeader profile={profile}>
        <View style={styles.actions}>
          {friendAction}
          <Button
            label="Bölgelerini haritada gör"
            icon="map-outline"
            variant="ghost"
            fullWidth
            onPress={handleOpenMap}
          />
        </View>
      </ProfileHeader>

      <Card padding="lg" style={styles.card}>
        <LevelProgress
          level={profile.stats.level}
          totalXp={profile.stats.totalXp}
          xpToNextLevel={profile.stats.xpToNextLevel ?? null}
        />
      </Card>

      <Divider label="Bölge özeti" gap={spacing.lg} />

      {summary.isLoading ? (
        <Loading fill={false} size="small" label="Bölgeler yükleniyor…" />
      ) : (
        <View style={styles.territoryGrid}>
          <StatTile
            label="Sahip olunan bölge"
            value={formatNumber(territory?.ownedCells ?? profile.stats.ownedCells)}
            icon="grid-outline"
            tone="primary"
            style={styles.territoryTile}
          />
          <StatTile
            label="Toplam alan"
            value={formatArea(territory?.ownedAreaM2 ?? profile.stats.ownedAreaM2)}
            icon="map-outline"
            tone="primary"
            style={styles.territoryTile}
          />
          <StatTile
            label="Global sıra"
            value={territory?.globalRank ? `#${formatNumber(territory.globalRank)}` : '—'}
            icon="trophy-outline"
            tone="warning"
            style={styles.territoryTile}
          />
          <StatTile
            label="Şehir sırası"
            value={territory?.cityRank ? `#${formatNumber(territory.cityRank)}` : '—'}
            icon="business-outline"
            tone="info"
            style={styles.territoryTile}
          />
        </View>
      )}

      <Divider label="İstatistikler" gap={spacing.lg} />

      <StatGrid stats={profile.stats} />

      <Pressable
        onPress={handleOpenMap}
        accessibilityRole="button"
        accessibilityLabel="Bölgelerini haritada gör"
        style={({ pressed }) => [
          styles.mapLink,
          { borderColor: withAlpha(ownerColor, 0.35) },
          pressed ? styles.pressed : null,
        ]}
      >
        <Ionicons name="map" size={18} color={ownerColor} />
        <Text style={[styles.mapLinkLabel, { color: ownerColor }]}>
          Bölgelerini haritada gör
        </Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  topTitle: {
    ...typography.subtitle,
    color: colors.text,
    flex: 1,
    textAlign: 'center',
  },
  topSpacer: {
    width: 38,
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  pressed: {
    opacity: 0.7,
  },
  actions: {
    gap: spacing.sm,
  },
  card: {
    marginTop: spacing.md,
  },
  territoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  territoryTile: {
    flexGrow: 1,
    flexBasis: '46%',
  },
  mapLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  mapLinkLabel: {
    ...typography.bodyStrong,
    flex: 1,
  },
});
