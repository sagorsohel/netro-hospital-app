import React from 'react';
import Tabs from 'expo-router/js-tabs';
import { CurvyTabBar } from '../../components/curvy-tab-bar';
import { COLORS } from '../../constants/theme';

/** Shareholder panel: Dashboard + Profile with the floating curvy bottom bar */
export default function PanelLayout() {
  return (
    <Tabs
      tabBar={(props) => <CurvyTabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.paper } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="details" options={{ title: 'Details' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
