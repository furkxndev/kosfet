import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HapticTab } from '@/components/haptic-tab';
import { useFriendRequests } from '@/src/hooks/useFriends';
import { colors, spacing, withAlpha } from '@/src/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_BAR_HEIGHT = 56;
const MAX_BADGE_COUNT = 99;

function tabIcon(name: IoniconName, outline: IoniconName) {
  return function TabIcon({ color, focused, size }: {
    color: string;
    focused: boolean;
    size: number;
  }) {
    return <Ionicons name={focused ? name : outline} size={size ?? 24} color={color} />;
  };
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { data: incomingRequests } = useFriendRequests('incoming');

  const pendingCount = incomingRequests?.length ?? 0;
  const friendsBadge =
    pendingCount > 0
      ? pendingCount > MAX_BADGE_COUNT
        ? `${MAX_BADGE_COUNT}+`
        : pendingCount
      : undefined;

  const isIOS = Platform.OS === 'ios';
  const bottomInset = insets.bottom;

  const tabBarStyle: ViewStyle = {
    ...styles.tabBar,
    height: TAB_BAR_HEIGHT + bottomInset,
    paddingBottom: bottomInset > 0 ? bottomInset : spacing.sm,
    backgroundColor: isIOS ? withAlpha(colors.surface, 0.94) : colors.surface,
    ...(isIOS ? styles.tabBarFloating : null),
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle,
        tabBarItemStyle: styles.tabBarItem,
        tabBarLabelStyle: styles.tabBarLabel as TextStyle,
        tabBarBadgeStyle: styles.tabBarBadge as TextStyle,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Harita',
          tabBarAccessibilityLabel: 'Harita sekmesi',
          tabBarIcon: tabIcon('map', 'map-outline'),
        }}
      />
      <Tabs.Screen
        name="leaderboard"
        options={{
          title: 'Sıralama',
          tabBarAccessibilityLabel: 'Sıralama sekmesi',
          tabBarIcon: tabIcon('trophy', 'trophy-outline'),
        }}
      />
      <Tabs.Screen
        name="friends"
        options={{
          title: 'Arkadaşlar',
          tabBarAccessibilityLabel: 'Arkadaşlar sekmesi',
          tabBarBadge: friendsBadge,
          tabBarIcon: tabIcon('people', 'people-outline'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profil',
          tabBarAccessibilityLabel: 'Profil sekmesi',
          tabBarIcon: tabIcon('person-circle', 'person-circle-outline'),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    elevation: 0,
    paddingTop: spacing.sm,
  },
  // Translucent, content scrolls underneath (iOS only).
  tabBarFloating: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabBarItem: {
    paddingVertical: 0,
  },
  tabBarLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
    marginTop: 2,
  },
  tabBarBadge: {
    backgroundColor: colors.accent,
    color: colors.textInverse,
    fontSize: 10.5,
    fontWeight: '700',
    minWidth: 18,
    lineHeight: 16,
  },
});
