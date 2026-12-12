import React, { useEffect, useState } from 'react';
import { Stack } from 'expo-router/stack';
import { useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { store } from '../store';
import { restoreSession } from '../store/session';
import { selectIsCustomer, selectIsLoggedIn, selectIsPharmacy, selectIsShareholder } from '../store/slices/authSlice';
import { useNotificationTaps } from '../lib/use-notification-taps';
import { AnimatedSplash } from '../components/animated-splash';
import { COLORS } from '../constants/theme';

// keep the native (logo) splash up until the saved login has been read
SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const dispatch = useDispatch();
  const status = useSelector((s) => s.auth.status);
  const loggedIn = useSelector(selectIsLoggedIn);
  const isShareholder = useSelector(selectIsShareholder);
  const isPharmacy = useSelector(selectIsPharmacy);
  const isCustomer = useSelector(selectIsCustomer);
  const [showIntro, setShowIntro] = useState(true);

  useEffect(() => {
    dispatch(restoreSession());
  }, [dispatch]);

  // the animated splash is drawn on top; the native one can go as soon as JS is running
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  const ready = status === 'ready';

  // a pharmacy login always opens its own pharmacy panel
  const router = useRouter();
  const segments = useSegments();
  useEffect(() => {
    if (ready && isPharmacy && segments[0] !== 'pharmacy') router.replace('/pharmacy');
    // a customer login always opens the shop
    if (ready && isCustomer && segments[0] !== 'customer') router.replace('/customer');
  }, [ready, isPharmacy, isCustomer, segments, router]);

  // tapping an order notification opens that order
  useNotificationTaps(ready && (isPharmacy || isCustomer) ? (isPharmacy ? '/pharmacy/' : '/customer/') : null);

  return (
    <>
      <StatusBar style="light" />
      {ready && (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: COLORS.paper }, animation: 'fade' }}>
          {/* shareholder panel: only for a shareholder login */}
          <Stack.Protected guard={isShareholder}>
            <Stack.Screen name="(panel)" />
          </Stack.Protected>
          {/* pharmacy panel: owner / manager / staff of one pharmacy */}
          <Stack.Protected guard={isPharmacy}>
            <Stack.Screen name="pharmacy" />
          </Stack.Protected>
          {/* customer app: members who got membership from a pharmacy */}
          <Stack.Protected guard={isCustomer}>
            <Stack.Screen name="customer" />
          </Stack.Protected>
          {/* login, sign-up, first-time password: only when logged out */}
          <Stack.Protected guard={!loggedIn}>
            <Stack.Screen name="login" />
            <Stack.Screen name="set-password" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="register" options={{ animation: 'slide_from_right' }} />
          </Stack.Protected>
        </Stack>
      )}
      {showIntro && <AnimatedSplash ready={ready} onFinish={() => setShowIntro(false)} />}
    </>
  );
}

export default function RootLayout() {
  return (
    <Provider store={store}>
      <KeyboardProvider>
        <RootNavigator />
      </KeyboardProvider>
    </Provider>
  );
}
