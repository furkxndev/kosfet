import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type AnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';

import { colors, radius, spacing, typography, withAlpha } from '@/src/theme';

/**
 * Koşfet's opening animation.
 *
 * The brief was "something that looks like the app" — so rather than a generic
 * spinner, this plays the game's core loop in miniature: a runner strides across
 * a honeycomb and every hexagon they pass is conquered, filling with the Koşfet
 * mint one after another. It is the same thing the map does during a real run.
 *
 * The runner is built from plain Views rather than an SVG rig. Each limb is a
 * rounded bar with `transformOrigin` at its joint, and the bars nest
 * (thigh > shin, upper arm > forearm) so a single rotation per joint produces a
 * believable articulated stride. That keeps every frame on the UI thread through
 * Reanimated, with no SVG prop animation and no JS-thread work per frame.
 */

/** One full stride, in ms. Two steps per cycle. */
const STRIDE_MS = 620;

const HEX_COUNT = 7;
const HEX_WIDTH = 30;
const HEX_HEIGHT = 34;
/** Horizontal advance per hex: 3/4 of the width interlocks a honeycomb row. */
const HEX_STEP = HEX_WIDTH * 0.75;
const HEX_LIGHT_STAGGER_MS = 105;

const BRAND_GRADIENT: readonly [string, string, string] = [
  colors.success,
  colors.primary,
  colors.primaryDim,
];

/** Flat-top hexagon points, normalised to HEX_WIDTH × HEX_HEIGHT. */
const HEX_POINTS = (() => {
  const w = HEX_WIDTH;
  const h = HEX_HEIGHT;
  return [
    [w * 0.25, 0],
    [w * 0.75, 0],
    [w, h * 0.5],
    [w * 0.75, h],
    [w * 0.25, h],
    [0, h * 0.5],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');
})();

export interface RunnerIntroProps {
  /** Caption under the wordmark. Defaults to the boot-gate copy. */
  caption?: string;
  style?: ViewStyle;
  testID?: string;
}

export function RunnerIntro({
  caption = 'Bölgen hazırlanıyor…',
  style,
  testID,
}: RunnerIntroProps) {
  /** Drives the whole stride cycle: 0 → 1 → 0, forever. */
  const stride = useSharedValue(0);
  /** One-shot reveal, 0 → 1. */
  const reveal = useSharedValue(0);

  useEffect(() => {
    stride.value = withRepeat(
      withTiming(1, { duration: STRIDE_MS, easing: Easing.linear }),
      -1,
      false,
    );
    reveal.value = withDelay(
      120,
      withTiming(1, { duration: 620, easing: Easing.out(Easing.cubic) }),
    );
  }, [reveal, stride]);

  /**
   * The stride angle, in radians. Legs and arms all read this one value with
   * different phase offsets, which is what keeps the gait coherent.
   */
  const theta = useDerivedValue(() => stride.value * Math.PI * 2);

  const bodyStyle = useAnimatedStyle(() => {
    // Two bounces per stride — the body rises as each leg drives off.
    const bob = Math.abs(Math.sin(theta.value)) * 5;
    return {
      opacity: reveal.value,
      transform: [
        { translateY: -bob },
        // A real runner drifts a little side to side over the planted foot.
        { translateX: Math.sin(theta.value) * 1.6 },
        { scale: 0.94 + reveal.value * 0.06 },
      ],
    };
  });

  // The contact shadow tightens and darkens as the runner comes down.
  const shadowStyle = useAnimatedStyle(() => {
    const bob = Math.abs(Math.sin(theta.value));
    return {
      opacity: reveal.value * (0.75 - bob * 0.4),
      transform: [{ scaleX: 1 - bob * 0.25 }],
    };
  });

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(reveal.value, [0.35, 1], [0, 1], 'clamp'),
    transform: [
      { translateY: interpolate(reveal.value, [0.35, 1], [14, 0], 'clamp') },
    ],
  }));

  const captionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(reveal.value, [0.7, 1], [0, 1], 'clamp'),
  }));

  return (
    <View style={[styles.root, style]} testID={testID}>
      <View style={styles.stage}>
        <HexTrail stride={stride} />

        <Animated.View style={[styles.shadow, shadowStyle]} />

        <Animated.View style={[styles.runner, bodyStyle]}>
          <Runner theta={theta} />
        </Animated.View>

        <View style={styles.ground} />
      </View>

      <Animated.View style={wordmarkStyle}>
        <LinearGradient
          colors={BRAND_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.wordmarkPlate}
        >
          <Text style={styles.wordmark}>KOŞFET</Text>
        </LinearGradient>
      </Animated.View>

      <Animated.Text style={[styles.tagline, wordmarkStyle]}>
        Koş. Keşfet. Fethet.
      </Animated.Text>

      <Animated.Text style={[styles.caption, captionStyle]}>
        {caption}
      </Animated.Text>
    </View>
  );
}

