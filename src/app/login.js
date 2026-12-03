import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { CurvedHeader } from '../components/curves';
import { useLoginMutation } from '../store/api/shareholderApi';
import { saveLogin } from '../store/session';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const [login, { isLoading }] = useLoginMutation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState(null);
  const [error, setError] = useState('');
  const passwordRef = useRef(null);

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    try {
      const res = await login({ email, password }).unwrap();
      if (res?.user?.role !== 'shareholder') {
        setError('This app is only for Netro shareholders. Please use your shareholder login.');
        return;
      }
      // Stack.Protected switches to the shareholder panel as soon as this is saved
      await dispatch(saveLogin({ token: res.token, user: res.user }));
    } catch (e) {
      setError(e?.message || 'Login failed. Please try again.');
    }
  };

  return (
    // scrolls the focused field (and the Sign in button) above the keyboard on every phone
    <KeyboardAwareScrollView
      style={styles.root}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={110}
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
        <CurvedHeader height={330 + insets.top} variant="wave">
          <View style={[styles.hero, { paddingTop: insets.top + 34 }]}>
            <View style={styles.logoRing}>
              <View style={styles.logoCircle}>
                <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
              </View>
            </View>
            <Text style={styles.heroTitle}>Welcome back</Text>
            <Text style={styles.heroSub}>Sign in to your shareholder account</Text>
            <Text style={styles.heroBangla}>শেয়ারহোল্ডার লগইন</Text>
          </View>
        </CurvedHeader>

        <View style={styles.body}>
          <View style={[styles.card, SHADOW.float]}>
            {/* curvy accent on the card corner */}
            <View style={styles.cardAccent} />

            <Text style={styles.label}>Email</Text>
            <View style={[styles.field, focused === 'email' && styles.fieldOn]}>
              <Ionicons name="mail-outline" size={19} color={focused === 'email' ? COLORS.primary : COLORS.slate400} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={COLORS.slate400}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="email"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
                style={styles.input}
                accessibilityLabel="Email"
              />
            </View>

            <Text style={[styles.label, { marginTop: 16 }]}>Password</Text>
            <View style={[styles.field, focused === 'password' && styles.fieldOn]}>
              <Ionicons name="lock-closed-outline" size={19} color={focused === 'password' ? COLORS.primary : COLORS.slate400} />
              <TextInput
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                placeholder="Your password"
                placeholderTextColor={COLORS.slate400}
                secureTextEntry={!showPassword}
                textContentType="password"
                autoComplete="password"
                returnKeyType="go"
                onSubmitEditing={submit}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
                style={styles.input}
                accessibilityLabel="Password"
              />
              <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10} accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={COLORS.slate500} />
              </Pressable>
            </View>

            {error ? (
              <View style={styles.error} accessibilityLiveRegion="polite">
                <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={submit}
              disabled={isLoading}
              accessibilityRole="button"
              style={({ pressed }) => [styles.button, (pressed || isLoading) && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}
            >
              {isLoading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Text style={styles.buttonText}>Sign in</Text>
                  <View style={styles.buttonArrow}>
                    <Ionicons name="arrow-forward" size={17} color={COLORS.primary} />
                  </View>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.note}>
            <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.primary} />
            <Text style={styles.noteText}>
              Your login is given by Netro Hospital. Forgot it? Contact the hospital office to reset your password.
            </Text>
          </View>
        </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  hero: { alignItems: 'center', paddingHorizontal: 24 },
  logoRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 1.5,
    borderColor: 'rgba(255,253,208,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOW.float,
  },
  logo: { width: 86, height: 86 },
  heroTitle: { marginTop: 18, color: COLORS.white, fontSize: 26, fontWeight: '800' },
  heroSub: { marginTop: 4, color: 'rgba(255,255,255,0.82)', fontSize: 14 },
  heroBangla: { marginTop: 2, color: COLORS.cream, fontSize: 13, opacity: 0.85 },
  body: { paddingHorizontal: 20, marginTop: -28 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.xl,
    borderTopLeftRadius: 44,
    borderBottomRightRadius: 44,
    padding: 22,
    paddingTop: 26,
    overflow: 'hidden',
  },
  cardAccent: {
    position: 'absolute',
    right: -40,
    top: -40,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: COLORS.primarySoft,
  },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.slate700, marginBottom: 8 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: COLORS.slate50,
    borderWidth: 1.5,
    borderColor: COLORS.slate200,
  },
  fieldOn: { borderColor: COLORS.primary, backgroundColor: COLORS.white },
  input: { flex: 1, fontSize: 15, color: COLORS.dark, height: '100%' },
  error: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    marginTop: 16,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.accentSoft,
  },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  button: {
    marginTop: 22,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    ...SHADOW.card,
  },
  buttonText: { color: COLORS.white, fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
  buttonArrow: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', gap: 8, marginTop: 20, paddingHorizontal: 8 },
  noteText: { flex: 1, fontSize: 12.5, color: COLORS.slate500, lineHeight: 18 },
});
