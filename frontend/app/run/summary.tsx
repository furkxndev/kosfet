import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { TerritoryMap } from '@/src/components/map/TerritoryMap';
import { VictimList } from '@/src/components/run/VictimList';
import { XpRewardRow } from '@/src/components/run/XpRewardRow';
import { Badge, Button, Card, Divider, EmptyState, Loading, ProgressBar, Screen, StatTile } from '@/src/components/ui';
import { useCurrentUser } from '@/src/hooks/useAuth';
import { useRun } from '@/src/hooks/useRuns';
import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';
import type { RunSummary } from '@/src/types/run';
import type { TerritoryCell } from '@/src/types/territory';
import {
  formatArea,
  formatDistance,
  formatDuration,
  formatNumber,
  formatPace,
  formatSpeedKmh,
  formatXp,
} from '@/src/utils/format';
import type { GeoPoint, MapRegion } from '@/src/utils/geo';
import { pointsToRegion } from '@/src/utils/geo';
import { cellAreaM2, cellCenter } from '@/src/utils/h3';

/** Cap on the hexagons drawn in the (tiny) result thumbnail. */
const MAX_THUMB_CELLS = 600;

/** Reveal cadence — every block enters `REVEAL_STEP_MS` after the previous one. */
const REVEAL_STEP_MS = 110;

const ACHIEVEMENT_LABELS: Record<string, string> = {
  FIRST_RUN: 'İlk koşu',
  FIRST_STEAL: 'İlk fetih',
  LONG_RUN: 'Uzun mesafe',
  MARATHON: 'Maraton',
  HALF_MARATHON: 'Yarı maraton',
  EARLY_BIRD: 'Erken kuş',
  NIGHT_OWL: 'Gece kuşu',
  STREAK: 'Seri devam',
  LEVEL_UP: 'Seviye atladı',
  TERRITORY_LORD: 'Bölge lordu',
  SPEED_DEMON: 'Hız canavarı',
  CONQUEROR: 'Fatih',
};

/** Turkish label for a server achievement code, falling back to a tidy version of the code. */
function achievementLabel(code: string): string {
  return ACHIEVEMENT_LABELS[code] ?? code.replace(/_/g, ' ').toLocaleLowerCase('tr-TR');
}

/** Total XP required to reach `level` (spec §2.4 triangular curve). */
function xpForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level));
  return (50 * n * (n - 1)) / 2;
}

interface RevealProps {
  index: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Fade + rise entrance, staggered by block index via `withDelay`. */
function Reveal({ index, children, style }: RevealProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      Math.max(0, index) * REVEAL_STEP_MS,
      withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
  }, [index, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 22 }],
  }));

  return <Animated.View style={[animatedStyle, style]}>{children}</Animated.View>;
}

interface LevelUpBannerProps {
  level: number;
}

/** Celebratory pop shown only when the run pushed the runner over a level boundary. */
function LevelUpBanner({ level }: LevelUpBannerProps) {
  const scale = useSharedValue(0.6);
  const glow = useSharedValue(0);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    scale.value = withDelay(
      260,
      withSequence(
        withSpring(1.12, { damping: 8, stiffness: 220, mass: 0.6 }),
        withSpring(1, { damping: 12, stiffness: 200 }),
      ),
    );
    glow.value = withDelay(260, withTiming(1, { duration: 520, easing: Easing.out(Easing.quad) }));
  }, [glow, scale]);

  const bannerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: glow.value,
  }));

  return (
    <Animated.View style={[styles.levelBanner, bannerStyle]} accessibilityRole="header">
      <Ionicons name="sparkles" size={20} color={colors.gold} />
      <Text style={styles.levelBannerText} allowFontScaling={false}>
        {`SEVİYE ${formatNumber(level)}!`}
      </Text>
      <Ionicons name="sparkles" size={20} color={colors.gold} />
    </Animated.View>
  );
}

interface AreaRowProps {
  label: string;
  areaM2: number;
  direction: 'up' | 'down';
  color: string;
}

function AreaRow({ label, areaM2, direction, color }: AreaRowProps) {
  return (
    <View style={styles.areaRow}>
      <Text style={styles.areaLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.areaValueWrap}>
        <Text style={[styles.areaGlyph, { color }]} allowFontScaling={false}>
          {direction === 'up' ? '▲' : '▼'}
        </Text>
        <Text style={[styles.areaValue, { color }]} numberOfLines={1}>
          {formatArea(areaM2)}
        </Text>
      </View>
    </View>
  );
}

interface RankRowProps {
  label: string;
  before: number | null | undefined;
  after: number | null | undefined;
}

