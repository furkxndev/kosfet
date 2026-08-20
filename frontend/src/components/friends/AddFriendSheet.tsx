import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';

import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  Loading,
  Sheet,
  TextField,
} from '@/src/components/ui';
import { useSendFriendRequest } from '@/src/hooks/useFriends';
import { useUserSearch } from '@/src/hooks/useProfile';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { UserProfile } from '@/src/types/user';
import { colorForUser } from '@/src/utils/color';
import { formatUsername } from '@/src/utils/format';

export interface AddFriendSheetProps {
  visible: boolean;
  onClose: () => void;
  /** User ids already in the friend list — rendered as "Arkadaşsınız". */
  existingFriendIds?: readonly string[];
  /** User ids with a pending outgoing request. */
  pendingUserIds?: readonly string[];
  testID?: string;
}

const DEBOUNCE_MS = 350;
const MIN_QUERY_LENGTH = 2;

export function AddFriendSheet({
  visible,
  onClose,
  existingFriendIds,
  pendingUserIds,
  testID,
}: AddFriendSheetProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sentIds, setSentIds] = useState<string[]>([]);

  const sendRequest = useSendFriendRequest();
  const search = useUserSearch(debouncedQuery);

  // Reset the sheet every time it is reopened.
  useEffect(() => {
    if (!visible) {
      setQuery('');
      setDebouncedQuery('');
      setSentIds([]);
    }
  }, [visible]);

  useEffect(() => {
    const handle = setTimeout(
      () => setDebouncedQuery(query.trim()),
      DEBOUNCE_MS,
    );
    return () => clearTimeout(handle);
  }, [query]);

  const friendIds = useMemo(
    () => new Set(existingFriendIds ?? []),
    [existingFriendIds],
  );
  const pendingIds = useMemo(
    () => new Set([...(pendingUserIds ?? []), ...sentIds]),
    [pendingUserIds, sentIds],
  );

  const handleAdd = useCallback(
    (user: UserProfile) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setSentIds((prev) =>
        prev.includes(user.id) ? prev : [...prev, user.id],
      );
      sendRequest.mutate(
        { userId: user.id },
        {
          onError: () => {
            setSentIds((prev) => prev.filter((id) => id !== user.id));
          },
        },
      );
    },
    [sendRequest],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<UserProfile>) => {
      const isFriend = friendIds.has(item.id);
      const isPending = pendingIds.has(item.id);

      return (
        <View style={styles.resultRow}>
          <Avatar
            name={item.displayName}
            username={item.username}
            avatarUrl={item.avatarUrl}
            color={colorForUser(item.id, item.color)}
            userId={item.id}
            size="md"
            ring
          />
          <View style={styles.resultTexts}>
            <Text style={styles.displayName} numberOfLines={1}>
              {item.displayName}
            </Text>
            <Text style={styles.username} numberOfLines={1}>
              {formatUsername(item.username)}
              {item.city ? ` · ${item.city}` : ''}
            </Text>
          </View>

          {isFriend ? (
            <Badge
              label="Arkadaşsınız"
              tone="primary"
              size="sm"
              icon="people"
            />
          ) : isPending ? (
            <Badge label="Gönderildi" tone="info" size="sm" icon="checkmark" />
          ) : (
            <Button
              // Button's base style pins `alignSelf: 'flex-start'`, which beats
              // this row's `alignItems: 'center'` and shunts the button to the
              // top of the row.
              style={styles.rowAction}
              label="Ekle"
              size="sm"
              icon="person-add-outline"
              onPress={() => handleAdd(item)}
            />
          )}
        </View>
      );
    },
    [friendIds, handleAdd, pendingIds],
  );

  const results = search.data ?? [];
  const isTyping = query.trim() !== debouncedQuery;
  const isSearching =
    debouncedQuery.length >= MIN_QUERY_LENGTH && (search.isLoading || isTyping);

  let body: React.ReactNode;
  if (debouncedQuery.length < MIN_QUERY_LENGTH) {
    body = (
      <EmptyState
        compact
        icon="search"
        tone="neutral"
        title="Rakip ara"
        description="Kullanıcı adı veya isim yazarak arkadaşlarını bul."
      />
    );
  } else if (isSearching) {
    body = <Loading fill={false} label="Aranıyor…" size="small" />;
  } else if (search.isError) {
    body = (
      <EmptyState
        compact
        icon="cloud-offline-outline"
        tone="danger"
        title="Arama yapılamadı"
        description="Bağlantını kontrol edip tekrar dene."
      />
    );
  } else if (results.length === 0) {
    body = (
      <EmptyState
        compact
        icon="person-outline"
        tone="neutral"
        title="Kullanıcı bulunamadı"
        description={`"${debouncedQuery}" ile eşleşen bir oyuncu yok.`}
      />
    );
  } else {
    body = (
      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={Separator}
      />
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Arkadaş ekle"
      subtitle="Kullanıcı adıyla ara ve istek gönder."
      testID={testID}
    >
      <TextField
        label="Ara"
        placeholder="ör. ahmet"
        value={query}
        onChangeText={setQuery}
        leftIcon="search"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        rightAccessory={
          query.length > 0 ? (
            <Ionicons
              name="close-circle"
              size={18}
              color={colors.textFaint}
              onPress={() => setQuery('')}
            />
          ) : null
        }
      />
      <View style={styles.body}>{body}</View>
    </Sheet>
  );
}

function Separator() {
  return <View style={styles.separator} />;
}

export default AddFriendSheet;

const styles = StyleSheet.create({
  body: {
    minHeight: 220,
    maxHeight: 380,
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  rowAction: {
    alignSelf: 'center',
  },
  resultTexts: {
    flex: 1,
    gap: 3,
  },
  displayName: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  username: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textFaint,
  },
});