/* ------------------------------------------------------------------ runner */

/**
 * Gait constants, in degrees. Positive rotation swings a limb backwards
 * (the runner faces right), which is why knee flexion is positive and elbow
 * flexion is negative.
 */
const TORSO_LEAN = 10;
const HIP_SWING = 34;
const HIP_CENTRE = -6;
/** A knee never hyperextends: flexion is clamped to one direction, 6°–78°. */
const KNEE_MIN = 6;
const KNEE_MAX = 78;
/**
 * Phase offset that puts peak knee flexion in mid-swing rather than in stance.
 * Verified by forward-kinematics: with this value the foot stays low (planted)
 * while the hip rotates from front to back, and lifts clear only during
 * recovery — the opposite of what a naive in-phase knee produces.
 */
const KNEE_LAG = 0.34;
/**
 * Sharpens the flexion curve. A raw cosine keeps the knee half-bent all the way
 * round; raising it to a power holds the leg near-straight through stance and
 * concentrates the bend into the swing, which is what a stride actually does.
 */
const KNEE_SHARPNESS = 1.6;
const ANKLE_SWING = 14;
const ANKLE_CENTRE = -8;
const ARM_SWING = 26;
const ARM_CENTRE = -8;
/** Runners hold a roughly fixed ~80° elbow; it only breathes a little. */
const ELBOW_CENTRE = -78;
const ELBOW_SWING = 11;

/**
 * Side-view runner. Every joint is a nested `Animated.View` whose
 * `transformOrigin` sits on the joint, so rotating a parent carries its child
 * limb exactly as a hinge would — rotate the thigh and the shin and foot follow.
 *
 * The gait is driven by one angle, `theta`, read at different phase offsets:
 * the two legs are half a cycle apart and each arm mirrors the opposite leg,
 * which is what separates a run from a march.
 */
