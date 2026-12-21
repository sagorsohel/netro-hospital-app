import React from 'react';
import { Stack } from 'expo-router/stack';
import { COLORS } from '../../constants/theme';

/** Delivery rider panel: My Orders / Open / Cash / Profile tabs, plus order delivery screen on top */
export default function RiderLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.paper } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="order/[id]" options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}
