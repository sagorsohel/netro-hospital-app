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
import { useRouter } from 'expo-router';
import { CurvedHeader } from '../components/curves';
import { useLoginMutation } from '../store/api/shareholderApi';
import { usePharmacyLoginMutation } from '../store/api/pharmacyApi';
import { useCustomerLoginMutation } from '../store/api/customerApi';
import { useRiderLoginMutation } from '../store/api/riderApi';
import { saveLogin } from '../store/session';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const router = useRouter();
  const [login, { isLoading: shLoading }] = useLoginMutation();
  const [pharmacyLogin, { isLoading: phLoading }] = usePharmacyLoginMutation();
  const [customerLogin, { isLoading: cuLoading }] = useCustomerLoginMutation();
  const [riderLogin, { isLoading: rdLoading }] = useRiderLoginMutation();
  const isLoading = shLoading || phLoading || cuLoading || rdLoading;
  const [email, setEmail] = useState('');
  const [pharmacyId, setPharmacyId] = useState('');
  const [needPharmacyId, setNeedPharmacyId] = useState(false);
  // email = shareholder login, phone number = pharmacy login
  const isEmail = email.includes('@');
  const looksLikePhone = !isEmail && /^[+\d][\d\s-]{5,}$/.test(email.trim());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState(null);
  const [error, setError] = useState('');
  const passwordRef = useRef(null);

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email or phone number, and your password.');
      return;
    }
    if (!isEmail) {
      // 1) pharmacy owner / manager / staff: the pharmacy is found from the phone number
      let pharmacyError = null;
      try {
        const res = await pharmacyLogin({ phone: email, password, pharmacyId: needPharmacyId ? pharmacyId : undefined }).unwrap();
        await dispatch(saveLogin({ kind: 'pharmacy', token: res.token, user: res.user, pharmacy: res.pharmacy }));
        router.replace('/pharmacy');
        return;
      } catch (e) {
        pharmacyError = e;
      }
      const msg = pharmacyError?.message || '';
      if (/more than one pharmacy/i.test(msg)) {
        setNeedPharmacyId(true);
        setError(msg);
        return;
      }
      if (pharmacyError?.status === 403) {
        setError(msg);
        return;
      }
      // 2) not on a pharmacy team: try the customer (member) login with the same phone + password
      if (!needPharmacyId) {
        try {
          const res = await customerLogin({ phone: email, password }).unwrap();
          await dispatch(saveLogin({ kind: 'customer', token: res.token, user: res.user }));
          router.replace('/customer');
          return;
        } catch (ce) {
          if (ce?.code === 'PASSWORD_NOT_SET') {
            // member who has not chosen a password yet
            router.push({ pathname: '/set-password', params: { phone: email.trim() } });
            return;
          }
          if (ce?.status === 403) {
            setError(ce.message);
            return;
          }
        }
        // 3) not a customer either: try the delivery rider login with phone + password
        try {
          const res = await riderLogin({ phone: email, password }).unwrap();
          await dispatch(saveLogin({ kind: 'rider', token: res.token, user: res.user }));
          router.replace('/rider');
          return;
        } catch (re) {
          if (re?.status === 403) {
            setError(re.message);
            return;
          }
        }
        // 4) not a rider either: try shareholder login with phone + password
        try {
          const res = await login({ email: email.trim(), password }).unwrap();
          if (res?.user?.role === 'shareholder') {
            await dispatch(saveLogin({ kind: 'shareholder', token: res.token, user: res.user }));
            return;
          }
        } catch (se) {
          if (se?.status === 403) {
            setError(se.message);
            return;
          }
        }
      }
      if (/pharmacy id/i.test(msg) && !needPharmacyId) {
        // an older server could not find the pharmacy by itself: ask for the ID once
        setNeedPharmacyId(true);
        setError('Type your Pharmacy ID (e.g. 1001) and sign in again.');
        return;
      }
      setError(msg || 'Login failed. Please try again.');
      return;
    }
    try {
      const res = await login({ email, password }).unwrap();
      if (res?.user?.role !== 'shareholder') {
        setError('This email is not a shareholder account. Pharmacy team: sign in with your phone number.');
        return;
      }
      // Stack.Protected switches to the shareholder panel as soon as this is saved
      await dispatch(saveLogin({ kind: 'shareholder', token: res.token, user: res.user }));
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
            <Text style={styles.heroSub}>Members, pharmacy team, riders and shareholders</Text>
            <Text style={styles.heroBangla}>মেম্বার, ফার্মেসি, রাইডার ও শেয়ারহোল্ডার লগইন</Text>
          </View>
        </CurvedHeader>

        <View style={styles.body}>
          <View style={[styles.card, SHADOW.float]}>
            {/* curvy accent on the card corner */}
            <View style={styles.cardAccent} />

            <Text style={styles.label}>Email or phone number</Text>
            <View style={[styles.field, focused === 'email' && styles.fieldOn]}>
              <Ionicons
                name={looksLikePhone ? 'call-outline' : 'person-outline'}
                size={19}
                color={focused === 'email' ? COLORS.primary : COLORS.slate400}
              />
              <TextInput
                value={email}
                onChangeText={(v) => {
                  setEmail(v);
                  setNeedPharmacyId(false);
                }}
                placeholder="you@example.com or 017…"
                placeholderTextColor={COLORS.slate400}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                autoComplete="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
                style={styles.input}
                accessibilityLabel="Email or phone number"
              />
            </View>
            {needPharmacyId && !isEmail && (
              <>
                <Text style={[styles.label, { marginTop: 16 }]}>Pharmacy ID</Text>
                <View style={[styles.field, focused === 'pid' && styles.fieldOn]}>
                  <Ionicons name="storefront-outline" size={19} color={focused === 'pid' ? COLORS.primary : COLORS.slate400} />
                  <TextInput
                    value={pharmacyId}
                    onChangeText={(v) => setPharmacyId(v.replace(/\D/g, ''))}
                    placeholder="e.g. 1001"
                    placeholderTextColor={COLORS.slate400}
                    keyboardType="number-pad"
                    onFocus={() => setFocused('pid')}
                    onBlur={() => setFocused(null)}
                    style={styles.input}
                    accessibilityLabel="Pharmacy ID"
                  />
                </View>
              </>
            )}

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

          {/* customers: make an account in the app, or finish the membership the pharmacy gave */}
          <Pressable
            onPress={() => router.push({ pathname: '/register', params: looksLikePhone ? { phone: email.trim() } : {} })}
            style={({ pressed }) => [styles.firstTime, styles.signup, SHADOW.card, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            <View style={[styles.firstIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
              <Ionicons name="person-add" size={18} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.firstTitle, { color: COLORS.white }]}>New here? Create an account</Text>
              <Text style={[styles.firstSub, { color: COLORS.cream }]}>নতুন অ্যাকাউন্ট খুলে ওষুধ অর্ডার করুন</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.white} />
          </Pressable>
          <Pressable
            onPress={() => router.push({ pathname: '/set-password', params: looksLikePhone ? { phone: email.trim() } : {} })}
            style={({ pressed }) => [styles.firstTime, { marginTop: 10 }, SHADOW.card, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <View style={styles.firstIcon}>
              <Ionicons name="key" size={18} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.firstTitle}>Got a Member ID? Set your password</Text>
              <Text style={styles.firstSub}>ফার্মেসি থেকে মেম্বারশিপ পেয়েছেন? পাসওয়ার্ড সেট করুন</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />
          </Pressable>

          <View style={styles.note}>
            <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.primary} />
            <Text style={styles.noteText}>
              Forgot your password? Ask the Netro pharmacy counter to reset it.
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
  firstTime: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, backgroundColor: COLORS.white },
  signup: { backgroundColor: COLORS.primaryDeep },
  firstIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  firstTitle: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  firstSub: { fontSize: 12, color: COLORS.slate500, marginTop: 2 },
  note: { flexDirection: 'row', gap: 8, marginTop: 18, paddingHorizontal: 8 },
  noteText: { flex: 1, fontSize: 12.5, color: COLORS.slate500, lineHeight: 18 },
});
