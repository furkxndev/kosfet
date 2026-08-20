import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { Polygon } from 'react-native-maps';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RoutePolyline } from '@/src/components/map/RoutePolyline';
import { TerritoryMap } from '@/src/components/map/TerritoryMap';
import { CountdownOverlay } from '@/src/components/run/CountdownOverlay';
import { GpsQualityBadge } from '@/src/components/run/GpsQualityBadge';
import { LiveStatsBar } from '@/src/components/run/LiveStatsBar';
import { RunControls } from '@/src/components/run/RunControls';
import { Badge } from '@/src/components/ui';
import { DEFAULT_REGION, useMapRegion } from '@/src/hooks/useMapRegion';
import { useRunSession } from '@/src/hooks/useRunSession';
import { useTerritories } from '@/src/hooks/useTerritories';
import { qk } from '@/src/services/api/queryKeys';
import { useRunStore } from '@/src/store/runStore';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { ActivityType } from '@/src/types/run';
import type { LatLng, MapRegion } from '@/src/utils/geo';
import { cellPolygon } from '@/src/utils/h3';

/** Upper bound on the optimistic hexagons drawn while running. */
const MAX_CLAIMED_POLYGONS = 900;

/** Shown when `start()` bails out before a run row exists on the server. */
const START_FAILURE_MESSAGE =
  'Konum izni verilmedi ya da sunucuya ulaşılamadı. Lütfen tekrar dene.';

/** How long the "points were dropped" toast stays up. */
const DROP_TOAST_MS = 3500;

/** Fill/stroke of the cells the runner is painting right now. */
const CLAIM_FILL = withAlpha(colors.primary, 0.35);
const CLAIM_STROKE = withAlpha(colors.primary, 0.95);

const SCRIM_COLORS = ['rgba(11, 15, 20, 0)', withAlpha(colors.background, 0.92), colors.background] as const;

function parseActivityType(value: string | string[] | undefined): ActivityType {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'WALK' ? 'WALK' : 'RUN';
}

interface ClaimedCellsLayerProps {
  cells: readonly string[];
}

/**
 * The optimistic conquest layer: every hexagon the client has already claimed,
 * painted in the brand colour so the map visibly fills in as the user runs.
 * Memoised on the cell list — it only re-renders when the set actually grows.
 */
const ClaimedCellsLayer = memo(function ClaimedCellsLayer({ cells }: ClaimedCellsLayerProps) {
  const polygons = useMemo(() => {
    const slice = cells.length > MAX_CLAIMED_POLYGONS ? cells.slice(-MAX_CLAIMED_POLYGONS) : cells;
    return slice
      .map((h3Index) => ({ h3Index, coordinates: cellPolygon(h3Index) }))
      .filter((entry) => entry.coordinates.length >= 3);
  }, [cells]);

  return (
    <>
      {polygons.map((entry) => (
        <Polygon
          key={entry.h3Index}
          coordinates={entry.coordinates}
          fillColor={CLAIM_FILL}
          strokeColor={CLAIM_STROKE}
          strokeWidth={2}
          zIndex={20}
        />
      ))}
    </>
  );
});

