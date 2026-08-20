import { Ionicons } from '@expo/vector-icons';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';

import { TerritoryMap } from '@/src/components/map/TerritoryMap';
import { LevelProgress } from '@/src/components/profile/LevelProgress';
import { ProfileHeader } from '@/src/components/profile/ProfileHeader';
import { RunHistoryItem } from '@/src/components/profile/RunHistoryItem';
import { StatGrid } from '@/src/components/profile/StatGrid';
import {
  Button,
  Card,
  Divider,
  EmptyState,
  Loading,
  Screen,
  Sheet,
  SkeletonRow,
  TextField,
} from '@/src/components/ui';
import { useLogoutMutation } from '@/src/hooks/useAuth';
import { useDeleteAccount, useMe, useUpdateProfile } from '@/src/hooks/useProfile';
import { useRunHistory } from '@/src/hooks/useRuns';
import { useTerritories, useTerritorySummary } from '@/src/hooks/useTerritories';
import { extractApiError } from '@/src/services/api/client';
import { colors, radius, spacing, territoryColors, typography, withAlpha } from '@/src/theme';
import type { RunListItem } from '@/src/types/run';
import type { UserProfile } from '@/src/types/user';
import { colorForUser } from '@/src/utils/color';
import { boundingBoxToRegion, expandBoundingBox } from '@/src/utils/geo';
import { formatArea, formatNumber } from '@/src/utils/format';

const SKELETON_KEYS = ['s1', 's2', 's3'];

const MAX_BIO_LENGTH = 280;

export default function ProfileScreen() {
  const [editVisible, setEditVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);

  const tabBarHeight = useBottomTabBarHeight();
  const bottomInset = Platform.OS === 'ios' ? tabBarHeight : 0;

  const me = useMe();
  const summary = useTerritorySummary();
  const history = useRunHistory({ limit: 20 });
  const logoutMutation = useLogoutMutation();

  const profile = me.data;

  const handleRefresh = useCallback(() => {
    void me.refetch();
    void summary.refetch();
    history.refetch();
  }, [history, me, summary]);

  const handleLogout = useCallback(() => {
    Alert.alert(
      'Çıkış yap',
      'Oturumunu kapatmak istediğine emin misin?',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Çıkış yap',
          style: 'destructive',
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            void logoutMutation.logout().then(() => {
              router.replace('/');
            });
          },
        },
      ],
      { cancelable: true },
    );
  }, [logoutMutation]);

  const renderRun = useCallback(
    ({ item }: ListRenderItemInfo<RunListItem>) => <RunHistoryItem run={item} />,
    [],
  );

  // The summary carries the bounding box of everything this player owns, so the
  // mini map can frame their whole territory without the user having to pan for
  // it. Declared above the early returns so the hook order never changes.
  const territoryBbox = summary.data?.bbox ?? null;
  const miniMap = useTerritories(territoryBbox, {
    ownerId: profile?.id,
    limit: 400,
    enabled: Boolean(territoryBbox && profile?.id),
  });

  if (me.isLoading && !profile) {
    return (
      <Screen title="Profil">
        <Loading label="Profil yükleniyor…" />
      </Screen>
    );
  }

  if (!profile) {
    return (
      <Screen title="Profil">
        <EmptyState
          icon="cloud-offline-outline"
          tone="danger"
          title="Profil yüklenemedi"
          description="Bağlantını kontrol edip tekrar dene."
          actionLabel="Tekrar dene"
          actionIcon="refresh"
          onAction={() => void me.refetch()}
        />
      </Screen>
    );
  }

  const ownerColor = colorForUser(profile.id, profile.color);
  const territory = summary.data;

  const miniMapRegion = territoryBbox
    ? boundingBoxToRegion(expandBoundingBox(territoryBbox, 1.4))
    : null;
  const showMiniMap = Boolean(miniMapRegion) && miniMap.cells.length > 0;

  const header = (
    <View style={styles.headerBlock}>
      <ProfileHeader profile={profile} />

      <Card padding="lg">
        <LevelProgress
          level={profile.stats.level}
          totalXp={profile.stats.totalXp}
          xpToNextLevel={profile.stats.xpToNextLevel ?? null}
        />
      </Card>

      <StatGrid stats={profile.stats} />

      {showMiniMap ? (
        <Card
          onPress={() => router.push({ pathname: '/(tabs)', params: { ownerId: profile.id } })}
          accessibilityLabel="Bölgelerini haritada gör"
          padding="none"
        >
          <View style={styles.miniMap} pointerEvents="none">
            <TerritoryMap
              cells={miniMap.cells}
              initialRegion={miniMapRegion ?? undefined}
              followUser={false}
              showsUserLocation={false}
              style={StyleSheet.absoluteFill}
            />
          </View>
          <View style={styles.miniMapFooter}>
            <Ionicons name="map" size={16} color={ownerColor} />
            <Text style={styles.mapSubtitle} numberOfLines={1}>
              {`${formatNumber(territory?.ownedCells ?? 0)} bölge · ${formatArea(
                territory?.ownedAreaM2 ?? 0,
              )}`}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </View>
        </Card>
      ) : (
      <Card
        onPress={() => router.push('/(tabs)')}
        accessibilityLabel="Bölgelerini haritada gör"
        padding="lg"
      >
        <View style={styles.mapCard}>
          <View style={[styles.mapIcon, { borderColor: withAlpha(ownerColor, 0.35) }]}>
            <Ionicons name="map" size={22} color={ownerColor} />
          </View>
          <View style={styles.mapTexts}>
            <Text style={styles.mapTitle}>Bölgelerini haritada gör</Text>
            <Text style={styles.mapSubtitle} numberOfLines={1}>
              {territory
                ? `${formatNumber(territory.ownedCells)} bölge · ${formatArea(
                    territory.ownedAreaM2,
                  )}`
                : `${formatNumber(profile.stats.ownedCells)} bölge · ${formatArea(
                    profile.stats.ownedAreaM2,
                  )}`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
        </View>
      </Card>
      )}

      <Divider label="Son koşular" gap={spacing.sm} />
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      {history.isFetchingNextPage ? <Loading fill={false} size="small" /> : null}
      <Button
        label="Profili düzenle"
        icon="create-outline"
        variant="secondary"
        fullWidth
        onPress={() => setEditVisible(true)}
      />
      <Button
        label="Çıkış yap"
        icon="log-out-outline"
        variant="danger"
        fullWidth
        loading={logoutMutation.isPending}
        onPress={handleLogout}
      />
      <Button
        label="Hesabı sil"
        icon="trash-outline"
        variant="ghost"
        fullWidth
        onPress={() => setDeleteVisible(true)}
      />
    </View>
  );

  return (
    <Screen title="Profil" padded={false}>
      <FlatList
        data={history.runs}
        keyExtractor={(item) => item.id}
        renderItem={renderRun}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        ListEmptyComponent={
          history.isLoading ? (
            <View>
              {SKELETON_KEYS.map((key) => (
                <SkeletonRow key={key} trailing />
              ))}
            </View>
          ) : (
            <EmptyState
              compact
              icon="walk-outline"
              title="Henüz koşun yok"
              description="İlk koşunu başlat ve ilk bölgeni fethet."
              actionLabel="Haritaya git"
              actionIcon="map-outline"
              onAction={() => router.push('/(tabs)')}
            />
          )
        }
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xxxl + bottomInset }]}
        showsVerticalScrollIndicator={false}
        onEndReachedThreshold={0.4}
        onEndReached={history.fetchNextPage}
        refreshControl={
          <RefreshControl
            refreshing={me.isRefetching || history.isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.surface}
          />
        }
      />

      <ProfileEditSheet
        visible={editVisible}
        profile={profile}
        onClose={() => setEditVisible(false)}
      />

      <DeleteAccountSheet
        visible={deleteVisible}
        onClose={() => setDeleteVisible(false)}
      />
    </Screen>
  );
}