function Runner({ theta }: { theta: SharedValue<number> }) {
  const hipNear = useSwing(theta, 0, HIP_SWING, HIP_CENTRE);
  const hipFar = useSwing(theta, Math.PI, HIP_SWING, HIP_CENTRE);
  const kneeNear = useFlex(theta, KNEE_LAG, KNEE_MIN, KNEE_MAX);
  const kneeFar = useFlex(theta, KNEE_LAG + Math.PI, KNEE_MIN, KNEE_MAX);
  const ankleNear = useSwing(theta, 0.9, ANKLE_SWING, ANKLE_CENTRE);
  const ankleFar = useSwing(theta, 0.9 + Math.PI, ANKLE_SWING, ANKLE_CENTRE);

  // Opposite arm, opposite leg.
  const shoulderNear = useSwing(theta, Math.PI, ARM_SWING, ARM_CENTRE);
  const shoulderFar = useSwing(theta, 0, ARM_SWING, ARM_CENTRE);
  const elbowNear = useSwing(theta, Math.PI + 0.5, ELBOW_SWING, ELBOW_CENTRE);
  const elbowFar = useSwing(theta, 0.5, ELBOW_SWING, ELBOW_CENTRE);

  // The trunk counter-rotates a touch against the arms, twice per stride.
  const torsoStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${TORSO_LEAN + Math.sin(theta.value * 2) * 2}deg` }],
  }));

  // The head stays the steadiest part of a runner — it lags the body's bounce.
  const headStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.sin(theta.value * 2 + 0.9) * 1.6 }],
  }));

  return (
    <View style={styles.rig}>
      {/* Far side first, dimmed, so the near side reads as closer to camera. */}
      <Limb root={[styles.shoulder, styles.far]} rotation={shoulderFar}>
        <View style={styles.upperArm} />
        <Limb root={[styles.elbow, styles.far]} rotation={elbowFar}>
          <View style={styles.forearm} />
        </Limb>
      </Limb>

      <Limb root={[styles.hip, styles.far]} rotation={hipFar}>
        <View style={styles.thigh} />
        <Limb root={[styles.knee]} rotation={kneeFar}>
          <View style={styles.shin} />
          <Limb root={[styles.ankle]} rotation={ankleFar}>
            <View style={styles.foot} />
          </Limb>
        </Limb>
      </Limb>

      <Animated.View style={[styles.torso, torsoStyle]}>
        <View style={styles.chest} />
        <View style={styles.pelvis} />
      </Animated.View>

      <Animated.View style={[styles.headGroup, headStyle]}>
        <View style={styles.neck} />
        <View style={styles.head} />
      </Animated.View>

      <Limb root={[styles.shoulder]} rotation={shoulderNear}>
        <View style={styles.upperArm} />
        <Limb root={[styles.elbow]} rotation={elbowNear}>
          <View style={styles.forearm} />
        </Limb>
      </Limb>

      <Limb root={[styles.hip]} rotation={hipNear}>
        <View style={styles.thigh} />
        <Limb root={[styles.knee]} rotation={kneeNear}>
          <View style={styles.shin} />
          <Limb root={[styles.ankle]} rotation={ankleNear}>
            <View style={styles.foot} />
          </Limb>
        </Limb>
      </Limb>
    </View>
  );
}

/** A hinged segment: positioned at its joint, rotating about that joint. */
function Limb({
  root,
  rotation,
  children,
}: {
  root: StyleProp<ViewStyle>[];
  rotation: AnimatedStyle<ViewStyle>;
  children: React.ReactNode;
}) {
  return (
    <Animated.View style={[styles.limbRoot, ...root, rotation]}>
      {children}
    </Animated.View>
  );
}

/** A joint that swings both ways around `centreDeg` — hips, shoulders, ankles. */
function useSwing(
  theta: SharedValue<number>,
  phase: number,
  amplitudeDeg: number,
  centreDeg: number,
) {
  return useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${centreDeg + Math.sin(theta.value + phase) * amplitudeDeg}deg`,
      },
    ],
  }));
}

/**
 * A joint that only bends one way — knees. Interpolating a raised cosine
 * between `minDeg` and `maxDeg` keeps the angle inside the anatomical range
 * instead of letting the shin swing forward through the leg, which is what a
 * plain sine does and why a naive rig looks like a puppet rather than a runner.
 */
function useFlex(
  theta: SharedValue<number>,
  phase: number,
  minDeg: number,
  maxDeg: number,
) {
  return useAnimatedStyle(() => {
    const cycle = 0.5 - 0.5 * Math.cos(theta.value + phase);
    const shaped = Math.pow(cycle, KNEE_SHARPNESS);
    return {
      transform: [{ rotate: `${minDeg + (maxDeg - minDeg) * shaped}deg` }],
    };
  });
}

/* --------------------------------------------------------------- hex trail */

/**
 * The honeycomb the runner conquers. Each hexagon lights up on a stagger, then
 * the whole row resets with the stride loop — the map filling in, in miniature.
 */
function HexTrail({ stride }: { stride: SharedValue<number> }) {
  const indices = useMemo(
    () => Array.from({ length: HEX_COUNT }, (_, i) => i),
    [],
  );

  return (
    <View style={styles.trail} pointerEvents="none">
      {indices.map((i) => (
        <Hex key={i} index={i} stride={stride} />
      ))}
    </View>
  );
}

