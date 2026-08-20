import React, { useCallback } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { router } from 'expo-router';

import { Avatar, Badge, Button } from '@/src/components/ui';
import { colors, radius, spacing, typography } from '@/src/theme';
import type { FriendRequest } from '@/src/types/friend';
import { colorForUser } from '@/src/utils/color';
import { formatRelativeTime, formatUsername } from '@/src/utils/format';

export interface FriendRequestRowProps {
  request: FriendRequest;
  /** Incoming: accept the request. */
  onAccept?: (request: FriendRequest) => void;
  /** Incoming: decline the request. */
  onDecline?: (request: FriendRequest) => void;
  /** Outgoing: withdraw the request. */
  onCancel?: (request: FriendRequest) => void;
  /** Disables the action buttons while a mutation is in flight. */
  pending?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function FriendRequestRow({
  request,
  onAccept,
  onDecline,
  onCancel,
  pending = false,
  style,
  testID,
}: FriendRequestRowProps) {
  const isIncoming = request.direction === 'incoming';
  const ownerColor = colorForUser(request.userId, request.color);

  const handleOpenProfile = useCallback(() => {
    router.push({ pathname: '/user/[id]', params: { id: request.userId } });
  }, [request.userId]);

  return (
    <View testID={testID} style={[styles.row, style]}>
      <Pressable
        onPress={handleOpenProfile}
        accessibilityRole="button"
        accessibilityLabel={`${request.displayName} profilini aç`}
        style={({ pressed }) => [
          styles.identity,
          pressed ? styles.pressed : null,
        ]}
      >
        <Avatar
          name={request.displayName}
          username={request.username}
          avatarUrl={request.avatarUrl}
          color={ownerColor}
          userId={request.userId}
          size="md"
          ring
        />
        <View style={styles.texts}>
          <Text style={styles.displayName} numberOfLines={1}>
            {request.displayName}
          </Text>
          <Text style={styles.username} numberOfLines={1}>
            {formatUsername(request.username)} ·{' '}
            {formatRelativeTime(request.createdAt)}
          </Text>
        </View>
      </Pressable>

      {isIncoming ? (
        <View style={styles.actions}>
          <Button
            style={styles.action}
            label="Kabul et"
            size="sm"
            variant="primary"
            disabled={pending}
            onPress={() => onAccept?.(request)}
          />
          <Button
            style={styles.action}
            label="Reddet"
            size="sm"
            variant="ghost"
            disabled={pending}
            onPress={() => onDecline?.(request)}
          />
        </View>
      ) : (
        <View style={styles.actions}>
          <Badge
            label="İstek gönderildi"
            tone="info"
            size="sm"
            icon="paper-plane-outline"
          />
          <Button
            style={styles.action}
            label="Geri al"
            size="sm"
            variant="ghost"
            disabled={pending}
            onPress={() => onCancel?.(request)}
          />
        </View>
      )}
    </View>
  );
}

export default FriendRequestRow;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
  },
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.65,
  },
  texts: {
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
  actions: {
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  /**
   * Button hard-codes `alignSelf: 'flex-start'`, which overrides the column's
   * `alignItems: 'flex-end'` and leaves buttons of different widths ragged on
   * the left instead of flush right.
   */
  action: {
    alignSelf: 'flex-end',
  },
});
