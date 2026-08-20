import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CellDetailSheet } from '@/src/components/map/CellDetailSheet';
import { MapControls } from '@/src/components/map/MapControls';
import { MapLegend } from '@/src/components/map/MapLegend';
import { TerritoryMap, type TerritoryMapHandle } from '@/src/components/map/TerritoryMap';
import { Avatar, Button, Card, SegmentedControl, StatTile } from '@/src/components/ui';
import type { SegmentedControlOption } from '@/src/components/ui';
import { useCurrentUser } from '@/src/hooks/useAuth';
import { useLocationPermission } from '@/src/hooks/useLocationPermission';
import { DEFAULT_REGION, useMapRegion } from '@/src/hooks/useMapRegion';
import { useActiveRun } from '@/src/hooks/useRuns';
import { useRecentCaptures, useTerritories, useTerritorySummary } from '@/src/hooks/useTerritories';
import * as locationService from '@/src/services/location/locationService';
import { useMapStore } from '@/src/store/mapStore';
import { colors, elevation, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { ActivityType } from '@/src/types/run';
import type { TerritoryCapture, TerritoryCell } from '@/src/types/territory';
import { colorForUser } from '@/src/utils/color';
import { formatArea, formatNumber, formatUsername } from '@/src/utils/format';
import type { MapRegion } from '@/src/utils/geo';

/** Camera zoom used when recentring on the runner. */
const LOCATE_DELTA = 0.008;
/** Height of the tab bar the (tabs) layout floats over the scene on iOS. */
const IOS_TAB_BAR_HEIGHT = 56;
const MAX_CAPTURE_CHIPS = 12;

const ACTIVITY_OPTIONS: SegmentedControlOption<ActivityType>[] = [
  { value: 'RUN', label: 'Koşu', icon: 'fitness' },
  { value: 'WALK', label: 'Yürüyüş', icon: 'walk' },
];

interface CaptureChipData {
  key: string;
  fromLabel: string;
  fromColor: string;
  toLabel: string;
  toColor: string;
  toUserId: string;
  cells: number;
}

/** Collapse the raw capture feed into "@ali → @veli 3 bölge" chips. */
function toCaptureChips(captures: readonly TerritoryCapture[]): CaptureChipData[] {
  const grouped = new Map<string, CaptureChipData>();

  for (const capture of captures) {
    const key = `${capture.fromUserId ?? 'wild'}->${capture.toUserId}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.cells += 1;
      continue;
    }
    grouped.set(key, {
      key,
      fromLabel: capture.fromUsername ? formatUsername(capture.fromUsername) : 'boş bölge',
      fromColor: capture.fromUserId
        ? colorForUser(capture.fromUserId, capture.fromColor ?? null)
        : colors.textFaint,
      toLabel: formatUsername(capture.toUsername),
      toColor: colorForUser(capture.toUserId, capture.toColor),
      toUserId: capture.toUserId,
      cells: 1,
    });
  }

  return Array.from(grouped.values()).slice(0, MAX_CAPTURE_CHIPS);
}

interface HudPillProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  style?: StyleProp<ViewStyle>;
}

function HudPill({ icon, label, style }: HudPillProps) {
  return (
    <View style={[styles.pill, style]}>
      <Ionicons name={icon} size={13} color={colors.warning} />
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

interface ActiveRunBannerProps {
  onPress: () => void;
}

/** Replaces the start-run FAB while a run is still recording. */
function ActiveRunBanner({ onPress }: ActiveRunBannerProps) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + pulse.value * 0.65,
    transform: [{ scale: 0.85 + pulse.value * 0.35 }],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: 0.25 + pulse.value * 0.35,
  }));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Devam eden koşuya geri dön"
      style={({ pressed }) => [styles.banner, pressed ? styles.bannerPressed : null]}
    >
      <Animated.View style={[styles.bannerGlow, glowStyle]} pointerEvents="none" />
      <Animated.View style={[styles.bannerDot, dotStyle]} />
      <View style={styles.bannerTexts}>
        <Text style={styles.bannerTitle}>Koşu devam ediyor</Text>
        <Text style={styles.bannerSubtitle}>Geri dön ve fethetmeye devam et</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textInverse} />
    </Pressable>
  );
}

export default function MapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const user = useCurrentUser();
  const {
    foreground,
    checked,
    loading: permissionLoading,
    request: requestPermission,
    openSettings,
  } = useLocationPermission();

  const [initialRegion] = useState<MapRegion>(
    () => useMapStore.getState().region ?? DEFAULT_REGION,
  );
  const { bbox, tooZoomedOut, onRegionChangeComplete, centerOn } = useMapRegion(initialRegion);

  const showOnlyMine = useMapStore((s) => s.showOnlyMine);
  const setSelectedCellId = useMapStore((s) => s.setSelectedCell);

  /**
   * `/(tabs)?ownerId=…` is the deep link `user/[id]` emits for
   * "Bölgelerini haritada gör". When present the server returns only that
   * player's hexagons and the map fits itself to them once they arrive.
   */
  const params = useLocalSearchParams<{ ownerId?: string | string[] }>();
  const focusedOwnerId = Array.isArray(params.ownerId) ? params.ownerId[0] : params.ownerId;

  const territories = useTerritories(bbox, {
    enabled: foreground,
    ownerId: focusedOwnerId,
  });
  const summaryQuery = useTerritorySummary();
  const capturesQuery = useRecentCaptures(30);
  const activeRunQuery = useActiveRun();

  const mapRef = useRef<TerritoryMapHandle | null>(null);
  const [activityType, setActivityType] = useState<ActivityType>('RUN');
  const [selectedCell, setSelectedCell] = useState<TerritoryCell | null>(null);
  const [locating, setLocating] = useState(false);

  const permissionAskedRef = useRef(false);
  const centeredRef = useRef(false);

  // Ask for the foreground permission exactly once per mount.
  useEffect(() => {
    if (!checked || foreground || permissionAskedRef.current) return;
    permissionAskedRef.current = true;
    void requestPermission({ includeBackground: false });
  }, [checked, foreground, requestPermission]);

  const recenterOnUser = useCallback(async () => {
    setLocating(true);
    try {
      const position = await locationService.getCurrentPosition();
      if (!position) return;
      const region: MapRegion = {
        latitude: position.lat,
        longitude: position.lng,
        latitudeDelta: LOCATE_DELTA,
        longitudeDelta: LOCATE_DELTA,
      };
      centerOn({ lat: position.lat, lng: position.lng }, {
        latitudeDelta: LOCATE_DELTA,
        longitudeDelta: LOCATE_DELTA,
      });
      mapRef.current?.animateToRegion(region);
    } finally {
      setLocating(false);
    }
  }, [centerOn]);

  // First fix after the permission lands: put the runner in the middle of the map.
  useEffect(() => {
    if (!foreground || centeredRef.current) return;
    centeredRef.current = true;
    void recenterOnUser();
  }, [foreground, recenterOnUser]);

  const visibleCells = useMemo(
    () =>
      showOnlyMine && !focusedOwnerId
        ? territories.cells.filter((cell) => cell.isMine)
        : territories.cells,
    [showOnlyMine, focusedOwnerId, territories.cells],
  );

  const focusedOwnerName = focusedOwnerId ? (territories.cells[0]?.ownerUsername ?? null) : null;

  // Frame the focused player's territory the first time its cells load. Keyed on
  // the id so re-opening the link for a different player re-fits the camera.
  const fittedOwnerRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusedOwnerId || territories.cells.length === 0) return;
    if (fittedOwnerRef.current === focusedOwnerId) return;
    fittedOwnerRef.current = focusedOwnerId;
    mapRef.current?.fitToCoordinates(
      territories.cells.map((cell) => ({
        latitude: cell.centroidLat,
        longitude: cell.centroidLng,
      })),
    );
  }, [focusedOwnerId, territories.cells]);

  const clearOwnerFocus = useCallback(() => {
    fittedOwnerRef.current = null;
    router.setParams({ ownerId: undefined });
  }, [router]);

  const captureChips = useMemo(
    () => toCaptureChips(capturesQuery.data ?? []),
    [capturesQuery.data],
  );

  const handleCellPress = useCallback(
    (cell: TerritoryCell) => {
      void Haptics.selectionAsync();
      setSelectedCell(cell);
      setSelectedCellId(cell.h3Index);
    },
    [setSelectedCellId],
  );

  const handleCloseSheet = useCallback(() => {
    setSelectedCell(null);
    setSelectedCellId(null);
  }, [setSelectedCellId]);

  const handleRefresh = useCallback(() => {
    territories.refetch();
    void summaryQuery.refetch();
    void capturesQuery.refetch();
  }, [capturesQuery, summaryQuery, territories]);

  const handleStartRun = useCallback(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push({ pathname: '/run/active', params: { activityType } });
  }, [activityType, router]);

  const handleResumeRun = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/run/active');
  }, [router]);

  const handleOpenProfile = useCallback(() => {
    router.push('/profile');
  }, [router]);

  const handleOpenUser = useCallback(
    (userId: string) => {
      router.push(`/user/${userId}`);
    },
    [router],
  );

  const summary = summaryQuery.data;
  const rankLabel =
    typeof summary?.globalRank === 'number' && summary.globalRank > 0
      ? `#${formatNumber(summary.globalRank)}`
      : '—';
  const myColor = colorForUser(user?.id ?? '', user?.color ?? colors.primary);
  const activeRun = activeRunQuery.data ?? null;
  const permissionDenied = checked && !foreground;

  const bottomOffset =
    (Platform.OS === 'ios' ? IOS_TAB_BAR_HEIGHT + insets.bottom : 0) + spacing.lg;

  return (
    <View style={styles.root}>
      <TerritoryMap
        ref={mapRef}
        cells={visibleCells}
        initialRegion={initialRegion}
        onRegionChangeComplete={onRegionChangeComplete}
        onCellPress={handleCellPress}
        showsUserLocation={foreground}
        style={StyleSheet.absoluteFill}
      />

      {/* ── Top HUD ─────────────────────────────────────────────────────── */}
      <View style={[styles.topHud, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <Card padding="md" style={styles.hudCard} onPress={handleOpenProfile} accessibilityLabel="Profilini aç">
          <View style={styles.hudRow}>
            <Avatar
              name={user?.displayName}
              username={user?.username}
              avatarUrl={user?.avatarUrl}
              color={myColor}
              userId={user?.id}
              size="md"
              ring
            />
            <View style={styles.hudTexts}>
              <Text style={styles.hudName} numberOfLines={1}>
                {user?.displayName ?? 'Koşfet'}
              </Text>
              <Text style={styles.hudHandle} numberOfLines={1}>
                {formatUsername(user?.username) || 'Haritada fethet'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
          </View>

          <View style={styles.hudStats}>
            <StatTile
              label="Bölgen"
              value={formatArea(summary?.ownedAreaM2 ?? 0)}
              icon="map"
              tone="primary"
              boxed={false}
              style={styles.hudStat}
            />
            <StatTile
              label="Sıra"
              value={rankLabel}
              icon="trophy"
              tone="warning"
              boxed={false}
              style={styles.hudStat}
            />
          </View>
        </Card>

        {captureChips.length > 0 ? (
          <View style={styles.stripBlock} pointerEvents="box-none">
            <Text style={styles.stripTitle}>SON HAREKETLER</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stripContent}
            >
              {captureChips.map((chip) => (
                <Pressable
                  key={chip.key}
                  onPress={() => handleOpenUser(chip.toUserId)}
                  accessibilityRole="button"
                  accessibilityLabel={`${chip.fromLabel} kullanıcısından ${chip.toLabel} kullanıcısına ${chip.cells} bölge`}
                  style={({ pressed }) => [styles.chip, pressed ? styles.chipPressed : null]}
                >
                  <View style={[styles.chipDot, { backgroundColor: chip.fromColor }]} />
                  <Text style={styles.chipFrom} numberOfLines={1}>
                    {chip.fromLabel}
                  </Text>
                  <Ionicons name="arrow-forward" size={11} color={colors.textFaint} />
                  <View style={[styles.chipDot, { backgroundColor: chip.toColor }]} />
                  <Text style={[styles.chipTo, { color: chip.toColor }]} numberOfLines={1}>
                    {chip.toLabel}
                  </Text>
                  <Text style={styles.chipCount}>{`${formatNumber(chip.cells)} bölge`}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {focusedOwnerId ? (
          <Pressable
            onPress={clearOwnerFocus}
            accessibilityRole="button"
            accessibilityLabel="Tüm bölgeleri göster"
            style={styles.focusPill}
          >
            <Ionicons name="person" size={14} color={colors.accent} />
            <Text style={styles.focusPillText} numberOfLines={1}>
              {focusedOwnerName ? `@${focusedOwnerName} bölgeleri` : 'Oyuncu bölgeleri'}
            </Text>
            <Text style={styles.focusPillAction}>Tümünü göster</Text>
            <Ionicons name="close" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}

        {tooZoomedOut ? (
          <HudPill icon="search" label="Bölgeleri görmek için yakınlaş" style={styles.zoomPill} />
        ) : null}
      </View>

      {/* ── Right-hand controls + legend ────────────────────────────────── */}
      <View
        style={[styles.sideRail, { bottom: bottomOffset + 132 }]}
        pointerEvents="box-none"
      >
        <MapControls
          onLocate={() => void recenterOnUser()}
          onRefresh={handleRefresh}
          locating={locating}
          refreshing={territories.isFetching}
        />
      </View>

      <View style={[styles.legend, { bottom: bottomOffset + 132 }]} pointerEvents="none">
        <MapLegend cells={visibleCells} myColor={myColor} />
      </View>

      {/* ── Bottom action area ──────────────────────────────────────────── */}
      <View style={[styles.bottomBar, { paddingBottom: bottomOffset }]} pointerEvents="box-none">
        {activeRun ? (
          <ActiveRunBanner onPress={handleResumeRun} />
        ) : (
          <>
            <SegmentedControl
              options={ACTIVITY_OPTIONS}
              value={activityType}
              onChange={setActivityType}
              style={styles.segmented}
              accessibilityLabel="Aktivite türü"
            />
            <Button
              label="KOŞUYA BAŞLA"
              icon="play"
              size="lg"
              fullWidth
              onPress={handleStartRun}
              style={styles.fab}
              accessibilityHint="Konumunu takip ederek yeni bir fetih koşusu başlatır"
            />
          </>
        )}
      </View>

      {/* ── Permission gate ─────────────────────────────────────────────── */}
      {permissionDenied ? (
        <View style={styles.blockerBackdrop}>
          <Card padding="lg" style={styles.blockerCard}>
            <View style={styles.blockerIcon}>
              <Ionicons name="location-outline" size={26} color={colors.primary} />
            </View>
            <Text style={styles.blockerTitle}>Konum izni gerekli</Text>
            <Text style={styles.blockerBody}>
              Koşfet, koştuğun yolları haritaya işleyip geçtiğin altıgenleri fethedebilmek için
              konumunu kullanır. İzin vermeden harita ve koşu kaydı çalışmaz.
            </Text>
            <Button
              label="İzin ver"
              icon="checkmark-circle"
              fullWidth
              loading={permissionLoading}
              onPress={() => void requestPermission({ includeBackground: false })}
              style={styles.blockerButton}
            />
            <Button
              label="Ayarları aç"
              icon="settings-outline"
              variant="ghost"
              fullWidth
              onPress={openSettings}
            />
          </Card>
        </View>
      ) : null}

      <CellDetailSheet
        visible={selectedCell !== null}
        cell={selectedCell}
        onClose={handleCloseSheet}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },

  topHud: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  hudCard: {
    backgroundColor: withAlpha(colors.surface, 0.92),
    gap: spacing.md,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  hudTexts: {
    flex: 1,
    gap: 1,
  },
  hudName: {
    ...typography.subtitle,
    color: colors.text,
  },
  hudHandle: {
    ...typography.body,
    fontSize: 13,
    color: colors.textMuted,
  },
  hudStats: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  hudStat: {
    flex: 1,
  },

  stripBlock: {
    gap: spacing.xs,
  },
  stripTitle: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textFaint,
    paddingHorizontal: spacing.xs,
  },
  stripContent: {
    gap: spacing.sm,
    paddingRight: spacing.lg,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: withAlpha(colors.surface, 0.92),
  },
  chipPressed: {
    opacity: 0.7,
  },
  chipDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
  },
  chipFrom: {
    ...typography.body,
    fontSize: 12,
    color: colors.textMuted,
    maxWidth: 96,
  },
  chipTo: {
    ...typography.bodyStrong,
    fontSize: 12,
    maxWidth: 96,
  },
  chipCount: {
    ...typography.mono,
    fontSize: 11,
    color: colors.text,
    marginLeft: 2,
  },

  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.warning, 0.4),
    backgroundColor: withAlpha(colors.surface, 0.94),
  },
  pillText: {
    ...typography.bodyStrong,
    fontSize: 12.5,
    color: colors.warning,
  },
  focusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: withAlpha(colors.accent, 0.5),
    backgroundColor: withAlpha(colors.surface, 0.94),
    maxWidth: '100%',
  },
  focusPillText: {
    ...typography.caption,
    color: colors.text,
    flexShrink: 1,
  },
  focusPillAction: {
    ...typography.caption,
    color: colors.accent,
  },
  zoomPill: {
    marginTop: spacing.xs,
  },

  sideRail: {
    position: 'absolute',
    right: spacing.lg,
  },
  legend: {
    position: 'absolute',
    left: spacing.lg,
  },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  segmented: {
    alignSelf: 'center',
    width: 220,
  },
  fab: {
    ...elevation.floating,
    shadowColor: colors.primary,
    shadowOpacity: 0.5,
  },

  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    overflow: 'hidden',
    ...elevation.floating,
    shadowColor: colors.primary,
  },
  bannerPressed: {
    opacity: 0.9,
  },
  bannerGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.white,
  },
  bannerDot: {
    width: 12,
    height: 12,
    borderRadius: radius.pill,
    backgroundColor: colors.textInverse,
  },
  bannerTexts: {
    flex: 1,
    gap: 1,
  },
  bannerTitle: {
    ...typography.subtitle,
    color: colors.textInverse,
  },
  bannerSubtitle: {
    ...typography.body,
    fontSize: 12.5,
    color: withAlpha(colors.textInverse, 0.75),
  },

  blockerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.overlay,
  },
  blockerCard: {
    width: '100%',
    maxWidth: 380,
    gap: spacing.md,
    alignItems: 'center',
  },
  blockerIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.primary, 0.14),
  },
  blockerTitle: {
    ...typography.title,
    color: colors.text,
    textAlign: 'center',
  },
  blockerBody: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  blockerButton: {
    marginTop: spacing.xs,
  },
});
