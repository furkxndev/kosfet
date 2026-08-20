import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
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
  FadeIn,
  ProgressBar,
  Screen,
  TextField,
} from '@/src/components/ui';
import type { ProgressTone } from '@/src/components/ui';
import { useRegisterMutation } from '@/src/hooks/useAuth';
import { colors, spacing, typography } from '@/src/theme';
import {
  emailIssue,
  isValidDisplayName,
  passwordIssues,
  usernameIssue,
} from '@/src/utils/validation';

const USERNAME_MAX = 32;
const DISPLAY_NAME_MAX = 64;
const CITY_MAX = 120;
const PASSWORD_RULE_COUNT = 3;

interface PasswordStrength {
  ratio: number;
  label: string;
  tone: ProgressTone;
}

/** Map the outstanding password rules onto a 0..1 strength bar. */
function describeStrength(password: string): PasswordStrength {
  if (!password) {
    return { ratio: 0, label: 'Şifre gücü', tone: 'danger' };
  }
  const remaining = passwordIssues(password).length;
  const met = PASSWORD_RULE_COUNT - remaining;
  const ratio = Math.min(1, Math.max(0, met) / PASSWORD_RULE_COUNT);

  if (remaining >= 2) return { ratio, label: 'Zayıf şifre', tone: 'danger' };
  if (remaining === 1) return { ratio, label: 'Orta şifre', tone: 'warning' };
  if (password.length >= 12)
    return { ratio: 1, label: 'Çok güçlü şifre', tone: 'primary' };
  return { ratio, label: 'Güçlü şifre', tone: 'primary' };
}

/** Usernames are stored lowercase; strip anything the server would reject outright. */
function normalizeUsername(value: string): string {
  return value.toLowerCase().replace(/\s+/g, '').slice(0, USERNAME_MAX);
}

