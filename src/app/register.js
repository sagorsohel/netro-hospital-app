import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CurvedHeader } from '../components/curves';
import { useCustomerRegisterMutation } from '../store/api/customerApi';
import { saveLogin } from '../store/session';
import { phoneDigits } from '../lib/pharmacy';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

/** New customer account from the app: name, mobile, password (address optional) -> straight into the shop */
export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const dispatch = useDispatch();
  const params = useLocalSearchParams();
  const [register, { isLoading }] = useCustomerRegisterMutation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState(typeof params.phone === 'string' ? params.phone : '');
  const [address, setAddress] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [show, setShow] = useState(false);
  const [focused, setFocused] = useState(null);
  const [error, setError] = useState(null); // { text, action? }
  const phoneRef = useRef(null);
  const addrRef = useRef(null);
  const passRef = useRef(null);
  const pass2Ref = useRef(null);

  const submit = async () => {
    setError(null);
    if (name.trim().length < 2) return setError({ text: 'Write your name.' });
    if (!/^01[3-9]\d{8}$/.test(phoneDigits(phone))) return setError({ text: 'Write a correct mobile number, like 017XXXXXXXX.' });
    if (pass.length < 6) return setError({ text: 'Password must be at least 6 characters.' });
    if (pass !== pass2) return setError({ text: 'The two passwords are not the same.' });
    try {
      const res = await register({ name, phone, password: pass, address }).unwrap();
      await dispatch(saveLogin({ kind: 'customer', token: res.token, user: res.user }));
      router.replace('/customer');
    } catch (e) {
      if (e?.code === 'MEMBER_SET_PASSWORD') {
        setError({ text: e.message, action: { label: 'Set password with Member ID', go: () => router.replace({ pathname: '/set-password', params: { phone: phone.trim() } }) } });
      } else if (e?.code === 'ACCOUNT_EXISTS') {
        setError({ text: e.message, action: { label: 'Go to login', go: () => router.replace('/login') } });
      } else {
        setError({ text: e?.message || 'Could not create the account. Please try again.' });
      }
    }
  };

  const Field = ({ k, icon, label, optional, children }) => (
    <>
      <Text style={styles.label}>
        {label}
        {optional ? <Text style={styles.optional}> (optional)</Text> : null}
      </Text>
      <View style={[styles.field, focused === k && styles.fieldOn]}>
        <Ionicons name={icon} size={19} color={focused === k ? COLORS.primary : COLORS.slate400} />
        {children}
      </View>
    </>
  );
  const common = (k) => ({ placeholderTextColor: COLORS.slate400, onFocus: () => setFocused(k), onBlur: () => setFocused(null), style: styles.input });

  return (
    <KeyboardAwareScrollView
      style={styles.root}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={110}
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
      <CurvedHeader height={240 + insets.top} variant="wave">
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} style={styles.back} hitSlop={10} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={COLORS.white} />
          </Pressable>
          <View style={styles.iconCircle}>
            <Ionicons name="person-add" size={32} color={COLORS.primary} />
          </View>
          <Text style={styles.heroTitle}>Create account</Text>
          <Text style={styles.heroSub}>নতুন অ্যাকাউন্ট খুলুন · ঘরে বসে ওষুধ অর্ডার করুন</Text>
        </View>
      </CurvedHeader>

      <View style={styles.body}>
        <View style={[styles.card, SHADOW.float]}>
          {Field({
            k: 'name',
            icon: 'person-outline',
            label: 'Your name',
            children: (
              <TextInput
                {...common('name')}
                value={name}
                onChangeText={setName}
                placeholder="e.g. Rina Akter"
                autoCapitalize="words"
                textContentType="name"
                autoComplete="name"
                returnKeyType="next"
                onSubmitEditing={() => phoneRef.current?.focus()}
                accessibilityLabel="Your name"
              />
            ),
          })}
          <View style={{ height: 14 }} />
          {Field({
            k: 'phone',
            icon: 'call-outline',
            label: 'Mobile number',
            children: (
              <TextInput
                {...common('phone')}
                ref={phoneRef}
                value={phone}
                onChangeText={setPhone}
                placeholder="017XXXXXXXX"
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                autoComplete="tel"
                returnKeyType="next"
                onSubmitEditing={() => addrRef.current?.focus()}
                accessibilityLabel="Mobile number"
              />
            ),
          })}
          <Text style={styles.hint}>You will log in with this number.</Text>
          <View style={{ height: 10 }} />
          {Field({
            k: 'addr',
            icon: 'location-outline',
            label: 'Delivery address',
            optional: true,
            children: (
              <TextInput
                {...common('addr')}
                ref={addrRef}
                value={address}
                onChangeText={setAddress}
                placeholder="House, road, area"
                returnKeyType="next"
                onSubmitEditing={() => passRef.current?.focus()}
                accessibilityLabel="Delivery address"
              />
            ),
          })}
          <View style={{ height: 14 }} />
          {Field({
            k: 'pass',
            icon: 'lock-closed-outline',
            label: 'Password',
            children: (
              <>
                <TextInput
                  {...common('pass')}
                  ref={passRef}
                  value={pass}
                  onChangeText={setPass}
                  placeholder="At least 6 characters"
                  secureTextEntry={!show}
                  textContentType="newPassword"
                  autoComplete="password-new"
                  returnKeyType="next"
                  onSubmitEditing={() => pass2Ref.current?.focus()}
                  accessibilityLabel="Password"
                />
                <Pressable onPress={() => setShow((v) => !v)} hitSlop={10} accessibilityLabel={show ? 'Hide password' : 'Show password'}>
                  <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={19} color={COLORS.slate500} />
                </Pressable>
              </>
            ),
          })}
          <View style={{ height: 14 }} />
          {Field({
            k: 'pass2',
            icon: 'lock-closed-outline',
            label: 'Type the password again',
            children: (
              <TextInput
                {...common('pass2')}
                ref={pass2Ref}
                value={pass2}
                onChangeText={setPass2}
                placeholder="Same password"
                secureTextEntry={!show}
                returnKeyType="go"
                onSubmitEditing={submit}
                accessibilityLabel="Repeat password"
              />
            ),
          })}

          {error ? (
            <View style={styles.error} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
              <View style={{ flex: 1 }}>
                <Text style={styles.errorText}>{error.text}</Text>
                {error.action ? (
                  <Pressable onPress={error.action.go} style={styles.errorAction} accessibilityRole="button">
                    <Text style={styles.errorActionText}>{error.action.label}</Text>
                    <Ionicons name="arrow-forward" size={14} color={COLORS.primaryDeep} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          <Pressable onPress={submit} disabled={isLoading} accessibilityRole="button" style={({ pressed }) => [styles.button, (pressed || isLoading) && { opacity: 0.85 }]}>
            {isLoading ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.buttonText}>Create account</Text>}
          </Pressable>
        </View>

        <Pressable onPress={() => router.replace('/login')} style={styles.loginLink} accessibilityRole="button">
          <Text style={styles.loginText}>
            Already have an account? <Text style={styles.loginBold}>Log in</Text>
          </Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  hero: { alignItems: 'center', paddingHorizontal: 24 },
  back: { position: 'absolute', left: 14, top: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  iconCircle: { marginTop: 22, width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.float },
  heroTitle: { marginTop: 12, color: COLORS.white, fontSize: 24, fontWeight: '800' },
  heroSub: { marginTop: 3, color: COLORS.cream, fontSize: 12.5, opacity: 0.9, textAlign: 'center' },
  body: { paddingHorizontal: 20, marginTop: -28 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.xl, borderTopLeftRadius: 44, borderBottomRightRadius: 44, padding: 22, paddingTop: 24 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.slate700, marginBottom: 8 },
  optional: { fontWeight: '500', color: COLORS.slate400 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 16, borderRadius: 18, backgroundColor: COLORS.slate50, borderWidth: 1.5, borderColor: COLORS.slate200 },
  fieldOn: { borderColor: COLORS.primary, backgroundColor: COLORS.white },
  input: { flex: 1, fontSize: 15, color: COLORS.dark, height: '100%' },
  hint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 5 },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 16, padding: 12, borderRadius: 14, backgroundColor: COLORS.accentSoft },
  errorText: { color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  errorAction: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: COLORS.white },
  errorActionText: { fontSize: 12.5, fontWeight: '800', color: COLORS.primaryDeep },
  button: { marginTop: 22, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  buttonText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  loginLink: { alignItems: 'center', paddingVertical: 18 },
  loginText: { fontSize: 13.5, color: COLORS.slate500 },
  loginBold: { color: COLORS.primary, fontWeight: '800' },
});
