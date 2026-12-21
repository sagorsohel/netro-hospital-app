import React from 'react';
import Tabs from 'expo-router/js-tabs';
import { CurvyTabBar } from '../../../components/curvy-tab-bar';
import { COLORS } from '../../../constants/theme';

/** Customer tabs: order (prescription photo / medicine names), my orders, medicine reminders, profile */
export default function CustomerTabs() {
  return (
    <Tabs tabBar={(props) => <CurvyTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.paper } }}>
      <Tabs.Screen name="index" options={{ title: 'অর্ডার করুন', tabMeta: { on: 'document-text', off: 'document-text-outline', label: 'অর্ডার করুন' } }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders', tabMeta: { on: 'receipt', off: 'receipt-outline', label: 'Orders' } }} />
      <Tabs.Screen name="reminders" options={{ title: 'Medicine', tabMeta: { on: 'alarm', off: 'alarm-outline', label: 'Medicine' } }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabMeta: { on: 'person-circle', off: 'person-circle-outline', label: 'Profile' } }} />
    </Tabs>
  );
}
