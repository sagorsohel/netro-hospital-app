import React from 'react';
import Tabs from 'expo-router/js-tabs';
import { useSelector } from 'react-redux';
import { CurvyTabBar } from '../../../components/curvy-tab-bar';
import { userPermissions } from '../../../lib/pharmacy';
import { COLORS } from '../../../constants/theme';

/** Tabs shown by permission: Home and Profile always; POS and Stock only when allowed */
export default function PharmacyTabs() {
  const user = useSelector((s) => s.auth.user);
  const perms = userPermissions(user);
  const canPos = perms.includes('pos');
  const canStock = perms.includes('inventory') || perms.includes('stock_in');
  return (
    <Tabs tabBar={(props) => <CurvyTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: COLORS.paper } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabMeta: { on: 'home', off: 'home-outline', label: 'Home' } }} />
      <Tabs.Screen name="pos" options={{ title: 'POS', hidden: !canPos, tabMeta: { on: 'cart', off: 'cart-outline', label: 'Sell' } }} />
      <Tabs.Screen name="stock" options={{ title: 'Stock', hidden: !canStock, tabMeta: { on: 'cube', off: 'cube-outline', label: 'Stock' } }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabMeta: { on: 'person-circle', off: 'person-circle-outline', label: 'Profile' } }} />
    </Tabs>
  );
}
