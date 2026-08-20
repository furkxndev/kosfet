import { Ionicons } from '@expo/vector-icons';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItemInfo,
} from 'react-native';

import { AddFriendSheet } from '@/src/components/friends/AddFriendSheet';
import { FriendRequestRow } from '@/src/components/friends/FriendRequestRow';
import { FriendRow } from '@/src/components/friends/FriendRow';
import {
  Divider,
  EmptyState,
  Screen,
  SegmentedControl,
  SkeletonRow,
  type SegmentedControlOption,
} from '@/src/components/ui';
import {
  useFriendRequests,
  useFriends,
  useRemoveFriend,
  useRespondFriendRequest,
} from '@/src/hooks/useFriends';
import { colors, radius, spacing } from '@/src/theme';
import type { Friend, FriendRequest } from '@/src/types/friend';

type FriendsTab = 'friends' | 'requests';

type RequestListItem =
  | { kind: 'label'; key: string; label: string }
  | { kind: 'request'; key: string; request: FriendRequest };

const TAB_OPTIONS: SegmentedControlOption<FriendsTab>[] = [
  { value: 'friends', label: 'Arkadaşlarım', icon: 'people-outline' },
  { value: 'requests', label: 'İstekler', icon: 'mail-outline' },
];

const SKELETON_KEYS = ['s1', 's2', 's3', 's4', 's5'];

