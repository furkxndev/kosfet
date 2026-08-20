import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';

import { RunnerIntro } from '@/src/components/brand/RunnerIntro';
import { useAuthStatus } from '@/src/hooks/useAuth';
import { colors, spacing } from '@/src/theme';

/**
 * How long the intro is guaranteed to stay on screen.
 *
 * Restoring a session from SecureStore usually resolves in well under 200 ms, so
 * without a floor the animation would flash by before the runner takes a single
 * stride. This is long enough to read the wordmark and watch the honeycomb fill,
 * and short enough that it never feels like a wait.
 */
const MIN_INTRO_MS = 2100;

/**
 * Boot gate. Plays the Koşfet intro while the auth store restores the session,
 * then hands off to the tabs or to the login stack.
 */
export default function BootGate() {
  const status = useAuthStatus();
  const [introDone, setIntroDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), MIN_INTRO_MS);
    return () => clearTimeout(timer);
  }, []);

  if (status === 'loading' || !introDone) {
    return (
      <Animated.View exiting={FadeOut.duration(280)} style={styles.container}>
        <RunnerIntro
          caption={
            status === 'loading' ? 'Oturum hazırlanıyor…' : 'Haritan açılıyor…'
          }
        />
      </Animated.View>
    );
  }

  return (
    <Redirect href={status === 'authenticated' ? '/(tabs)' : '/(auth)/login'} />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
});