export default function RegisterScreen() {
  const {
    register,
    isPending,
    error: serverError,
    reset,
  } = useRegisterMutation();

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('');
  const [password, setPassword] = useState('');
  const [passwordRepeat, setPasswordRepeat] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const usernameRef = useRef<TextInput>(null);
  const displayNameRef = useRef<TextInput>(null);
  const cityRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const passwordRepeatRef = useRef<TextInput>(null);

  const emailError = useMemo(() => emailIssue(email), [email]);
  const usernameError = useMemo(() => usernameIssue(username), [username]);
  const displayNameError = useMemo(
    () =>
      isValidDisplayName(displayName)
        ? null
        : displayName.trim().length === 0
          ? 'Görünen ad gerekli'
          : 'Görünen ad en fazla 64 karakter olabilir',
    [displayName],
  );
  const passwordError = useMemo(
    () => passwordIssues(password)[0] ?? null,
    [password],
  );
  const passwordRepeatError = useMemo(() => {
    if (!passwordRepeat) return 'Şifreyi tekrar girin';
    return passwordRepeat === password ? null : 'Şifreler eşleşmiyor';
  }, [password, passwordRepeat]);

  const strength = useMemo(() => describeStrength(password), [password]);

  /** Live hint under the username field once it is syntactically valid. */
  const usernameHelper = useMemo(() => {
    if (!username)
      return 'Küçük harf, rakam, nokta ve alt çizgi kullanabilirsin';
    if (usernameError) return undefined;
    return `“@${username}” kullanılabilir görünüyor`;
  }, [username, usernameError]);

  const hasErrors = Boolean(
    emailError ||
    usernameError ||
    displayNameError ||
    passwordError ||
    passwordRepeatError,
  );

  const clearServerError = useCallback(() => {
    if (serverError) reset();
  }, [reset, serverError]);

  const handleChange = useCallback(
    (setter: (value: string) => void) => (value: string) => {
      setter(value);
      clearServerError();
    },
    [clearServerError],
  );

  const handleChangeUsername = useCallback(
    (value: string) => {
      setUsername(normalizeUsername(value));
      clearServerError();
    },
    [clearServerError],
  );

  const handleSubmit = useCallback(async () => {
    setSubmitted(true);
    if (hasErrors) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    const trimmedCity = city.trim();
    const user = await register({
      email: email.trim(),
      username: username.trim(),
      displayName: displayName.trim(),
      password,
      ...(trimmedCity ? { city: trimmedCity } : {}),
    });
    if (user) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace('/(tabs)');
    }
  }, [city, displayName, email, hasErrors, password, register, username]);

  const goToLogin = useCallback(() => {
    reset();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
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
        <FadeIn duration={420} style={styles.headings}>
          <Text style={styles.title}>Fethe başla</Text>
          <Text style={styles.subtitle}>
            Hesabını oluştur, ilk koşunla şehrindeki ilk bölgeni al.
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
            label="E-posta"
            placeholder="ornek@kosfet.app"
            value={email}
            onChangeText={handleChange(setEmail)}
            error={submitted ? emailError : null}
            leftIcon="mail-outline"
            required
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            editable={!isPending}
            onSubmitEditing={() => usernameRef.current?.focus()}
          />

          <TextField
            ref={usernameRef}
            label="Kullanıcı adı"
            placeholder="kosucu_01"
            value={username}
            onChangeText={handleChangeUsername}
            error={submitted ? usernameError : null}
            helper={usernameHelper}
            leftIcon="at-outline"
            required
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username-new"
            maxLength={USERNAME_MAX}
            returnKeyType="next"
            editable={!isPending}
            onSubmitEditing={() => displayNameRef.current?.focus()}
          />

          <TextField
            ref={displayNameRef}
            label="Görünen ad"
            placeholder="Ahmet Yılmaz"
            value={displayName}
            onChangeText={handleChange(setDisplayName)}
            error={submitted ? displayNameError : null}
            leftIcon="person-outline"
            required
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            maxLength={DISPLAY_NAME_MAX}
            returnKeyType="next"
            editable={!isPending}
            onSubmitEditing={() => cityRef.current?.focus()}
          />

          <TextField
            ref={cityRef}
            label="Şehir"
            placeholder="İstanbul"
            helper="İsteğe bağlı — şehir sıralamasına katılmak için"
            value={city}
            onChangeText={handleChange(setCity)}
            leftIcon="location-outline"
            autoCapitalize="words"
            maxLength={CITY_MAX}
            returnKeyType="next"
            editable={!isPending}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <View style={styles.passwordBlock}>
            <TextField
              ref={passwordRef}
              label="Şifre"
              placeholder="En az 8 karakter"
              value={password}
              onChangeText={handleChange(setPassword)}
              error={submitted ? passwordError : null}
              leftIcon="lock-closed-outline"
              required
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password-new"
              textContentType="newPassword"
              returnKeyType="next"
              editable={!isPending}
              onSubmitEditing={() => passwordRepeatRef.current?.focus()}
            />
            <ProgressBar
              value={strength.ratio}
              tone={strength.tone}
              label={strength.label}
              rightLabel={`${Math.round(strength.ratio * 100)}%`}
              height={6}
              accessibilityLabel="Şifre gücü"
            />
            {passwordIssues(password).length > 0 ? (
              <View style={styles.ruleList}>
                {passwordIssues(password).map((issue) => (
                  <View key={issue} style={styles.ruleRow}>
                    <Ionicons
                      name="ellipse-outline"
                      size={12}
                      color={colors.textFaint}
                    />
                    <Text style={styles.ruleText}>{issue}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.ruleRow}>
                <Ionicons
                  name="checkmark-circle"
                  size={13}
                  color={colors.primary}
                />
                <Text style={styles.ruleOk}>Şifre kurallarını sağlıyor</Text>
              </View>
            )}
          </View>

          <TextField
            ref={passwordRepeatRef}
            label="Şifre tekrar"
            placeholder="••••••••"
            value={passwordRepeat}
            onChangeText={handleChange(setPasswordRepeat)}
            error={submitted ? passwordRepeatError : null}
            leftIcon="lock-closed-outline"
            required
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="password-new"
            textContentType="newPassword"
            returnKeyType="go"
            editable={!isPending}
            onSubmitEditing={() => void handleSubmit()}
          />

          <Button
            label="Hesabı oluştur"
            icon="rocket-outline"
            size="lg"
            fullWidth
            loading={isPending}
            onPress={() => void handleSubmit()}
            style={styles.submit}
          />
        </View>

        <View style={styles.loginRow}>
          <Text style={styles.footerText}>Zaten hesabın var mı?</Text>
          <Pressable
            onPress={goToLogin}
            disabled={isPending}
            accessibilityRole="link"
            accessibilityLabel="Giriş yap"
            hitSlop={8}
            style={({ pressed }) => (pressed ? styles.linkPressed : undefined)}
          >
            <Text style={styles.link}>Giriş yap</Text>
          </Pressable>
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
    gap: spacing.xxl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxxl,
  },
  headings: {
    gap: spacing.xs,
  },
  title: {
    ...typography.display,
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
  passwordBlock: {
    gap: spacing.md,
  },
  ruleList: {
    gap: spacing.xs,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  ruleText: {
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textFaint,
  },
  ruleOk: {
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.primary,
  },
  submit: {
    marginTop: spacing.xs,
  },
  loginRow: {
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
