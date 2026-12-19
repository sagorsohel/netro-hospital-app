import React, { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import { OrderItems, OrderStatusChip, OrderTracker } from '../../../components/order-ui';
import { useGetOnlineOrderQuery, useUpdateOnlineOrderStatusMutation } from '../../../store/api/pharmacyApi';
import { ORDER_ACTION_LABEL, ORDER_STATUS, orderTime } from '../../../lib/pharmacy';
import { isPdf } from '../../../lib/config';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const REASONS = ['Out of stock', 'Customer not reachable', 'Prescription needed', 'Address too far'];

/** One online order for the pharmacy: details + next step buttons */
export default function PharmacyOnlineOrder() {
  const { id, confirm } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: o, isLoading, isFetching, error, refetch } = useGetOnlineOrderQuery(id, { pollingInterval: 20000 });
  const [update, { isLoading: saving }] = useUpdateOnlineOrderStatusMutation();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState(null);

  const go = async (status, why) => {
    setMsg(null);
    try {
      const res = await update({ id, status, reason: why }).unwrap();
      setMsg({ ok: true, text: res.message });
      setCancelling(false);
      setReason('');
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'Could not update the order.' });
    }
  };

  // opened from the notification's "Confirm" button: confirm once the order has loaded
  const autoDone = useRef(false);
  useEffect(() => {
    if (confirm !== '1' || !o || autoDone.current) return;
    autoDone.current = true;
    if (o.status === 'pending') go('confirmed');
    else if (o.confirmedByName) setMsg({ ok: false, text: `${o.confirmedByName} already confirmed this order.` });
  }, [confirm, o]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = (o?.nextStatuses || []).filter((s) => s !== 'cancelled');
  const canCancel = (o?.nextStatuses || []).includes('cancelled');

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/pharmacy/orders'))} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{o ? `#${o.orderNo}` : 'Order'}</Text>
          {o ? <Text style={styles.sub}>{orderTime(o.createdAt)}</Text> : null}
        </View>
        {o ? <OrderStatusChip status={o.status} /> : null}
      </View>

      {isLoading ? (
        <LoadingState label="Loading order…" />
      ) : error || !o ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error?.message || 'Order not found.'} onRetry={refetch} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40 }}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Card>
            <View style={styles.custRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cust}>{o.customerName}</Text>
                <Text style={styles.sub}>
                  {o.phone}
                  {o.member?.memberCode ? ` · ${o.member.memberCode}` : ''}
                </Text>
              </View>
              <Pressable onPress={() => Linking.openURL(`tel:${o.phone}`)} style={styles.callBtn} accessibilityLabel={`Call ${o.customerName}`}>
                <Ionicons name="call" size={18} color={COLORS.white} />
              </Pressable>
            </View>
            <View style={styles.where}>
              <Ionicons name={o.fulfillment === 'pickup' ? 'storefront' : 'location'} size={16} color={COLORS.primary} />
              <Text style={styles.whereText}>{o.fulfillment === 'pickup' ? 'Customer will pick up at the counter' : o.deliveryAddress}</Text>
            </View>
            {o.fulfillment !== 'pickup' && (o.distanceKm || o.deliveryLat) ? (
              <View style={styles.distRow}>
                {o.distanceKm ? (
                  <Text style={styles.distText}>
                    {Number(o.distanceKm).toFixed(1)} km · delivery ৳{Number(o.deliveryCharge || 0).toFixed(0)}
                  </Text>
                ) : null}
                {o.deliveryLat && o.deliveryLng ? (
                  <Pressable
                    onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${o.deliveryLat},${o.deliveryLng}`)}
                    style={styles.mapLink}
                    accessibilityRole="link"
                  >
                    <Ionicons name="navigate" size={14} color={COLORS.secondary} />
                    <Text style={styles.mapLinkText}>Open in map</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {o.confirmedByName ? (
              <View style={styles.confirmedBy}>
                <Ionicons name="person-circle" size={16} color={COLORS.primaryDeep} />
                <Text style={styles.confirmedByText}>
                  Confirmed by {o.confirmedByName}
                  {o.confirmedAt ? ` · ${orderTime(o.confirmedAt)}` : ''}
                </Text>
              </View>
            ) : null}
            {o.note ? <Text style={styles.note}>Note: {o.note}</Text> : null}
            {o.prescriptionUrl ? (
              <Pressable onPress={() => Linking.openURL(o.prescriptionUrl)} style={styles.rx} accessibilityRole="link">
                {isPdf(o.prescriptionUrl) ? <Ionicons name="document-text" size={28} color={COLORS.secondary} /> : <Image source={{ uri: o.prescriptionUrl }} style={styles.rxImg} />}
                <Text style={styles.rxText}>Open prescription</Text>
                <Ionicons name="open-outline" size={15} color={COLORS.secondary} />
              </Pressable>
            ) : null}
          </Card>

          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="medkit" title="Medicines" />
            <OrderItems order={o} />
          </Card>

          {msg ? (
            <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]}>
              <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
            </View>
          ) : null}

          {o.status === 'completed' && o.invoiceNo ? (
            <Pressable onPress={() => router.push({ pathname: '/pharmacy/sale/[id]', params: { id: o.invoiceId } })} style={styles.invoice} accessibilityRole="button">
              <Ionicons name="receipt" size={18} color={COLORS.primaryDeep} />
              <Text style={styles.invoiceText}>Sale invoice {o.invoiceNo}</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.primaryDeep} />
            </Pressable>
          ) : null}

          {cancelling ? (
            <Card style={{ marginTop: 14 }}>
              <Text style={styles.cTitle}>Why cancel?</Text>
              <Text style={styles.sub}>The customer gets this reason in a notification.</Text>
              <View style={styles.reasons}>
                {REASONS.map((r) => (
                  <Pressable key={r} onPress={() => setReason(r)} style={[styles.reason, reason === r && styles.reasonOn]}>
                    <Text style={[styles.reasonText, reason === r && { color: COLORS.white }]}>{r}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput value={reason} onChangeText={setReason} placeholder="Or write a reason" placeholderTextColor={COLORS.slate400} style={styles.reasonInput} maxLength={300} />
              <View style={styles.cRow}>
                <Pressable onPress={() => setCancelling(false)} style={[styles.cBtn, { backgroundColor: COLORS.slate100 }]}>
                  <Text style={{ fontWeight: '800', color: COLORS.slate700 }}>Keep order</Text>
                </Pressable>
                <Pressable onPress={() => go('cancelled', reason.trim())} disabled={!reason.trim() || saving} style={[styles.cBtn, { backgroundColor: COLORS.accent }, (!reason.trim() || saving) && { opacity: 0.5 }]}>
                  <Text style={{ fontWeight: '800', color: COLORS.white }}>Cancel order</Text>
                </Pressable>
              </View>
            </Card>
          ) : (
            <View style={{ marginTop: 16, gap: 10 }}>
              {next.map((s) => (
                <PrimaryButton key={s} title={ORDER_ACTION_LABEL[s] || ORDER_STATUS[s]?.label} icon={ORDER_STATUS[s]?.icon} onPress={() => go(s)} loading={saving} />
              ))}
              {next.includes('completed') ? <Text style={styles.hint}>Delivered = medicines leave the stock and a sale invoice of {taka(o.subtotal, 2)} is made.</Text> : null}
              {canCancel ? (
                <Pressable onPress={() => setCancelling(true)} style={styles.cancel} accessibilityRole="button">
                  <Text style={styles.cancelText}>Cancel order</Text>
                </Pressable>
              ) : null}
            </View>
          )}

          <Card style={{ marginTop: 16 }}>
            <SectionTitle icon="git-commit" title="Progress" />
            <OrderTracker order={o} />
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  distRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  distText: { fontSize: 12.5, fontWeight: '800', color: COLORS.slate700 },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: COLORS.secondarySoft },
  mapLinkText: { fontSize: 12, fontWeight: '800', color: COLORS.secondary },
  confirmedBy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, padding: 8, borderRadius: 10, backgroundColor: COLORS.primarySoft },
  confirmedByText: { fontSize: 12.5, fontWeight: '700', color: COLORS.primaryInk },
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 6 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  sub: { fontSize: 12, color: COLORS.slate500 },
  custRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cust: { fontSize: 17, fontWeight: '900', color: COLORS.dark },
  callBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.secondary, alignItems: 'center', justifyContent: 'center' },
  where: { flexDirection: 'row', gap: 8, marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: COLORS.slate50 },
  whereText: { flex: 1, fontSize: 13, color: COLORS.dark, fontWeight: '600', lineHeight: 19 },
  note: { fontSize: 12.5, color: COLORS.slate600, marginTop: 8 },
  rx: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  rxImg: { width: 48, height: 48, borderRadius: 10, backgroundColor: COLORS.slate100 },
  rxText: { fontSize: 13, fontWeight: '800', color: COLORS.secondary },
  msg: { marginTop: 14, padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700' },
  invoice: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14, borderRadius: RADIUS.md, backgroundColor: COLORS.primarySoft },
  invoiceText: { flex: 1, fontWeight: '800', color: COLORS.primaryDeep },
  hint: { fontSize: 11.5, color: COLORS.slate500, textAlign: 'center' },
  cancel: { height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: COLORS.accent, fontWeight: '800' },
  cTitle: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  reason: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: COLORS.slate100 },
  reasonOn: { backgroundColor: COLORS.accent },
  reasonText: { fontSize: 12, fontWeight: '700', color: COLORS.slate700 },
  reasonInput: { marginTop: 10, height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: COLORS.slate200, paddingHorizontal: 12, fontSize: 14, color: COLORS.dark },
  cRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  cBtn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
