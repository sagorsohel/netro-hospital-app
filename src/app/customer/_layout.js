import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router/stack';
import { useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import * as Notifications from 'expo-notifications';
import { baseApi } from '../../store/api/baseApi';
import { useGetCustomerMeQuery, useGetMyOrdersQuery } from '../../store/api/customerApi';
import { customerProfileUpdated } from '../../store/slices/authSlice';
import { saveCustomerPatch } from '../../store/session';
import { pushSupported } from '../../lib/push';
import { taka } from '../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../constants/theme';
import { useMedicineAlarms } from '../../lib/use-medicine-alarms';
import { MedicineAlarm } from '../../components/medicine-alarm';

/** Customer app: Order / Orders / Medicine / Profile tabs, plus order tracking on top */
export default function CustomerLayout() {
  const dispatch = useDispatch();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const { data } = useGetCustomerMeQuery(undefined, { refetchOnMountOrArgChange: 60, refetchOnFocus: true });
  // keep checking running orders so a sent price shows up fast even without push (e.g. Expo Go / web)
  const { data: activeRes } = useGetMyOrdersQuery({ status: 'active' }, { pollingInterval: 6000, refetchOnFocus: true });
  const [dismissedId, setDismissedId] = useState(null);

  useEffect(() => {
    if (!data) return;
    dispatch(customerProfileUpdated(data));
    dispatch(saveCustomerPatch(data));
  }, [data, dispatch]);

  // the instant a push arrives while the app is open, refresh orders so the price shows right away
  useEffect(() => {
    if (!pushSupported) return undefined;
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const d = n?.request?.content?.data;
      if (d?.type === 'points') dispatch(baseApi.util.invalidateTags(['CuMe', 'CuPoints']));
      if (d?.type === 'order_status' || d?.orderId) {
        dispatch(baseApi.util.invalidateTags(['CuOrders']));
        if (d?.status === 'priced') setDismissedId(null);
      }
    });
    return () => sub.remove();
  }, [dispatch]);

  const pricedOrder = (activeRes?.data || []).find((o) => o.status === 'priced');
  const onOrderScreen = segments[1] === 'order' || segments[2] === 'orders';
  const showBanner = pricedOrder && !onOrderScreen && dismissedId !== `${pricedOrder.id}:${pricedOrder.updatedAt || pricedOrder.total}`;

  // medicine alarms set by the main branch
  const { alarm, closeAlarm } = useMedicineAlarms();

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.paper } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="order/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="points" options={{ animation: 'slide_from_right' }} />
      </Stack>

      {showBanner ? (
        <View style={[styles.bannerWrap, { top: insets.top + 8 }]}>
          <Pressable
            onPress={() => router.push({ pathname: '/customer/order/[id]', params: { id: pricedOrder.id } })}
            style={[styles.banner, SHADOW.float]}
            accessibilityRole="button"
          >
            <View style={styles.bannerIcon}>
              <Ionicons name="pricetag" size={18} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>দাম এসেছে · {taka(pricedOrder.total, 0)}</Text>
              <Text style={styles.bannerSub}>#{pricedOrder.orderNo} — ট্যাপ করে বিল দেখুন ও কনফার্ম করুন</Text>
            </View>
            <Pressable
              onPress={(e) => {
                e.stopPropagation?.();
                setDismissedId(`${pricedOrder.id}:${pricedOrder.updatedAt || pricedOrder.total}`);
              }}
              hitSlop={10}
              accessibilityLabel="Dismiss"
            >
              <Ionicons name="close" size={18} color={COLORS.slate500} />
            </Pressable>
          </Pressable>
        </View>
      ) : null}

      <MedicineAlarm alarm={alarm} onClose={closeAlarm} />
    </>
  );
}

const styles = StyleSheet.create({
  bannerWrap: { position: 'absolute', left: 14, right: 14, zIndex: 50 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.amberSoft,
    borderWidth: 1.5,
    borderColor: COLORS.amber,
  },
  bannerIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.amber, alignItems: 'center', justifyContent: 'center' },
  bannerTitle: { fontSize: 14, fontWeight: '900', color: '#92400e' },
  bannerSub: { fontSize: 11.5, fontWeight: '600', color: COLORS.slate700, marginTop: 1 },
});
