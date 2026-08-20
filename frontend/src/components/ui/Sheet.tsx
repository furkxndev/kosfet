import { Ionicons } from '@expo/vector-icons';
import React, { useCallback } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, elevation, radius, spacing, typography } from '@/src/theme';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  children?: React.ReactNode;
  title?: string;
  subtitle?: string;
  /** Wrap the content in a ScrollView (useful for long forms). */
  scroll?: boolean;
  /** Show the grab handle (default true). */
  handle?: boolean;
  /** Show the ✕ button next to the title (default true when a title is set). */
  closeButton?: boolean;
  /** Tapping the dimmed backdrop closes the sheet (default true). */
  dismissOnBackdrop?: boolean;
  /** Fraction of the screen height the sheet may occupy (default 0.9). */
  maxHeightRatio?: number;
  /** Node pinned under the content (e.g. a confirm Button). */
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

const CLOSE_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 } as const;

export function Sheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
  scroll = false,
  handle = true,
  closeButton = true,
  dismissOnBackdrop = true,
  maxHeightRatio = 0.9,
  footer,
  style,
  contentContainerStyle,
  testID,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const handleBackdrop = useCallback(() => {
    if (dismissOnBackdrop) onClose();
  }, [dismissOnBackdrop, onClose]);

  const hasHeader = Boolean(title || subtitle || closeButton);
  const bottomPadding = Math.max(insets.bottom, spacing.md) + spacing.lg;
  const maxHeight = height * Math.min(0.98, Math.max(0.3, maxHeightRatio));

  const content = scroll ? (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.body, contentContainerStyle]}>{children}</View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
      testID={testID}
    >
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={handleBackdrop}
          accessibilityRole="button"
          accessibilityLabel="Kapat"
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardView}
        >
          <View style={[styles.sheet, { maxHeight, paddingBottom: bottomPadding }, style]}>
            {handle ? (
              <View style={styles.handleWrap} accessibilityElementsHidden>
                <View style={styles.handle} />
              </View>
            ) : null}

            {hasHeader ? (
              <View style={styles.header}>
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
                {closeButton ? (
                  <Pressable
                    onPress={onClose}
                    hitSlop={CLOSE_HIT_SLOP}
                    accessibilityRole="button"
                    accessibilityLabel="Kapat"
                    style={({ pressed }) => [styles.closeButton, pressed ? styles.pressed : null]}
                  >
                    <Ionicons name="close" size={18} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {content}

            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export default Sheet;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.overlay,
  },
  keyboardView: {
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.xl,
    ...elevation.floating,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  headerTexts: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...typography.title,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.7,
  },
  body: {
    gap: spacing.lg,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: spacing.lg,
    paddingBottom: spacing.sm,
  },
  footer: {
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
});
