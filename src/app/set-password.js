import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CurvedHeader } from '../components/curves';
import { useCustomerSetPasswordMutation } from '../store/api/customerApi';
import { saveLogin } from '../store/session';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

/**
 * First time for a member: the pharmacy gave membership to this phone number.
 * The member types the phone, the Member ID (on the card / cash memo) and a new password.
 */
export default function SetPasswordScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const dispatch = useDispatch();
  const params = useLocalSearchParams();
  const [setPassword, { isLoading }] = useCustomerSetPasswordMutation();
  const [phone, setPhone] = useState(typeof params.phone === 'string' ? params.phone : '');
  const [code, setCode] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [show, setShow] = useState(false);
  const [focused, setFocused] = useState(null);
  const [error, setError] = useState('');
  const codeRef = useRef(null);
  const passRef = useRef(null);
  const pass2Ref = useRef(null);

  const submit = async () => {
    setError('');
    if (!phone.trim() || !code.trim()) return setError('Enter your phone number and Member ID.');
    if (pass.length < 6) return setError('Password must be at least 6 characters.');
    if (pass !== pass2) return setError('The two passwords are not the same.');
    try {
      const res = await setPassword({ phone, memberCode: code, password: pass }).unwrap();
      await dispatch(saveLogin({ kind: 'customer', token: res.token, user: res.user }));
      router.replace('/customer');
    } catch (e) {
      setError(e?.message || 'Could not set the password. Please try again.');
    }
  };

  const field = (key, icon, props) => (
    <View style={[styles.field, focused === key && styles.fieldOn]}>
      <Ionicons name={icon} size={19} color={focused === key ? COLORS.primary : COLORS.slate400} />
      <TextInput
        placeholderTextColor={COLORS.slate400}
        onFocus={() => setFocused(key)}
        onBlur={() => setFocused(null)}
        style={styles.input}
        {...props}
      />
    </View>
  );

  return (
    <KeyboardAwareScrollView
      style={styles.root}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}
      keyboardShouldPersistTaps="handled"
      bottomOffset={110}
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
      <CurvedHeader height={250 + insets.top} variant="wave">
        <View style={[styles.hero, { paddingTop: insets.top + 12 }]}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} style={styles.back} hitSlop={10} accessibilityLabel="Back">
            <Ionicons name="chevron-back" size={22} color={COLORS.white} />
          </Pressable>
          <View style={styles.keyCircle}>
            <Ionicons name="key" size={34} color={COLORS.primary} />
          </View>
          <Text style={styles.heroTitle}>Set your password</Text>
          <Text style={styles.heroSub}>প্রথমবার পাসওয়ার্ড সেট করুন</Text>
        </View>
      </CurvedHeader>

      <View style={styles.body}>
        <View style={[styles.card, SHADOW.float]}>
          <View style={styles.help}>
            <Ionicons name="card-outline" size={18} color={COLORS.secondary} />
            <Text style={styles.helpText}>
              The pharmacy gave you a <Text style={{ fontWeight: '800' }}>Member ID</Text> (like CUST-1-0042). It is on your membership card or cash memo.
            </Text>
          </View>

          <Text style={styles.label}>Phone number</Text>
          {field('phone', 'call-outline', {
            value: phone,
            onChangeText: setPhone,
            placeholder: '017…',
            keyboardType: 'phone-pad',
            returnKeyType: 'next',
            onSubmitEditing: () => codeRef.current?.focus(),
            accessibilityLabel: 'Phone number',
          })}

          <Text style={[styles.label, { marginTop: 16 }]}>Member ID</Text>
          {field('code', 'card-outline', {
            ref: codeRef,
            value: code,
            onChangeText: (v) => setCode(v.toUpperCase()),
            placeholder: 'CUST-1-0042',
            autoCapitalize: 'characters',
            autoCorrect: false,
            returnKeyType: 'next',
            onSubmitEditing: () => passRef.current?.focus(),
            accessibilityLabel: 'Member ID',
          })}

          <Text style={[styles.label, { marginTop: 16 }]}>New password</Text>
          <View style={[styles.field, focused === 'pass' && styles.fieldOn]}>
            <Ionicons name="lock-closed-outline" size={19} color={focused === 'pass' ? COLORS.primary : COLORS.slate400} />
            <TextInput
              ref={passRef}
              value={pass}
              onChangeText={setPass}
              placeholder="At least 6 characters"
              placeholderTextColor={COLORS.slate400}
              secureTextEntry={!show}
              textContentType="newPassword"
              autoComplete="password-new"
              returnKeyType="next"
              onSubmitEditing={() => pass2Ref.current?.focus()}
              onFocus={() => setFocused('pass')}
              onBlur={() => setFocused(null)}
              style={styles.input}
              accessibilityLabel="New password"
            />
            <Pressable onPress={() => setShow((v) => !v)} hitSlop={10} accessibilityLabel={show ? 'Hide password' : 'Show password'}>
              <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={19} color={COLORS.slate500} />
            </Pressable>
          </View>

          <Text style={[styles.label, { marginTop: 16 }]}>Type it again</Text>
          {field('pass2', 'lock-closed-outline', {
            ref: pass2Ref,
            value: pass2,
            onChangeText: setPass2,
            placeholder: 'Same password',
            secureTextEntry: !show,
            returnKeyType: 'go',
            onSubmitEditing: submit,
            accessibilityLabel: 'Repeat password',
          })}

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
            style={({ pressed }) => [styles.button, (pressed || isLoading) && { opacity: 0.85 }]}
          >
            {isLoading ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.buttonText}>Save password & sign in</Text>}
          </Pressable>
        </View>

        <View style={styles.note}>
          <Ionicons name="information-circle-outline" size={16} color={COLORS.primary} />
          <Text style={styles.noteText}>
            No Member ID?{' '}
            <Text style={{ color: COLORS.primary, fontWeight: '800' }} onPress={() => router.replace({ pathname: '/register', params: phone ? { phone } : {} })}>
              Create a new account
            </Text>{' '}
            instead.
          </Text>
        </View>
      </View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  hero: { alignItems: 'center', paddingHorizontal: 24 },
  back: { position: 'absolute', left: 14, top: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  keyCircle: { marginTop: 26, width: 76, height: 76, borderRadius: 38, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.float },
  heroTitle: { marginTop: 14, color: COLORS.white, fontSize: 24, fontWeight: '800' },
  heroSub: { marginTop: 3, color: COLORS.cream, fontSize: 13, opacity: 0.9 },
  body: { paddingHorizontal: 20, marginTop: -28 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.xl, borderTopLeftRadius: 44, borderBottomRightRadius: 44, padding: 22, paddingTop: 24 },
  help: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 16, backgroundColor: COLORS.secondarySoft, marginBottom: 18 },
  helpText: { flex: 1, fontSize: 12.5, lineHeight: 18, color: COLORS.slate700 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.slate700, marginBottom: 8 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 54, paddingHorizontal: 16, borderRadius: 18, backgroundColor: COLORS.slate50, borderWidth: 1.5, borderColor: COLORS.slate200 },
  fieldOn: { borderColor: COLORS.primary, backgroundColor: COLORS.white },
  input: { flex: 1, fontSize: 15, color: COLORS.dark, height: '100%' },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 16, padding: 12, borderRadius: 14, backgroundColor: COLORS.accentSoft },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  button: { marginTop: 22, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  buttonText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  note: { flexDirection: 'row', gap: 8, marginTop: 18, paddingHorizontal: 8 },
  noteText: { flex: 1, fontSize: 12.5, color: COLORS.slate500, lineHeight: 18 },
});
