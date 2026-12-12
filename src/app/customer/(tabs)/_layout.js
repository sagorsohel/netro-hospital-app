import React from 'react';
import Tabs from 'expo-router/js-tabs';
import { useSelector } from 'react-redux';
import { CurvyTabBar } from '../../../components/curvy-tab-bar';
import { selectCartCount } from '../../../store/slices/cartSlice';
import { COLORS } from '../../../constants/theme';

export default function CustomerTabs() {
  const cartCount = useSelector(selectCartCount);
  return (
    <Tabs tabBar={(props) => <CurvyTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.paper } }}>
      <Tabs.Screen name="index" options={{ title: 'Shop', tabMeta: { on: 'storefront', off: 'storefront-outline', label: 'Shop' } }} />
      <Tabs.Screen name="cart" options={{ title: 'Cart', tabMeta: { on: 'bag-handle', off: 'bag-handle-outline', label: 'Cart', badge: cartCount } }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders', tabMeta: { on: 'receipt', off: 'receipt-outline', label: 'Orders' } }} />
      <Tabs.Screen name="reminders" options={{ title: 'Medicine', tabMeta: { on: 'alarm', off: 'alarm-outline', label: 'Medicine' } }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabMeta: { on: 'person-circle', off: 'person-circle-outline', label: 'Profile' } }} />
    </Tabs>
  );
}
