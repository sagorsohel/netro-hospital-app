import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { CurvedHeader } from '../../../components/curves';
import { Card, SectionTitle } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import { useRiderChangePasswordMutation } from '../../../store/api/riderApi';
import { logout } from '../../../store/session';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

export default function RiderProfileScreen() {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const [changePw, { isLoading }] = useRiderChangePasswordMutation();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState(null);

  const savePw = async () => {
    setMsg(null);
    if (!currentPassword || newPassword.length < 6) {
      setMsg({ ok: false, text: 'Enter current password and a new password (min 6 chars).' });
      return;
    }
    try {
      const r = await changePw({ currentPassword, newPassword }).unwrap();
      setMsg({ ok: true, text: r?.message || 'Password changed.' });
      setCurrentPassword('');
      setNewPassword('');
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'Could not change password.' });
    }
  };

  return (
    <View style={styles.root}>
      <CurvedHeader height={170 + insets.top} variant="wave">
        <View style={[styles.hero, { paddingTop: insets.top + 22 }]}>
          <View style={styles.avatar}>
            <Ionicons name="bicycle" size={32} color={COLORS.primary} />
          </View>
          <Text style={styles.name}>{user?.name || 'Rider'}</Text>
          <Text style={styles.phone}>{user?.phone || ''}</Text>
        </View>
      </CurvedHeader>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }} showsVerticalScrollIndicator={false}>
        <Card>
          <SectionTitle icon="key" title="Change password" />
          <TextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            placeholder="Current password"
            placeholderTextColor={COLORS.slate400}
            style={styles.input}
          />
          <TextInput
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="New password (min 6 chars)"
            placeholderTextColor={COLORS.slate400}
            style={[styles.input, { marginTop: 10 }]}
          />
          {msg ? (
            <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]}>
              <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
            </View>
          ) : null}
          <View style={{ marginTop: 14 }}>
            <PrimaryButton title="Save new password" icon="save" loading={isLoading} onPress={savePw} />
          </View>
        </Card>

        <Pressable onPress={() => dispatch(logout())} style={[styles.logout, SHADOW.card]} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={20} color={COLORS.accent} />
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  hero: { alignItems: 'center', paddingHorizontal: 20 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 10, color: COLORS.white, fontSize: 20, fontWeight: '900' },
  phone: { color: 'rgba(255,255,255,0.85)', fontSize: 13.5, marginTop: 2 },
  input: { height: 48, borderRadius: 14, borderWidth: 1, borderColor: COLORS.slate200, backgroundColor: COLORS.slate50, paddingHorizontal: 14, fontSize: 14, color: COLORS.dark },
  msg: { marginTop: 10, padding: 10, borderRadius: RADIUS.md },
  msgText: { fontSize: 12.5, fontWeight: '700' },
  logout: { height: 52, borderRadius: 26, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: COLORS.accent, fontSize: 15, fontWeight: '800' },
});
