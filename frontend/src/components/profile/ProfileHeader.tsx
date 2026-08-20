import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Avatar, Badge, type BadgeTone } from '@/src/components/ui';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { UserProfile } from '@/src/types/user';
import { colorForUser } from '@/src/utils/color';
import { formatUsername } from '@/src/utils/format';

export interface ProfileHeaderProps {
  profile: UserProfile;
  /** Extra node rendered under the bio (e.g. an "Arkadaş ekle" button). */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Green ≥ 80, sarı ≥ 50, kırmızı altında. */
export function trustTone(trustScore: number): BadgeTone {
  if (trustScore >= 80) return 'primary';
  if (trustScore >= 50) return 'warning';
  return 'danger';
}

export function ProfileHeader({ profile, children, style, testID }: ProfileHeaderProps) {
  const ownerColor = colorForUser(profile.id, profile.color);
  const tone = trustTone(profile.trustScore);

  return (
    <View testID={testID} style={[styles.container, style]}>
      <Avatar
        name={profile.displayName}
        username={profile.username}
        avatarUrl={profile.avatarUrl}
        color={ownerColor}
        userId={profile.id}
        size="xl"
        ring
      />

      <View style={styles.identity}>
        <Text style={styles.displayName} numberOfLines={1}>
          {profile.displayName}
        </Text>
        <Text style={styles.username} numberOfLines={1}>
          {formatUsername(profile.username)}
        </Text>
      </View>

      <View style={styles.chips}>
        {profile.city ? (
          <View style={[styles.cityChip, { borderColor: withAlpha(ownerColor, 0.35) }]}>
            <Ionicons name="location-outline" size={13} color={ownerColor} />
            <Text style={[styles.cityLabel, { color: ownerColor }]} numberOfLines={1}>
              {profile.city}
            </Text>
          </View>
        ) : null}
        <Badge
          label={`Güven puanı ${profile.trustScore}`}
          tone={tone}
          size="md"
          icon="shield-checkmark-outline"
        />
      </View>

      {profile.bio ? (
        <Text style={styles.bio} numberOfLines={4}>
          {profile.bio}
        </Text>
      ) : null}

      {children ? <View style={styles.children}>{children}</View> : null}
    </View>
  );
}

export default ProfileHeader;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.lg,
  },
  identity: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  displayName: {
    ...typography.title,
    color: colors.text,
    textAlign: 'center',
  },
  username: {
    ...typography.body,
    color: colors.textMuted,
  },
  chips: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  cityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: colors.surface,
  },
  cityLabel: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '700',
  },
  bio: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 320,
  },
  children: {
    alignSelf: 'stretch',
    paddingTop: spacing.xs,
  },
});
