import React, { useMemo } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing, typography } from '@/src/theme';

export interface ScreenProps {
  children?: React.ReactNode;
  /** Safe-area edges to inset. Defaults to top + left + right. */
  edges?: readonly Edge[];
  /** Render the children inside a ScrollView. */
  scroll?: boolean;
  /** Pull-to-refresh state. Providing `onRefresh` enables the control. */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Optional header block. */
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  /** Horizontal padding around the content (default true). */
  padded?: boolean;
  /** Background colour override (defaults to the app background token). */
  background?: string;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
  showsVerticalScrollIndicator?: boolean;
  testID?: string;
}

const DEFAULT_EDGES: readonly Edge[] = ['top', 'left', 'right'];

export function Screen({
  children,
  edges = DEFAULT_EDGES,
  scroll = false,
  refreshing = false,
  onRefresh,
  title,
  subtitle,
  headerRight,
  padded = true,
  background,
  style,
  contentContainerStyle,
  keyboardShouldPersistTaps = 'handled',
  showsVerticalScrollIndicator = false,
  testID,
}: ScreenProps) {
  const hasHeader = Boolean(title || subtitle || headerRight);

  const refreshControl = useMemo(() => {
    if (!onRefresh) return undefined;
    return (
      <RefreshControl
        refreshing={refreshing}
        onRefresh={onRefresh}
        tintColor={colors.primary}
        colors={[colors.primary]}
        progressBackgroundColor={colors.surface}
        title=""
      />
    );
  }, [onRefresh, refreshing]);

  const header = hasHeader ? (
    // The header is always inset. `padded` governs the BODY — screens whose
    // content is a FlatList pass `padded={false}` so the list can bleed to the
    // edges and manage its own insets, but that must not drag the title and the
    // header action against the screen edges with it.
    <View style={[styles.header, styles.paddedHorizontal]}>
      <View style={styles.headerTexts}>
        {title ? (
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
    </View>
  ) : null;

  return (
    <SafeAreaView
      edges={edges}
      testID={testID}
      style={[styles.safe, background ? { backgroundColor: background } : null, style]}
    >
      {header}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            padded && styles.paddedHorizontal,
            contentContainerStyle,
          ]}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          showsVerticalScrollIndicator={showsVerticalScrollIndicator}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, padded && styles.paddedHorizontal, contentContainerStyle]}>
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

export default Screen;

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  paddedHorizontal: {
    paddingHorizontal: spacing.lg,
  },
  scrollContent: {
    paddingBottom: spacing.xxxl,
    flexGrow: 1,
  },
  header: {
    flexDirection: 'row',
    // Centred so a header action sits on the title's optical centre instead of
    // floating level with the cap height of a 34px display title.
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
  headerTexts: {
    flex: 1,
    gap: spacing.xs,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.display,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
  },
});