interface ProfileEditSheetProps {
  visible: boolean;
  profile: UserProfile;
  onClose: () => void;
}

function ProfileEditSheet({ visible, profile, onClose }: ProfileEditSheetProps) {
  const updateProfile = useUpdateProfile();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [city, setCity] = useState(profile.city ?? '');
  const [bio, setBio] = useState(profile.bio ?? '');
  const [color, setColor] = useState(colorForUser(profile.id, profile.color));
  const [error, setError] = useState<string | null>(null);

  // Re-seed the form each time the sheet opens.
  useEffect(() => {
    if (!visible) return;
    setDisplayName(profile.displayName);
    setCity(profile.city ?? '');
    setBio(profile.bio ?? '');
    setColor(colorForUser(profile.id, profile.color));
    setError(null);
  }, [profile, visible]);

  const handleSave = useCallback(() => {
    const trimmedName = displayName.trim();
    if (trimmedName.length < 2) {
      setError('Görünen ad en az 2 karakter olmalı.');
      return;
    }
    setError(null);
    updateProfile.mutate(
      {
        displayName: trimmedName,
        city: city.trim().length > 0 ? city.trim() : null,
        bio: bio.trim().length > 0 ? bio.trim() : null,
        color,
      },
      {
        onSuccess: () => {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onClose();
        },
        onError: () => setError('Profil güncellenemedi. Lütfen tekrar dene.'),
      },
    );
  }, [bio, city, color, displayName, onClose, updateProfile]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Profili düzenle"
      subtitle="Haritada nasıl görüneceğini belirle."
      scroll
      footer={
        <Button
          label="Kaydet"
          fullWidth
          loading={updateProfile.isPending}
          onPress={handleSave}
        />
      }
    >
      <TextField
        label="Görünen ad"
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Görünen adın"
        maxLength={64}
        error={error}
      />
      <TextField
        label="Şehir"
        value={city}
        onChangeText={setCity}
        placeholder="ör. İstanbul"
        leftIcon="location-outline"
        maxLength={120}
      />
      <TextField
        label="Hakkında"
        value={bio}
        onChangeText={setBio}
        placeholder="Kendini kısaca anlat"
        multiline
        numberOfLines={3}
        maxLength={MAX_BIO_LENGTH}
        helper={`${bio.length}/${MAX_BIO_LENGTH}`}
      />

      <View style={styles.colorSection}>
        <Text style={styles.colorLabel}>BÖLGE RENGİ</Text>
        <View style={styles.swatches}>
          {territoryColors.map((option) => {
            const selected = option.toUpperCase() === color.toUpperCase();
            return (
              <Pressable
                key={option}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setColor(option);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`Renk ${option}`}
                style={[
                  styles.swatch,
                  { backgroundColor: withAlpha(option, 0.9) },
                  selected ? styles.swatchSelected : null,
                ]}
              >
                {selected ? (
                  <Ionicons name="checkmark" size={16} color={colors.textInverse} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Sheet>
  );
}

interface DeleteAccountSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Everything the account takes with it, spelled out before the user commits. */
const DELETION_LOSSES = [
  'Tüm koşu geçmişin ve istatistiklerin',
  'Haritada fethettiğin bütün bölgeler',
  'Arkadaşlıkların ve sıralamadaki yerin',
] as const;

/**
 * Permanent account deletion.
 *
 * Two locks stand between a stray tap and an erased account: the current
 * password, which the server re-checks, and a final destructive confirmation.
 * There is no undo and no grace period, so the copy says so plainly rather
 * than softening it.
 */
function DeleteAccountSheet({ visible, onClose }: DeleteAccountSheetProps) {
  const deleteAccount = useDeleteAccount();

  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setPassword('');
      setError(null);
      deleteAccount.reset();
    }
    // `deleteAccount` is a stable mutation object; re-running on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const submit = useCallback(() => {
    deleteAccount.mutate(password, {
      onSuccess: () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onClose();
        router.replace('/');
      },
      onError: (cause) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        const { statusCode } = extractApiError(cause);
        setError(
          statusCode === 401
            ? 'Şifre hatalı.'
            : 'Hesap silinemedi. Lütfen tekrar dene.',
        );
      },
    });
  }, [deleteAccount, onClose, password]);

  const handleDelete = useCallback(() => {
    if (password.length === 0) {
      setError('Devam etmek için şifreni gir.');
      return;
    }
    setError(null);

    Alert.alert(
      'Hesabı kalıcı olarak sil',
      'Bu işlem geri alınamaz. Koşuların, bölgelerin ve tüm verilerin silinecek.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Kalıcı olarak sil', style: 'destructive', onPress: submit },
      ],
      { cancelable: true },
    );
  }, [password, submit]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Hesabı sil"
      subtitle="Bu işlem geri alınamaz."
      scroll
      footer={
        <Button
          label="Hesabımı kalıcı olarak sil"
          variant="danger"
          fullWidth
          loading={deleteAccount.isPending}
          onPress={handleDelete}
        />
      }
    >
      <Card style={styles.deleteWarning}>
        <View style={styles.deleteWarningHeader}>
          <Ionicons name="warning-outline" size={20} color={colors.danger} />
          <Text style={styles.deleteWarningTitle}>Silinecek veriler</Text>
        </View>
        {DELETION_LOSSES.map((item) => (
          <View key={item} style={styles.deleteBullet}>
            <Ionicons name="close-circle" size={16} color={colors.danger} />
            <Text style={styles.deleteBulletText}>{item}</Text>
          </View>
        ))}
        <Text style={styles.deleteNote}>
          Fethettiğin bölgeler sahipsiz kalır ve başka koşucular tarafından yeniden
          alınabilir. Aynı e-posta ile yeniden kayıt olabilirsin, ancak eski verilerin
          geri gelmez.
        </Text>
      </Card>

      <TextField
        label="Şifren"
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          if (error !== null) setError(null);
        }}
        placeholder="Mevcut şifren"
        leftIcon="lock-closed-outline"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        maxLength={72}
        error={error}
        helper="Hesabın sana ait olduğunu doğrulamak için gerekli."
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
    flexGrow: 1,
  },
  deleteWarning: {
    gap: spacing.sm,
    borderColor: withAlpha(colors.danger, 0.35),
    backgroundColor: withAlpha(colors.danger, 0.08),
  },
  deleteWarningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  deleteWarningTitle: {
    ...typography.bodyStrong,
    color: colors.danger,
  },
  deleteBullet: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  deleteBulletText: {
    ...typography.body,
    color: colors.textMuted,
    flex: 1,
  },
  deleteNote: {
    ...typography.caption,
    color: colors.textFaint,
    marginTop: spacing.xs,
  },
  headerBlock: {
    gap: spacing.lg,
    paddingBottom: spacing.sm,
  },
  miniMap: {
    height: 168,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceAlt,
  },
  miniMapFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  mapCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  mapIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: colors.surfaceAlt,
  },
  mapTexts: {
    flex: 1,
    gap: 2,
  },
  mapTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  mapSubtitle: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textMuted,
  },
  footer: {
    gap: spacing.md,
    paddingTop: spacing.xl,
  },
  colorSection: {
    gap: spacing.sm,
  },
  colorLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.transparent,
  },
  swatchSelected: {
    borderColor: colors.text,
  },
});
