import React from 'react';
import Tabs from 'expo-router/js-tabs';
import { CurvyTabBar } from '../../../components/curvy-tab-bar';
import { COLORS } from '../../../constants/theme';

/** Rider tabs: My Orders, Available orders, Cash handover, Profile */
export default function RiderTabs() {
  return (
    <Tabs tabBar={(props) => <CurvyTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.paper } }}>
      <Tabs.Screen name="index" options={{ title: 'My Orders', tabMeta: { on: 'bicycle', off: 'bicycle-outline', label: 'My Orders' } }} />
      <Tabs.Screen name="available" options={{ title: 'Available', tabMeta: { on: 'cube', off: 'cube-outline', label: 'Open' } }} />
      <Tabs.Screen name="cash" options={{ title: 'Cash', tabMeta: { on: 'wallet', off: 'wallet-outline', label: 'Cash' } }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabMeta: { on: 'person-circle', off: 'person-circle-outline', label: 'Profile' } }} />
    </Tabs>
  );
}