function Hex({
  index,
  stride,
}: {
  index: number;
  stride: SharedValue<number>;
}) {
  const lit = useSharedValue(0);

  useEffect(() => {
    lit.value = withDelay(
      260 + index * HEX_LIGHT_STAGGER_MS,
      withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
  }, [index, lit]);

  const animatedStyle = useAnimatedStyle(() => {
    // A slow shimmer keeps the conquered ground alive once it has been claimed.
    const shimmer = 0.82 + Math.sin(stride.value * Math.PI * 2 + index) * 0.18;
    return {
      opacity: lit.value * shimmer,
      transform: [{ scale: 0.6 + lit.value * 0.4 }],
    };
  });

  return (
    <>
      <View
        style={[
          styles.hex,
          {
            left: index * HEX_STEP,
            top: index % 2 === 0 ? 0 : HEX_HEIGHT * 0.5,
          },
        ]}
      >
        <Svg width={HEX_WIDTH} height={HEX_HEIGHT}>
          <Polygon
            points={HEX_POINTS}
            fill="none"
            stroke={withAlpha(colors.border, 0.9)}
            strokeWidth={1}
          />
        </Svg>
      </View>

      <Animated.View
        style={[
          styles.hex,
          {
            left: index * HEX_STEP,
            top: index % 2 === 0 ? 0 : HEX_HEIGHT * 0.5,
          },
          animatedStyle,
        ]}
      >
        <Svg width={HEX_WIDTH} height={HEX_HEIGHT}>
          <Polygon
            points={HEX_POINTS}
            fill={withAlpha(colors.primary, 0.38)}
            stroke={withAlpha(colors.primary, 0.95)}
            strokeWidth={1.5}
          />
        </Svg>
      </Animated.View>
    </>
  );
}

/* ------------------------------------------------------------------ styles */

const TRAIL_WIDTH = (HEX_COUNT - 1) * HEX_STEP + HEX_WIDTH;

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  stage: {
    width: TRAIL_WIDTH,
    height: 150,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: spacing.xl,
  },
  trail: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: TRAIL_WIDTH,
    height: HEX_HEIGHT * 1.5,
  },
  hex: {
    position: 'absolute',
    width: HEX_WIDTH,
    height: HEX_HEIGHT,
  },
  ground: {
    position: 'absolute',
    bottom: HEX_HEIGHT * 0.75,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: withAlpha(colors.primary, 0.25),
  },
  runner: {
    position: 'absolute',
    bottom: HEX_HEIGHT * 0.75,
    alignItems: 'center',
  },

  rig: {
    width: 64,
    height: 104,
  },

  // Head + neck, grouped so they bob together.
  headGroup: {
    position: 'absolute',
    top: 0,
    left: 30,
  },
  head: {
    width: 15,
    height: 16,
    borderRadius: 7.5,
    backgroundColor: colors.primary,
  },
  neck: {
    position: 'absolute',
    top: 13,
    left: 4,
    width: 6,
    height: 8,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },

  // Trunk: a wider chest tapering into a narrower pelvis reads as a body
  // rather than a single stick.
  torso: {
    position: 'absolute',
    top: 18,
    left: 25,
    width: 12,
    height: 36,
    transformOrigin: '50% 100%',
  },
  chest: {
    width: 12,
    height: 22,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    backgroundColor: colors.primary,
  },
  pelvis: {
    width: 9,
    height: 15,
    marginLeft: 1.5,
    borderBottomLeftRadius: 4.5,
    borderBottomRightRadius: 4.5,
    backgroundColor: colors.primary,
  },

  limbRoot: {
    position: 'absolute',
    // Percentages, not keywords: unambiguous and parsed identically on both
    // platforms. The hinge sits at the top-centre of the segment.
    transformOrigin: '50% 0%',
  },
  far: {
    opacity: 0.42,
  },

  shoulder: {
    top: 22,
    left: 27,
  },
  elbow: {
    top: 21,
    left: -0.5,
  },
  hip: {
    top: 51,
    left: 26,
  },
  knee: {
    top: 26,
    left: -0.5,
  },
  ankle: {
    top: 25,
    left: -1,
  },

  // Segments taper from the body outwards, the way a limb actually does.
  upperArm: {
    width: 7,
    height: 23,
    borderRadius: 3.5,
    backgroundColor: colors.primary,
  },
  forearm: {
    width: 6,
    height: 21,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  thigh: {
    width: 9,
    height: 28,
    borderRadius: 4.5,
    backgroundColor: colors.primary,
  },
  shin: {
    width: 7,
    height: 27,
    borderRadius: 3.5,
    backgroundColor: colors.primary,
  },
  foot: {
    width: 13,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },

  shadow: {
    position: 'absolute',
    bottom: HEX_HEIGHT * 0.75 - 3,
    width: 44,
    height: 7,
    borderRadius: 22,
    backgroundColor: withAlpha(colors.primary, 0.22),
  },

  wordmarkPlate: {
    paddingHorizontal: spacing.xxl,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    shadowColor: colors.primary,
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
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
  caption: {
    ...typography.caption,
    color: colors.textFaint,
    letterSpacing: 0.6,
    marginTop: spacing.md,
  },
});

export default RunnerIntro;
