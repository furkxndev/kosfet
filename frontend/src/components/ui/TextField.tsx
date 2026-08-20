import { Ionicons } from '@expo/vector-icons';
import React, { forwardRef, useCallback, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  /** Field label rendered above the input. */
  label?: string;
  /** Validation message; turns the field red when present. */
  error?: string | null;
  /** Muted helper text shown when there is no error. */
  helper?: string;
  /** Ionicons glyph rendered inside the field, on the left. */
  leftIcon?: IoniconName;
  /** Custom node rendered on the right (ignored while the eye toggle is shown). */
  rightAccessory?: React.ReactNode;
  /** Marks the label with a primary-coloured asterisk. */
  required?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

type FocusHandlerEvent = Parameters<NonNullable<TextInputProps['onFocus']>>[0];
type BlurHandlerEvent = Parameters<NonNullable<TextInputProps['onBlur']>>[0];

const EYE_HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 } as const;

export const TextField = forwardRef<TextInput, TextFieldProps>(
  function TextField(
    {
      label,
      error,
      helper,
      leftIcon,
      rightAccessory,
      required = false,
      containerStyle,
      inputStyle,
      secureTextEntry = false,
      editable = true,
      multiline = false,
      onFocus,
      onBlur,
      accessibilityLabel,
      testID,
      ...inputProps
    },
    ref,
  ) {
    const [focused, setFocused] = useState(false);
    const [revealed, setRevealed] = useState(false);

    const hasError = Boolean(error);
    const showEye = secureTextEntry;

    const handleFocus = useCallback(
      (event: FocusHandlerEvent) => {
        setFocused(true);
        onFocus?.(event);
      },
      [onFocus],
    );

    const handleBlur = useCallback(
      (event: BlurHandlerEvent) => {
        setFocused(false);
        onBlur?.(event);
      },
      [onBlur],
    );

    const toggleReveal = useCallback(() => setRevealed((prev) => !prev), []);

    const accentColor = hasError
      ? colors.danger
      : focused
        ? colors.primary
        : colors.border;

    return (
      <View style={[styles.container, containerStyle]}>
        {label ? (
          <Text style={styles.label} numberOfLines={1}>
            {label.toLocaleUpperCase('tr-TR')}
            {required ? <Text style={styles.required}> *</Text> : null}
          </Text>
        ) : null}

        <View style={styles.fieldWrap}>
          {/*
            The focus glow is a SIBLING of the field, never an ancestor of the
            input. Giving a shadow to a view that contains a focused TextInput
            makes iOS rebuild that view's layer and resign first responder, so
            the keyboard is dismissed the instant it starts to appear. Here the
            shadow is mounted permanently and only its opacity is toggled, so no
            ancestor of the input ever gains or loses a shadow.
          */}
          <View
            pointerEvents="none"
            style={[
              styles.glow,
              focused && !hasError ? styles.glowVisible : null,
            ]}
          />

          <View
            style={[
              styles.field,
              { borderColor: accentColor },
              focused && !hasError ? styles.focusFill : null,
              hasError ? styles.errorRing : null,
              !editable ? styles.disabled : null,
            ]}
          >
            {leftIcon ? (
              <Ionicons
                name={leftIcon}
                size={18}
                color={
                  hasError
                    ? colors.danger
                    : focused
                      ? colors.primary
                      : colors.textFaint
                }
              />
            ) : null}

            <TextInput
              ref={ref}
              testID={testID}
              style={[
                styles.input,
                multiline ? styles.inputMultiline : null,
                inputStyle,
              ]}
              multiline={multiline}
              placeholderTextColor={colors.textFaint}
              selectionColor={colors.primary}
              cursorColor={colors.primary}
              editable={editable}
              secureTextEntry={secureTextEntry && !revealed}
              onFocus={handleFocus}
              onBlur={handleBlur}
              accessibilityLabel={accessibilityLabel ?? label}
              {...inputProps}
            />

            {showEye ? (
              <Pressable
                onPress={toggleReveal}
                hitSlop={EYE_HIT_SLOP}
                accessibilityRole="button"
                accessibilityLabel={
                  revealed ? 'Şifreyi gizle' : 'Şifreyi göster'
                }
                style={({ pressed }) =>
                  pressed ? styles.eyePressed : undefined
                }
              >
                <Ionicons
                  name={revealed ? 'eye-off-outline' : 'eye-outline'}
                  size={19}
                  color={colors.textMuted}
                />
              </Pressable>
            ) : (
              (rightAccessory ?? null)
            )}
          </View>
        </View>

        {hasError ? (
          <View style={styles.messageRow}>
            <Ionicons name="alert-circle" size={13} color={colors.danger} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : helper ? (
          <Text style={styles.helperText}>{helper}</Text>
        ) : null}
      </View>
    );
  },
);

export default TextField;

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: spacing.sm,
  },
  label: {
    ...typography.caption,
    color: colors.textMuted,
  },
  required: {
    color: colors.primary,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 50,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  fieldWrap: {
    position: 'relative',
  },
  /**
   * Sits behind the field purely to cast the focus glow. Its shadow props never
   * change — only `opacity` does — because toggling a shadow on any ancestor of
   * a focused TextInput drops the keyboard on iOS.
   *
   * No `elevation` here: on Android that would raise this view above the field
   * it is meant to sit behind. Android signals focus with the border and fill
   * colour instead.
   */
  glow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    shadowColor: colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    opacity: 0,
  },
  glowVisible: {
    opacity: 1,
  },
  focusFill: {
    backgroundColor: colors.surfaceAlt,
  },
  errorRing: {
    backgroundColor: withAlpha(colors.danger, 0.06),
  },
  disabled: {
    opacity: 0.55,
  },
  input: {
    flex: 1,
    // The body scale is applied field by field rather than spread wholesale,
    // because its `lineHeight` must NOT reach a TextInput: iOS lays the glyphs
    // out low inside an explicit line box, so the text visibly sits below the
    // centre of the field. Vertical centring is the row's job (`field` sets
    // alignItems: 'center' over a 50px minHeight), not the line height's.
    fontSize: typography.body.fontSize,
    fontWeight: typography.body.fontWeight,
    letterSpacing: typography.body.letterSpacing,
    color: colors.text,
    paddingVertical: spacing.md,
    // Android-only: stops the font's own ascent/descent padding from adding an
    // asymmetric offset of its own.
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  /**
   * Multiline is the one case that wants a line height: the text flows from the
   * top instead of sitting on a single centred line, so the extra leading reads
   * as comfortable spacing rather than a downward shift.
   */
  inputMultiline: {
    lineHeight: typography.body.lineHeight,
    minHeight: 84,
    textAlignVertical: 'top',
  },
  eyePressed: {
    opacity: 0.6,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  errorText: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
    color: colors.danger,
    flexShrink: 1,
  },
  helperText: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textFaint,
  },
});