export default function FriendsScreen() {
  const [tab, setTab] = useState<FriendsTab>('friends');
  const [sheetVisible, setSheetVisible] = useState(false);

  const tabBarHeight = useBottomTabBarHeight();
  const bottomInset = Platform.OS === 'ios' ? tabBarHeight : 0;

  const friends = useFriends();
  const incoming = useFriendRequests('incoming');
  const outgoing = useFriendRequests('outgoing');

  const removeFriend = useRemoveFriend();
  const respond = useRespondFriendRequest();

  const isRefreshing =
    tab === 'friends'
      ? friends.isRefetching
      : incoming.isRefetching || outgoing.isRefetching;

  const handleRefresh = useCallback(() => {
    if (tab === 'friends') {
      void friends.refetch();
      return;
    }
    void incoming.refetch();
    void outgoing.refetch();
  }, [friends, incoming, outgoing, tab]);

  const handleRemove = useCallback(
    (friend: Friend) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      removeFriend.mutate(friend.userId);
    },
    [removeFriend],
  );

  const handleAccept = useCallback(
    (request: FriendRequest) => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      respond.mutate({ requestId: request.id, action: 'accept' });
    },
    [respond],
  );

  const handleDecline = useCallback(
    (request: FriendRequest) => {
      respond.mutate({ requestId: request.id, action: 'decline' });
    },
    [respond],
  );

  const handleCancel = useCallback(
    (request: FriendRequest) => {
      removeFriend.mutate(request.userId);
    },
    [removeFriend],
  );

  const requestItems = useMemo<RequestListItem[]>(() => {
    const items: RequestListItem[] = [];
    const incomingList = incoming.data ?? [];
    const outgoingList = outgoing.data ?? [];

    if (incomingList.length > 0) {
      items.push({ kind: 'label', key: 'label-incoming', label: 'Gelen istekler' });
      incomingList.forEach((request) =>
        items.push({ kind: 'request', key: `in-${request.id}`, request }),
      );
    }
    if (outgoingList.length > 0) {
      items.push({ kind: 'label', key: 'label-outgoing', label: 'Gönderilen istekler' });
      outgoingList.forEach((request) =>
        items.push({ kind: 'request', key: `out-${request.id}`, request }),
      );
    }
    return items;
  }, [incoming.data, outgoing.data]);

  const pendingUserIds = useMemo(
    () => (outgoing.data ?? []).map((request) => request.userId),
    [outgoing.data],
  );
  const friendIds = useMemo(
    () => (friends.data ?? []).map((friend) => friend.userId),
    [friends.data],
  );

  const skeletons = (
    <View style={styles.skeletons}>
      {SKELETON_KEYS.map((key) => (
        <SkeletonRow key={key} trailing />
      ))}
    </View>
  );

  const renderFriend = useCallback(
    ({ item }: ListRenderItemInfo<Friend>) => (
      <FriendRow friend={item} onRemove={handleRemove} />
    ),
    [handleRemove],
  );

  const renderRequest = useCallback(
    ({ item }: ListRenderItemInfo<RequestListItem>) => {
      if (item.kind === 'label') {
        return <Divider label={item.label} gap={spacing.md} />;
      }
      return (
        <FriendRequestRow
          request={item.request}
          pending={respond.isPending || removeFriend.isPending}
          onAccept={handleAccept}
          onDecline={handleDecline}
          onCancel={handleCancel}
        />
      );
    },
    [handleAccept, handleCancel, handleDecline, removeFriend.isPending, respond.isPending],
  );

  const headerRight = (
    <Pressable
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        setSheetVisible(true);
      }}
      accessibilityRole="button"
      accessibilityLabel="Arkadaş ekle"
      style={({ pressed }) => [styles.addButton, pressed ? styles.pressed : null]}
    >
      <Ionicons name="add" size={22} color={colors.primary} />
    </Pressable>
  );

  const refreshControl = (
    <RefreshControl
      refreshing={isRefreshing}
      onRefresh={handleRefresh}
      tintColor={colors.primary}
      colors={[colors.primary]}
      progressBackgroundColor={colors.surface}
    />
  );

  const listPadding = { paddingBottom: spacing.xxxl + bottomInset };

  return (
    <Screen title="Arkadaşlar" headerRight={headerRight} padded={false}>
      <View style={styles.switcher}>
        <SegmentedControl<FriendsTab>
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Arkadaş sekmeleri"
        />
      </View>

      {tab === 'friends' ? (
        <FlatList
          data={friends.data ?? []}
          keyExtractor={(item) => item.userId}
          renderItem={renderFriend}
          contentContainerStyle={[styles.content, listPadding]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          ListEmptyComponent={
            friends.isLoading ? (
              skeletons
            ) : friends.isError ? (
              <EmptyState
                icon="cloud-offline-outline"
                tone="danger"
                title="Arkadaşlar yüklenemedi"
                description="Bağlantını kontrol edip tekrar dene."
                actionLabel="Tekrar dene"
                actionIcon="refresh"
                onAction={() => void friends.refetch()}
              />
            ) : (
              <EmptyState
                icon="people-outline"
                title="Henüz arkadaşın yok."
                description="Rakiplerini ekle ve bölgelerini gör."
                actionLabel="Arkadaş ekle"
                actionIcon="person-add-outline"
                actionVariant="primary"
                onAction={() => setSheetVisible(true)}
              />
            )
          }
        />
      ) : (
        <FlatList
          data={requestItems}
          keyExtractor={(item) => item.key}
          renderItem={renderRequest}
          contentContainerStyle={[styles.content, listPadding]}
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
          ListEmptyComponent={
            incoming.isLoading || outgoing.isLoading ? (
              skeletons
            ) : (
              <EmptyState
                icon="mail-outline"
                tone="neutral"
                title="Bekleyen istek yok"
                description="Gelen ve gönderilen arkadaşlık istekleri burada görünür."
                actionLabel="Arkadaş ara"
                actionIcon="search"
                onAction={() => setSheetVisible(true)}
              />
            )
          }
        />
      )}

      <AddFriendSheet
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        existingFriendIds={friendIds}
        pendingUserIds={pendingUserIds}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  switcher: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  content: {
    paddingHorizontal: spacing.lg,
    flexGrow: 1,
  },
  skeletons: {
    paddingTop: spacing.md,
  },
  addButton: {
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
});
