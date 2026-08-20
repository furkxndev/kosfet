import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextInput,
} from 'react-native';

import {
  Button,
  Card,
  Divider,
  FadeIn,
  Screen,
  TextField,
} from '@/src/components/ui';
import { useLoginMutation } from '@/src/hooks/useAuth';
import { colors, radius, spacing, typography } from '@/src/theme';
import {
  emailIssue,
  passwordIssues,
  usernameIssue,
} from '@/src/utils/validation';

const BRAND_GRADIENT: readonly [string, string, string] = [
  colors.success,
  colors.primary,
  colors.primaryDim,
];

/** The login field accepts either an e-mail address or a username. */
function identifierIssue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'E-posta veya kullanıcı adı gerekli';
  return trimmed.includes('@') ? emailIssue(trimmed) : usernameIssue(trimmed);
}

function passwordIssue(value: string): string | null {
  if (!value) return 'Şifre gerekli';
  return passwordIssues(value)[0] ?? null;
}

export default function LoginScreen() {
  const { login, isPending, error: serverError, reset } = useLoginMutation();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const passwordRef = useRef<TextInput>(null);

  const identifierError = useMemo(
    () => identifierIssue(identifier),
    [identifier],
  );
  const passwordError = useMemo(() => passwordIssue(password), [password]);

  const showIdentifierError = submitted ? identifierError : null;
  const showPasswordError = submitted ? passwordError : null;

  const handleChangeIdentifier = useCallback(
    (value: string) => {
      setIdentifier(value);
      if (serverError) reset();
    },
    [reset, serverError],
  );

  const handleChangePassword = useCallback(
    (value: string) => {
      setPassword(value);
      if (serverError) reset();
    },
    [reset, serverError],
  );

  const handleSubmit = useCallback(async () => {
    setSubmitted(true);
    if (identifierError || passwordError) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    const user = await login({ emailOrUsername: identifier.trim(), password });
    if (user) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/(tabs)');
    }
  }, [identifier, identifierError, login, password, passwordError]);

  const goToRegister = useCallback(() => {
    reset();
    router.push('/(auth)/register');
  }, [reset]);

  return (
    <Screen padded={false} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
      >
        <FadeIn duration={420} style={styles.brand}>
          <LinearGradient
            colors={BRAND_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.wordmarkPlate}
          >
            <Text style={styles.wordmark}>KOŞFET</Text>
          </LinearGradient>
          <Text style={styles.tagline}>Koş. Keşfet. Fethet.</Text>
        </FadeIn>

        <FadeIn delay={90} duration={420} style={styles.headings}>
          <Text style={styles.title}>Tekrar hoş geldin</Text>
          <Text style={styles.subtitle}>
            Haritadaki bölgelerin seni bekliyor. Devam etmek için giriş yap.
          </Text>
        </FadeIn>

        {serverError ? (
          <FadeIn duration={260}>
            <Card
              glow
              glowColor={colors.danger}
              padding="sm"
              style={styles.errorCard}
            >
              <Ionicons name="alert-circle" size={18} color={colors.danger} />
              <Text style={styles.errorText}>{serverError}</Text>
            </Card>
          </FadeIn>
        ) : null}

        <View style={styles.form}>
          <TextField
            label="E-posta veya kullanıcı adı"
            placeholder="ornek@kosfet.app"
            value={identifier}
            onChangeText={handleChangeIdentifier}
            error={showIdentifierError}
            leftIcon="person-outline"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            editable={!isPending}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <TextField
            ref={passwordRef}
            label="Şifre"
            placeholder="••••••••"
            value={password}
            onChangeText={handleChangePassword}
            error={showPasswordError}
            leftIcon="lock-closed-outline"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            editable={!isPending}
            onSubmitEditing={() => void handleSubmit()}
          />

          <Button
            label="Giriş yap"
            icon="log-in-outline"
            size="lg"
            fullWidth
            loading={isPending}
            onPress={() => void handleSubmit()}
            style={styles.submit}
          />
        </View>

        <View style={styles.footer}>
          <Divider label="veya" />
          <View style={styles.registerRow}>
            <Text style={styles.footerText}>Hesabın yok mu?</Text>
            <Pressable
              onPress={goToRegister}
              disabled={isPending}
              accessibilityRole="link"
              accessibilityLabel="Kayıt ol"
              hitSlop={8}
              style={({ pressed }) =>
                pressed ? styles.linkPressed : undefined
              }
            >
              <Text style={styles.link}>Hemen kayıt ol</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing.xxl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxxl,
  },
  brand: {
    alignItems: 'center',
    gap: spacing.md,
  },
  wordmarkPlate: {
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    shadowColor: colors.primary,
    shadowOpacity: 0.45,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  wordmark: {
    ...typography.display,
    color: colors.textInverse,
    letterSpacing: 4,
  },
  tagline: {
    ...typography.body,
    color: colors.textMuted,
    letterSpacing: 1.2,
  },
  headings: {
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
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorText: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  form: {
    gap: spacing.lg,
  },
  submit: {
    marginTop: spacing.xs,
  },
  footer: {
    gap: spacing.lg,
  },
  registerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  footerText: {
    ...typography.body,
    color: colors.textMuted,
  },
  link: {
    ...typography.bodyStrong,
    color: colors.primary,
  },
  linkPressed: {
    opacity: 0.6,
  },
});
