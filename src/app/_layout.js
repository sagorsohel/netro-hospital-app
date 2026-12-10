import React, { useEffect, useState } from 'react';
import { Stack } from 'expo-router/stack';
import { useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { store } from '../store';
import { restoreSession } from '../store/session';
import { selectIsLoggedIn, selectIsPharmacy, selectIsShareholder } from '../store/slices/authSlice';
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
  }, [ready, isPharmacy, segments, router]);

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
          {/* login: only when logged out */}
          <Stack.Protected guard={!loggedIn}>
            <Stack.Screen name="login" />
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
