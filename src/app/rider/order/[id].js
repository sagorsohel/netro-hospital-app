import React, { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import {
  useGetRiderOrderQuery,
  useRiderAcceptMutation,
  useRiderDeliverMutation,
  useRiderPickupMutation,
  useRiderReleaseMutation,
} from '../../../store/api/riderApi';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

export default function RiderOrderDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: o, isLoading, isFetching, error, refetch } = useGetRiderOrderQuery(id, { pollingInterval: 20000, refetchOnFocus: true });
  const [accept, { isLoading: accepting }] = useRiderAcceptMutation();
  const [pickup, { isLoading: picking }] = useRiderPickupMutation();
  const [release, { isLoading: releasing }] = useRiderReleaseMutation();
  const [deliver, { isLoading: delivering }] = useRiderDeliverMutation();

  const [otp, setOtp] = useState('');
  const [msg, setMsg] = useState(null);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/rider'));

  const run = async (fn, fallback) => {
    setMsg(null);
    try {
      const r = await fn();
      setMsg({ ok: true, text: r?.message || 'Done.' });
      if (otp) setOtp('');
    } catch (e) {
      setMsg({ ok: false, text: e?.message || fallback });
      refetch();
    }
  };

  const openMap = () => {
    if (!o?.deliveryLat || !o?.deliveryLng) return;
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${o.deliveryLat},${o.deliveryLng}`).catch(() => {});
  };

  const confirmDelivery = () => {
    const digits = otp.replace(/\D/g, '');
    if (digits.length !== 6) {
      setMsg({ ok: false, text: 'Enter the 6-digit code from the customer.' });
      return;
    }
    run(() => deliver({ id, otp: digits }).unwrap(), 'Wrong code or failed to confirm.');
  };

  const canTake = o && !o.mine && ['confirmed', 'packed'].includes(o.status);
  const canPickup = o && o.mine && ['confirmed', 'packed'].includes(o.status);
  const canDeliver = o && o.mine && o.status === 'out_for_delivery';

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={back} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{o ? `#${o.orderNo}` : 'Delivery'}</Text>
          {o ? <Text style={styles.sub}>{o.statusLabel}</Text> : null}
        </View>
      </View>

      {isLoading ? (
        <LoadingState label="অর্ডার লোড হচ্ছে…" />
      ) : error || !o ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error?.message || 'Order not found.'} onRetry={refetch} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 14 }}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
          showsVerticalScrollIndicator={false}
        >
          {/* collect amount banner */}
          <View style={styles.amountCard}>
            <Text style={styles.amountLabel}>
              {o.status === 'completed' ? 'Collected Cash' : 'Cash to Collect from Customer'}
            </Text>
            <Text style={styles.amountVal}>{taka(o.cashToCollect, 0)}</Text>
            <Text style={styles.amountSub}>
              Medicines {taka(o.subtotal, 0)} + Delivery {taka(o.deliveryCharge, 0)}
            </Text>
          </View>

          {msg ? (
            <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]} accessibilityLiveRegion="polite">
              <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
            </View>
          ) : null}

          {/* customer info */}
          <Card>
            <SectionTitle icon="person" title="Customer & Address" />
            <Text style={styles.name}>{o.customerName}</Text>
            <Text style={styles.addr}>{o.deliveryAddress || 'No address given'}</Text>
            {o.note ? <Text style={styles.note}>Note: {o.note}</Text> : null}
            <View style={styles.actionRow}>
              <Pressable onPress={() => Linking.openURL(`tel:${o.phone}`)} style={styles.callBtn} accessibilityRole="button">
                <Ionicons name="call" size={17} color={COLORS.white} />
                <Text style={styles.callText}>Call {o.phone}</Text>
              </Pressable>
              {o.deliveryLat && o.deliveryLng ? (
                <Pressable onPress={openMap} style={styles.mapBtn} accessibilityRole="button">
                  <Ionicons name="navigate" size={17} color={COLORS.secondary} />
                  <Text style={styles.mapText}>Map</Text>
                </Pressable>
              ) : null}
            </View>
          </Card>

          {/* items */}
          <Card>
            <SectionTitle icon="medkit" title={`Medicines (${(o.items || []).length})`} />
            {(o.items || []).map((it, i) => (
              <View key={i} style={styles.itemRow}>
                <Text style={styles.itemName}>{it.name}</Text>
                <Text style={styles.itemQty}>
                  {it.quantity} {it.unit}
                </Text>
              </View>
            ))}
          </Card>

          {/* actions */}
          {canTake ? (
            <PrimaryButton title="Pick This Order" icon="hand-left" loading={accepting} onPress={() => run(() => accept(id).unwrap(), 'Could not take order.')} />
          ) : null}

          {canPickup ? (
            <View style={{ gap: 10 }}>
              <PrimaryButton
                title="Picked Up · Start Delivery"
                icon="bicycle"
                loading={picking}
                onPress={() => run(() => pickup(id).unwrap(), 'Could not start delivery.')}
              />
              <Pressable
                onPress={() => run(() => release({ id, reason: 'Could not take now' }).unwrap(), 'Could not return order.')}
                disabled={releasing}
                style={styles.releaseBtn}
                accessibilityRole="button"
              >
                <Text style={styles.releaseText}>{releasing ? 'Returning…' : 'Give back to pharmacy'}</Text>
              </Pressable>
            </View>
          ) : null}

          {canDeliver ? (
            <Card style={styles.otpCard}>
              <SectionTitle icon="shield-checkmark" title="Complete Delivery (6-digit OTP)" />
              <Text style={styles.otpHint}>
                কাস্টমারের অ্যাপে থাকা ৬ ডিজিটের ডেলিভারি কোডটি নিয়ে নিচে লিখুন। ({o.otpTriesLeft} tries left)
              </Text>
              <TextInput
                value={otp}
                onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor={COLORS.slate300}
                style={styles.otpInput}
              />
              <View style={{ marginTop: 12 }}>
                <PrimaryButton
                  title="Verify Code & Complete"
                  icon="checkmark-done-circle"
                  loading={delivering}
                  onPress={confirmDelivery}
                />
              </View>
            </Card>
          ) : null}

          {o.status === 'completed' ? (
            <Card>
              <View style={styles.doneRow}>
                <Ionicons name="checkmark-circle" size={26} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.doneTitle}>Delivered!</Text>
                  <Text style={styles.doneSub}>
                    Cash status: {o.cashStatus === 'received' ? 'Handed over & approved' : o.cashStatus === 'submitted' ? 'Submitted (waiting approval)' : 'In my hand — submit from Cash tab'}
                  </Text>
                </View>
              </View>
            </Card>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  sub: { fontSize: 12, color: COLORS.slate500 },
  amountCard: { padding: 18, borderRadius: RADIUS.lg, backgroundColor: COLORS.primary, alignItems: 'center' },
  amountLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700' },
  amountVal: { color: COLORS.white, fontSize: 30, fontWeight: '900', marginTop: 4 },
  amountSub: { color: COLORS.cream, fontSize: 12, marginTop: 4 },
  msg: { padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700', lineHeight: 19 },
  name: { fontSize: 16, fontWeight: '900', color: COLORS.dark },
  addr: { fontSize: 13.5, color: COLORS.slate600, marginTop: 4, lineHeight: 20 },
  note: { fontSize: 12.5, color: COLORS.amber, fontWeight: '700', marginTop: 6 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  callBtn: { flex: 1, height: 44, borderRadius: 22, backgroundColor: COLORS.primaryDeep, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  callText: { color: COLORS.white, fontSize: 13.5, fontWeight: '800' },
  mapBtn: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: COLORS.white, borderWidth: 1.5, borderColor: COLORS.secondary, flexDirection: 'row', alignItems: 'center', gap: 6 },
  mapText: { color: COLORS.secondary, fontSize: 13.5, fontWeight: '800' },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.slate100 },
  itemName: { flex: 1, fontSize: 13.5, fontWeight: '700', color: COLORS.dark },
  itemQty: { fontSize: 13, fontWeight: '800', color: COLORS.slate600 },
  releaseBtn: { height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  releaseText: { color: COLORS.accent, fontWeight: '800', fontSize: 14 },
  otpCard: { borderWidth: 2, borderColor: COLORS.primary },
  otpHint: { fontSize: 12.5, color: COLORS.slate600, lineHeight: 18 },
  otpInput: {
    marginTop: 12,
    height: 60,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.slate50,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 10,
    color: COLORS.dark,
  },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  doneTitle: { fontSize: 16, fontWeight: '900', color: COLORS.primaryInk },
  doneSub: { fontSize: 12.5, color: COLORS.slate600, marginTop: 2 },
});
