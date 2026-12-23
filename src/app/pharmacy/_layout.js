import React, { useEffect } from 'react';
import { Stack } from 'expo-router/stack';
import { useDispatch } from 'react-redux';
import { useGetPharmacyMeQuery } from '../../store/api/pharmacyApi';
import { pharmacyProfileUpdated } from '../../store/slices/authSlice';
import { saveSessionPatch } from '../../store/session';
import { COLORS } from '../../constants/theme';

/** Pharmacy panel: bottom tabs + the Add medicine screen on top */
export default function PharmacyLayout() {
  const dispatch = useDispatch();
  // keep staff permissions and pharmacy profile (name, address, phone, logo) always in sync
  const { data } = useGetPharmacyMeQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  useEffect(() => {
    if (!data?.user) return;
    const patch = { user: { role: data.user.role, name: data.user.name, permissions: data.user.permissions ?? null }, pharmacy: data.pharmacy || undefined };
    dispatch(pharmacyProfileUpdated(patch));
    dispatch(saveSessionPatch(patch));
  }, [data, dispatch]);

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.paper } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="add-medicine" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="sales" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="sale/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="orders" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="order/[id]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="attendance" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="attendance-admin" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}