export default function ActiveRunScreen() {
  const params = useLocalSearchParams<{ activityType?: string }>();
  const requestedActivity = parseActivityType(params.activityType);

  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const session = useRunSession();
  const { region, bbox, onRegionChangeComplete } = useMapRegion(DEFAULT_REGION);
  const { cells } = useTerritories(bbox);

  const points = useRunStore((s) => s.points);
  const lastPoint = useRunStore((s) => s.lastPoint);

  const [countdownDone, setCountdownDone] = useState(() => session.status !== 'idle');
  const [dropToastVisible, setDropToastVisible] = useState(false);

  const startedRef = useRef(false);
  const droppedRef = useRef(session.droppedPoints);
  const dropTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isPaused = session.status === 'paused';
  const isFinishing = session.status === 'finishing' || session.isFinishing;
  const isLive = session.status === 'active' || isPaused;

  // ---------------------------------------------------------------- lifecycle

  const handleCountdownComplete = useCallback(() => {
    setCountdownDone(true);
  }, []);

  // Start the session exactly once, right after the countdown finishes.
  useEffect(() => {
    if (!countdownDone || startedRef.current) return;
    if (useRunStore.getState().status !== 'idle') {
      startedRef.current = true;
      return;
    }
    startedRef.current = true;

    void (async () => {
      const ok = await session.start(requestedActivity);
      if (!ok) {
        Alert.alert('Koşu başlatılamadı', START_FAILURE_MESSAGE, [
          { text: 'Tamam', onPress: () => router.back() },
        ]);
      }
    })();
    // `session` is recreated on every store update; starting must not re-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownDone, requestedActivity]);

  // Surface the client-side anti-cheat mirror dropping noisy samples.
  useEffect(() => {
    if (session.droppedPoints <= droppedRef.current) {
      droppedRef.current = session.droppedPoints;
      return;
    }
    droppedRef.current = session.droppedPoints;
    setDropToastVisible(true);
    if (dropTimerRef.current !== null) clearTimeout(dropTimerRef.current);
    dropTimerRef.current = setTimeout(() => {
      dropTimerRef.current = null;
      setDropToastVisible(false);
    }, DROP_TOAST_MS);
  }, [session.droppedPoints]);

  useEffect(() => {
    return () => {
      if (dropTimerRef.current !== null) clearTimeout(dropTimerRef.current);
    };
  }, []);

  // ------------------------------------------------------------------ actions

  const handleFinish = useCallback(() => {
    void (async () => {
      const summary = await session.finish();
      if (!summary) {
        Alert.alert(
          'Koşu tamamlanamadı',
          'Bağlantını kontrol edip tekrar dene. Koşun cihazında güvende.',
          [{ text: 'Tamam' }],
        );
        return;
      }
      // Seed the cache so the summary screen paints instantly instead of
      // re-fetching a run the server just handed us.
      queryClient.setQueryData(qk.run(summary.id), summary);
      router.replace({ pathname: '/run/summary', params: { runId: summary.id } });
    })();
  }, [queryClient, session]);

  const handleCancel = useCallback(() => {
    void (async () => {
      await session.cancel();
      router.back();
    })();
  }, [session]);

  const confirmExit = useCallback(() => {
    Alert.alert(
      'Koşu devam ediyor',
      'Çıkmak için koşuyu bitir ya da iptal et.',
      [{ text: 'Koşuya dön', style: 'cancel' }],
      { cancelable: true },
    );
  }, []);

  // Android hardware back must not drop the user out of a live run.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isLive) return false;
      confirmExit();
      return true;
    });
    return () => subscription.remove();
  }, [isLive, confirmExit]);

  // --------------------------------------------------------------- map inputs

  const route = useMemo<LatLng[]>(
    () => points.map((p) => ({ latitude: p.lat, longitude: p.lng })),
    [points],
  );

  const initialRegion = useMemo<MapRegion>(() => {
    if (lastPoint) {
      return {
        latitude: lastPoint.lat,
        longitude: lastPoint.lng,
        latitudeDelta: 0.004,
        longitudeDelta: 0.004,
      };
    }
    return region ?? DEFAULT_REGION;
    // Only the first fix should seed the camera; `followUser` drives it afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activityLabel = session.activityType === 'WALK' ? 'YÜRÜYÜŞ' : 'KOŞU';

  return (
    <View style={styles.screen}>
      <TerritoryMap
        cells={cells}
        initialRegion={initialRegion}
        followUser
        showsUserLocation
        onRegionChangeComplete={onRegionChangeComplete}
        style={StyleSheet.absoluteFill}
      >
        <ClaimedCellsLayer cells={session.claimedCells} />
        <RoutePolyline points={route} showMarkers />
      </TerritoryMap>

      {/* ------------------------------------------------------------ top HUD */}
      <View style={[styles.topHud, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.hudRow}>
          <LiveStatsBar
            distanceM={session.distanceM}
            durationS={session.durationS}
            paceSPerKm={session.paceSPerKm}
            cells={session.claimedCells.length}
            paused={isPaused}
            style={styles.statsBar}
          />
          <GpsQualityBadge
            quality={session.gpsQuality}
            accuracyM={session.gpsAccuracy}
            style={styles.gpsBadge}
          />
        </View>

        <View style={styles.chipRow}>
          <Badge
            label={activityLabel}
            tone="primary"
            icon={session.activityType === 'WALK' ? 'walk' : 'footsteps'}
            style={styles.chip}
          />
          {isPaused ? (
            <Badge label="DURAKLATILDI" tone="warning" icon="pause" style={styles.chip} />
          ) : null}
          {session.pendingCount > 0 ? (
            <Badge
              label={`${session.pendingCount} nokta bekliyor`}
              tone="neutral"
              icon="cloud-upload-outline"
              style={styles.chip}
            />
          ) : null}
        </View>

        {dropToastVisible ? (
          <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOutUp.duration(200)}>
            <View style={styles.toast}>
              <Ionicons name="warning-outline" size={14} color={colors.warning} />
              <Text style={styles.toastText} numberOfLines={2}>
                Zayıf GPS sinyali — bazı noktalar atlandı
              </Text>
            </View>
          </Animated.View>
        ) : null}

        {session.error ? (
          <View style={[styles.toast, styles.toastError]}>
            <Ionicons name="cloud-offline-outline" size={14} color={colors.danger} />
            <Text style={[styles.toastText, styles.toastTextError]} numberOfLines={2}>
              {session.error}
            </Text>
          </View>
        ) : null}
      </View>

      {/* --------------------------------------------------------- bottom deck */}
      <View style={styles.bottomDeck} pointerEvents="box-none">
        <LinearGradient colors={SCRIM_COLORS} style={styles.scrim} pointerEvents="none" />
        <View style={[styles.controls, { paddingBottom: insets.bottom + spacing.lg }]}>
          <RunControls
            paused={isPaused}
            onPause={session.pause}
            onResume={session.resume}
            onFinish={handleFinish}
            onCancel={handleCancel}
            finishing={isFinishing}
          />
        </View>
      </View>

      {!countdownDone ? <CountdownOverlay onComplete={handleCountdownComplete} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topHud: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  statsBar: {
    flex: 1,
  },
  gpsBadge: {
    justifyContent: 'center',
    minWidth: 76,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chip: {
    backgroundColor: withAlpha(colors.background, 0.86),
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: withAlpha(colors.background, 0.92),
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.warning, 0.4),
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  toastError: {
    borderColor: withAlpha(colors.danger, 0.4),
  },
  toastText: {
    ...typography.caption,
    letterSpacing: 0.2,
    color: colors.warning,
    flexShrink: 1,
  },
  toastTextError: {
    color: colors.danger,
  },
  bottomDeck: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    top: -48,
  },
  controls: {
    paddingTop: spacing.xl,
  },
});