/** "#412 → #388" with the improvement coloured; a lower number is a better rank. */
function RankRow({ label, before, after }: RankRowProps) {
  const hasBefore = typeof before === 'number' && Number.isFinite(before);
  const hasAfter = typeof after === 'number' && Number.isFinite(after);
  const delta = hasBefore && hasAfter ? (before as number) - (after as number) : 0;
  const deltaColor = delta > 0 ? colors.success : delta < 0 ? colors.danger : colors.textFaint;

  return (
    <View style={styles.rankRow}>
      <Text style={styles.rankLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.rankValues}>
        <Text style={styles.rankBefore} numberOfLines={1}>
          {hasBefore ? `#${formatNumber(before as number)}` : '—'}
        </Text>
        <Ionicons name="arrow-forward" size={13} color={colors.textFaint} />
        <Text style={[styles.rankAfter, { color: delta !== 0 ? deltaColor : colors.text }]} numberOfLines={1}>
          {hasAfter ? `#${formatNumber(after as number)}` : '—'}
        </Text>
        {delta !== 0 ? (
          <Text style={[styles.rankDelta, { color: deltaColor }]} numberOfLines={1}>
            {`${delta > 0 ? '▲' : '▼'} ${formatNumber(Math.abs(delta))}`}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

interface XpPart {
  key: string;
  label: string;
  detail?: string;
  xp: number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  tone: 'primary' | 'accent' | 'warning' | 'gold' | 'info' | 'neutral';
}

/** Rebuild the server's XP formula (spec §2.4) so the runner sees where it came from. */
function buildXpBreakdown(summary: RunSummary): XpPart[] {
  const distanceKm = summary.distanceM / 1000;
  const parts: XpPart[] = [
    {
      key: 'distance',
      label: 'Mesafe',
      detail: formatDistance(summary.distanceM),
      xp: distanceKm * 10,
      icon: 'trail-sign-outline',
      tone: 'info',
    },
    {
      key: 'gained',
      label: 'Kazanılan alan',
      detail: formatArea(summary.areaGainedM2),
      xp: (summary.areaGainedM2 / 10000) * 8,
      icon: 'map-outline',
      tone: 'primary',
    },
    {
      key: 'stolen-area',
      label: 'Çalınan alan',
      detail: formatArea(summary.areaStolenM2),
      xp: (summary.areaStolenM2 / 10000) * 20,
      icon: 'flame-outline',
      tone: 'accent',
    },
    {
      key: 'stolen-cells',
      label: 'Fethedilen bölge',
      detail: `${formatNumber(summary.cellsStolen)} bölge`,
      xp: summary.cellsStolen * 2,
      icon: 'flag-outline',
      tone: 'accent',
    },
    {
      key: 'gained-cells',
      label: 'Yeni bölge',
      detail: `${formatNumber(summary.cellsGained)} bölge`,
      xp: summary.cellsGained * 0.5,
      icon: 'add-circle-outline',
      tone: 'primary',
    },
    {
      key: 'duration',
      label: 'Süre',
      detail: formatDuration(summary.durationS),
      xp: (summary.durationS / 60) * 0.5,
      icon: 'stopwatch-outline',
      tone: 'warning',
    },
  ];

  return parts.filter((part) => Math.round(part.xp) > 0);
}

export default function RunSummaryScreen() {
  const params = useLocalSearchParams<{ runId?: string }>();
  const runId = Array.isArray(params.runId) ? params.runId[0] : params.runId;

  const me = useCurrentUser();
  const { data: summary, isLoading, isError, refetch } = useRun(runId);
  const celebratedRef = useRef(false);

  const ownerColor = me?.color ?? colors.primary;

  const thumbCells = useMemo<TerritoryCell[]>(() => {
    if (!summary) return [];
    const captured = summary.capturedCells ?? [];
    const slice = captured.length > MAX_THUMB_CELLS ? captured.slice(0, MAX_THUMB_CELLS) : captured;
    const out: TerritoryCell[] = [];
    for (const h3Index of slice) {
      const centre = cellCenter(h3Index);
      if (!centre) continue;
      out.push({
        h3Index,
        ownerId: me?.id ?? 'me',
        ownerUsername: me?.username ?? '',
        ownerDisplayName: me?.displayName ?? me?.username ?? '',
        ownerColor,
        areaM2: cellAreaM2(h3Index),
        centroidLat: centre.latitude,
        centroidLng: centre.longitude,
        capturedAt: summary.finishedAt ?? summary.startedAt,
        captureCount: 1,
        isMine: true,
        isFriend: false,
      });
    }
    return out;
  }, [summary, me?.id, me?.username, me?.displayName, ownerColor]);

  /**
   * The actual track the server recorded, already downsampled to <=500 points.
   * Drawn over the captured hexagons so the summary shows the route that won
   * them, not just the resulting blob.
   */
  const thumbRoute = useMemo(
    () => (summary?.route ?? []).map((p) => ({ latitude: p.lat, longitude: p.lng })),
    [summary?.route],
  );

  const thumbRegion = useMemo<MapRegion | null>(() => {
    if (thumbCells.length === 0) return null;
    const points: GeoPoint[] = thumbCells.map((cell) => ({
      lat: cell.centroidLat,
      lng: cell.centroidLng,
    }));
    return pointsToRegion(points, 1.6);
  }, [thumbCells]);

  const xpParts = useMemo(() => (summary ? buildXpBreakdown(summary) : []), [summary]);

  // A single success tick when the payoff screen has real data behind it.
  useEffect(() => {
    if (!summary || celebratedRef.current) return;
    celebratedRef.current = true;
    if (!summary.leveledUp) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [summary]);

  const goToMap = () => {
    router.replace('/(tabs)');
  };

  if (isLoading || (!summary && !isError)) {
    return (
      <Screen title="Koşu özeti">
        <Loading label="Koşu sonucun hesaplanıyor…" fill />
      </Screen>
    );
  }

  if (isError || !summary) {
    return (
      <Screen title="Koşu özeti">
        <EmptyState
          title="Koşu özeti yüklenemedi"
          description="Bağlantını kontrol edip tekrar dene."
          icon="cloud-offline-outline"
          tone="danger"
          actionLabel="Tekrar dene"
          onAction={() => refetch()}
        />
        <Button label="Haritaya dön" onPress={goToMap} fullWidth style={styles.bottomButton} />
      </Screen>
    );
  }

  const netArea = summary.netAreaM2;
  const headline =
    netArea > 0 ? 'Bölgeni büyüttün!' : summary.cellsStolen > 0 ? 'Fetih tamamlandı!' : 'Tur tamamlandı';
  const headlineTone = netArea > 0 ? colors.primary : summary.cellsStolen > 0 ? colors.accent : colors.text;

  // The server computes xpIntoLevel from the same curve; fall back to deriving
  // it locally so an older API response still renders a sane progress bar.
  const xpIntoLevelRaw =
    summary.xpIntoLevel ?? summary.newTotalXp - xpForLevel(summary.levelAfter);
  const xpIntoLevel = Math.max(0, Math.round(xpIntoLevelRaw));
  const xpToNext = Math.max(0, Math.round(summary.xpToNextLevel));
  const levelSpan = Math.max(1, xpIntoLevel + xpToNext);
  const levelProgress = xpIntoLevel / levelSpan;

  const verdict = summary.antiCheat?.verdict ?? 'CLEAN';
  const flags = summary.antiCheat?.flags ?? [];
  const isRejected = verdict === 'REJECTED';
  const achievements = summary.achievements ?? [];

  return (
    <Screen scroll title="Koşu özeti" subtitle={summary.activityType === 'WALK' ? 'Yürüyüş' : 'Koşu'}>
      {/* ------------------------------------------------------------- hero */}
      <Reveal index={0}>
        <Text style={[styles.headline, { color: headlineTone }]} accessibilityRole="header">
          {headline}
        </Text>
        <Text style={styles.headlineSub}>
          {netArea > 0
            ? `Bu koşuda ${formatArea(netArea)} net bölge kazandın.`
            : summary.cellsStolen > 0
              ? `${formatNumber(summary.cellsStolen)} bölgeyi rakiplerinden aldın.`
              : 'Bu koşuda yeni bölge kazanmadın — bir dahakine daha uzağa koş.'}
        </Text>
      </Reveal>

      <Reveal index={1} style={styles.block}>
        {thumbRegion && thumbCells.length > 0 ? (
          <View style={styles.mapWrap} pointerEvents="none">
            <TerritoryMap
              cells={thumbCells}
              route={thumbRoute}
              initialRegion={thumbRegion}
              followUser={false}
              showsUserLocation={false}
              style={StyleSheet.absoluteFill}
            />
          </View>
        ) : (
          <Card padding="lg">
            <EmptyState
              title="Haritada işaretlenecek bölge yok"
              description="Bu koşu bir hexagon fethedecek kadar uzun sürmedi."
              icon="map-outline"
              tone="neutral"
              compact
            />
          </Card>
        )}
      </Reveal>

      {/* -------------------------------------------------------- stat grid */}
      <Reveal index={2} style={styles.block}>
        <View style={styles.statGrid}>
          <StatTile label="Mesafe" value={formatDistance(summary.distanceM)} icon="trail-sign-outline" style={styles.statTile} />
          <StatTile label="Süre" value={formatDuration(summary.durationS)} icon="stopwatch-outline" style={styles.statTile} />
          <StatTile label="Tempo" value={formatPace(summary.avgPaceSPerKm)} icon="speedometer-outline" style={styles.statTile} />
          <StatTile
            label="Ortalama hız"
            value={formatSpeedKmh(summary.avgSpeedMps)}
            icon="pulse-outline"
            style={styles.statTile}
          />
        </View>
      </Reveal>

      {/* ------------------------------------------------------------ bölge */}
      <Reveal index={3} style={styles.block}>
        <Card padding="lg" glow={netArea > 0} glowColor={colors.primary}>
          <Text style={styles.cardTitle}>Bölge</Text>
          <View style={styles.areaRows}>
            <AreaRow label="Kazanılan" areaM2={summary.areaGainedM2} direction="up" color={colors.primary} />
            <AreaRow label="Çalınan" areaM2={summary.areaStolenM2} direction="up" color={colors.accent} />
            <AreaRow label="Kaybedilen" areaM2={summary.areaLostM2} direction="down" color={colors.danger} />
          </View>
          <Divider gap={spacing.md} />
          <View style={styles.netRow}>
            <Text style={styles.netLabel}>NET</Text>
            <Text
              style={[
                styles.netValue,
                { color: netArea > 0 ? colors.primary : netArea < 0 ? colors.danger : colors.textMuted },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {`${netArea > 0 ? '+' : netArea < 0 ? '−' : ''}${formatArea(Math.abs(netArea))}`}
            </Text>
          </View>
          <View style={styles.cellChips}>
            <Badge label={`${formatNumber(summary.cellsGained)} yeni bölge`} tone="primary" icon="add-circle-outline" />
            <Badge label={`${formatNumber(summary.cellsStolen)} fethedilen`} tone="accent" icon="flag-outline" />
            <Badge label={`${formatNumber(summary.cellsDefended)} savunulan`} tone="info" icon="shield-outline" />
          </View>
        </Card>
      </Reveal>

      {/* --------------------------------------------------------------- xp */}
      <Reveal index={4} style={styles.block}>
        <Card padding="lg">
          <View style={styles.xpHeader}>
            <Text style={styles.cardTitle}>Deneyim</Text>
            <Text style={styles.xpTotal} allowFontScaling={false}>
              {`+${formatXp(summary.xpEarned)}`}
            </Text>
          </View>

          {summary.leveledUp ? <LevelUpBanner level={summary.levelAfter} /> : null}

          {xpParts.length > 0 ? (
            <View style={styles.xpRows}>
              {xpParts.map((part, index) => (
                <XpRewardRow
                  key={part.key}
                  label={part.label}
                  detail={part.detail}
                  xp={part.xp}
                  icon={part.icon}
                  tone={part.tone}
                  index={index}
                  baseDelayMs={420}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.mutedText}>Bu koşudan deneyim puanı kazanılmadı.</Text>
          )}

          <Divider gap={spacing.md} />

          <ProgressBar
            value={levelProgress}
            tone="gold"
            label={`Seviye ${formatNumber(summary.levelAfter)}`}
            rightLabel={`${formatNumber(xpIntoLevel)} / ${formatNumber(levelSpan)} XP`}
            height={10}
          />
          <Text style={styles.xpHint}>
            {xpToNext > 0
              ? `Sonraki seviyeye ${formatXp(xpToNext)} kaldı.`
              : 'Sonraki seviyeye hazırsın!'}
          </Text>
        </Card>
      </Reveal>

      {/* --------------------------------------------------------- sıralama */}
      <Reveal index={5} style={styles.block}>
        <Card padding="lg">
          <Text style={styles.cardTitle}>Sıralama</Text>
          <View style={styles.rankRows}>
            <RankRow label="Global" before={summary.globalRankBefore} after={summary.globalRankAfter} />
            <RankRow label="Şehir" before={summary.cityRankBefore} after={summary.cityRankAfter} />
          </View>
        </Card>
      </Reveal>

      {/* ---------------------------------------------------------- victims */}
      <Reveal index={6} style={styles.block}>
        <VictimList
          victims={summary.victims ?? []}
          onPressVictim={(victim) => router.push({ pathname: '/user/[id]', params: { id: victim.userId } })}
        />
      </Reveal>

      {/* ----------------------------------------------------- achievements */}
      {achievements.length > 0 ? (
        <Reveal index={7} style={styles.block}>
          <Text style={styles.cardTitle}>Başarımlar</Text>
          <View style={styles.achievementChips}>
            {achievements.map((code) => (
              <Badge key={code} label={achievementLabel(code)} tone="warning" size="md" icon="ribbon-outline" />
            ))}
          </View>
        </Reveal>
      ) : null}

      {/* ------------------------------------------------------- anti-cheat */}
      {verdict !== 'CLEAN' ? (
        <Reveal index={8} style={styles.block}>
          <Card padding="lg" glow glowColor={isRejected ? colors.danger : colors.warning}>
            <View style={styles.warningHeader}>
              <Ionicons
                name={isRejected ? 'close-circle' : 'warning'}
                size={20}
                color={isRejected ? colors.danger : colors.warning}
              />
              <Text style={[styles.cardTitle, styles.warningTitle]}>
                {isRejected ? 'Koşu reddedildi' : 'Koşu incelemeye alındı'}
              </Text>
            </View>
            <Text style={styles.warningText}>
              {isRejected
                ? 'Konum verilerinde gerçek bir koşuyla bağdaşmayan hareketler tespit edildi. Bu koşu için bölge ve deneyim puanı verilmedi.'
                : 'Konum verilerinde bazı tutarsızlıklar bulundu. Koşun kaydedildi ancak işaretlendi.'}
            </Text>
            {flags.length > 0 ? (
              <View style={styles.flagList}>
                {flags.map((flag, index) => (
                  <View key={`${flag.code}-${index}`} style={styles.flagRow}>
                    <Text style={styles.flagBullet}>•</Text>
                    <Text style={styles.flagText}>{flag.message}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={styles.trustText}>{`Güven puanı: ${formatNumber(summary.antiCheat.trustScore)}/100`}</Text>
          </Card>
        </Reveal>
      ) : null}

      <Reveal index={9} style={styles.block}>
        <Button label="Haritaya dön" onPress={goToMap} icon="map" fullWidth size="lg" />
      </Reveal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: {
    marginTop: spacing.xl,
  },
  headline: {
    ...typography.display,
    marginBottom: spacing.sm,
  },
  headlineSub: {
    ...typography.body,
    color: colors.textMuted,
  },
  mapWrap: {
    height: 200,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statTile: {
    flexGrow: 1,
    flexBasis: '46%',
  },
  cardTitle: {
    ...typography.subtitle,
    color: colors.text,
  },
  areaRows: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  areaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  areaLabel: {
    ...typography.body,
    color: colors.textMuted,
    flexShrink: 1,
  },
  areaValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  areaGlyph: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '700',
  },
  areaValue: {
    ...typography.mono,
    fontSize: 15,
    fontWeight: '700',
  },
  netRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  netLabel: {
    ...typography.caption,
    color: colors.textMuted,
    letterSpacing: 1.4,
  },
  netValue: {
    ...typography.title,
    fontSize: 26,
    flexShrink: 1,
    textAlign: 'right',
  },
  cellChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  xpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  xpTotal: {
    ...typography.title,
    color: colors.gold,
  },
  xpRows: {
    marginTop: spacing.sm,
  },
  xpHint: {
    ...typography.caption,
    color: colors.textMuted,
    letterSpacing: 0.2,
    marginTop: spacing.sm,
  },
  mutedText: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  levelBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: withAlpha(colors.gold, 0.5),
    backgroundColor: withAlpha(colors.gold, 0.12),
  },
  levelBannerText: {
    ...typography.title,
    color: colors.gold,
    letterSpacing: 1.2,
  },
  rankRows: {
    marginTop: spacing.md,
    gap: spacing.md,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  rankLabel: {
    ...typography.body,
    color: colors.textMuted,
  },
  rankValues: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rankBefore: {
    ...typography.mono,
    fontSize: 14,
    color: colors.textFaint,
  },
  rankAfter: {
    ...typography.mono,
    fontSize: 16,
    fontWeight: '700',
  },
  rankDelta: {
    ...typography.caption,
    letterSpacing: 0.2,
    marginLeft: spacing.xs,
  },
  achievementChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  warningHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  warningTitle: {
    flexShrink: 1,
  },
  warningText: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  flagList: {
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  flagRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flagBullet: {
    ...typography.body,
    color: colors.warning,
  },
  flagText: {
    ...typography.body,
    color: colors.text,
    flexShrink: 1,
  },
  trustText: {
    ...typography.caption,
    color: colors.textFaint,
    letterSpacing: 0.2,
    marginTop: spacing.md,
  },
  bottomButton: {
    marginTop: spacing.lg,
  },
});
