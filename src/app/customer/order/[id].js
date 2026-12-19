import React, { useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { OrderItems, OrderStatusChip, OrderTracker } from '../../../components/order-ui';
import { useCancelMyOrderMutation, useGetMyOrderQuery } from '../../../store/api/customerApi';
import { ORDER_STATUS, orderTime } from '../../../lib/pharmacy';
import { isPdf } from '../../../lib/config';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

/** Track one order: steps, items, where, and cancel while the pharmacy has not confirmed it */
export default function CustomerOrder() {
  const { id, placed } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data: o, isLoading, isFetching, error, refetch } = useGetMyOrderQuery(id, { pollingInterval: 20000, refetchOnFocus: true });
  const [cancel, { isLoading: cancelling }] = useCancelMyOrderMutation();
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState('');

  const back = () => (router.canGoBack() ? router.back() : router.replace('/customer/orders'));

  const doCancel = async () => {
    setMsg('');
    try {
      await cancel({ id, reason: 'Cancelled by customer' }).unwrap();
      setAsking(false);
    } catch (e) {
      setMsg(e?.message || 'Could not cancel.');
    }
  };

  const s = o ? ORDER_STATUS[o.status] : null;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={back} style={styles.back} hitSlop={8} accessibilityLabel="Back">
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
          showsVerticalScrollIndicator={false}
        >
          {placed && o.status === 'pending' ? (
            <View style={styles.thanks}>
              <Ionicons name="checkmark-circle" size={26} color={COLORS.white} />
              <View style={{ flex: 1 }}>
                <Text style={styles.thanksTitle}>Order placed! অর্ডার হয়েছে</Text>
                <Text style={styles.thanksText}>The pharmacy will confirm it soon. You will get a notification at every step.</Text>
              </View>
            </View>
          ) : null}

          <View style={[styles.hero, { backgroundColor: s.soft }]}>
            <View style={[styles.heroIcon, { backgroundColor: s.tone }]}>
              <Ionicons name={s.icon} size={24} color={COLORS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.heroTitle, { color: s.tone }]}>{s.label}</Text>
              <Text style={styles.heroBn}>{s.bn}</Text>
            </View>
          </View>

          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="git-commit" title="Order progress" />
            <OrderTracker order={o} />
          </Card>

          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="medkit" title="Medicines" />
            <OrderItems order={o} />
          </Card>

          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon={o.fulfillment === 'pickup' ? 'storefront' : 'location'} title={o.fulfillment === 'pickup' ? 'Pickup from' : 'Deliver to'} tone={COLORS.secondary} />
            <Text style={styles.addr}>{o.fulfillment === 'pickup' ? [o.pharmacy?.name, o.pharmacy?.address].filter(Boolean).join('\n') : o.deliveryAddress}</Text>
            {o.fulfillment !== 'pickup' && o.distanceKm ? (
              <Text style={styles.note}>
                {Number(o.distanceKm).toFixed(1)} km from the pharmacy · delivery charge ৳{Number(o.deliveryCharge || 0).toFixed(0)}
              </Text>
            ) : null}
            {o.note ? <Text style={styles.note}>Note: {o.note}</Text> : null}
            {o.prescriptionUrl ? (
              <Pressable onPress={() => Linking.openURL(o.prescriptionUrl)} style={styles.rx} accessibilityRole="link">
                {isPdf(o.prescriptionUrl) ? (
                  <Ionicons name="document-text" size={26} color={COLORS.secondary} />
                ) : (
                  <Image source={{ uri: o.prescriptionUrl }} style={styles.rxImg} />
                )}
                <Text style={styles.rxText}>Prescription attached</Text>
              </Pressable>
            ) : null}
            {o.pharmacy?.phone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${o.pharmacy.phone}`)} style={styles.call} accessibilityRole="button">
                <Ionicons name="call" size={17} color={COLORS.white} />
                <Text style={styles.callText}>Call the pharmacy</Text>
              </Pressable>
            ) : null}
          </Card>

          {o.status === 'pending' ? (
            asking ? (
              <View style={[styles.confirm, SHADOW.card]}>
                <Text style={styles.confirmTitle}>Cancel this order?</Text>
                <Text style={styles.confirmText}>অর্ডারটি বাতিল করতে চান?</Text>
                {msg ? <Text style={styles.err}>{msg}</Text> : null}
                <View style={styles.confirmRow}>
                  <Pressable onPress={() => setAsking(false)} style={[styles.cBtn, styles.cKeep]} accessibilityRole="button">
                    <Text style={styles.cKeepText}>Keep order</Text>
                  </Pressable>
                  <Pressable onPress={doCancel} disabled={cancelling} style={[styles.cBtn, styles.cYes, cancelling && { opacity: 0.6 }]} accessibilityRole="button">
                    <Text style={styles.cYesText}>{cancelling ? 'Cancelling…' : 'Yes, cancel'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable onPress={() => setAsking(true)} style={styles.cancel} accessibilityRole="button">
                <Text style={styles.cancelText}>Cancel order</Text>
              </Pressable>
            )
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 6 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  sub: { fontSize: 12, color: COLORS.slate500 },
  thanks: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: RADIUS.lg, backgroundColor: COLORS.primary, marginBottom: 14 },
  thanksTitle: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  thanksText: { color: 'rgba(255,255,255,0.9)', fontSize: 12.5, marginTop: 2, lineHeight: 18 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: RADIUS.lg },
  heroIcon: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 19, fontWeight: '900' },
  heroBn: { fontSize: 13, color: COLORS.slate600, marginTop: 1 },
  addr: { fontSize: 13.5, color: COLORS.dark, lineHeight: 20, fontWeight: '600' },
  note: { fontSize: 12.5, color: COLORS.slate500, marginTop: 8 },
  rx: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  rxImg: { width: 44, height: 44, borderRadius: 10, backgroundColor: COLORS.slate100 },
  rxText: { fontSize: 13, fontWeight: '700', color: COLORS.secondary },
  call: { marginTop: 14, height: 46, borderRadius: 23, backgroundColor: COLORS.secondary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  callText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  cancel: { marginTop: 18, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: COLORS.accent, fontWeight: '800', fontSize: 14.5 },
  confirm: { marginTop: 18, padding: 16, borderRadius: RADIUS.lg, backgroundColor: COLORS.white },
  confirmTitle: { fontSize: 16, fontWeight: '900', color: COLORS.dark },
  confirmText: { fontSize: 13, color: COLORS.slate500, marginTop: 2 },
  err: { color: COLORS.accent, fontSize: 12.5, marginTop: 8, fontWeight: '600' },
  confirmRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cBtn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  cKeep: { backgroundColor: COLORS.slate100 },
  cKeepText: { fontWeight: '800', color: COLORS.slate700 },
  cYes: { backgroundColor: COLORS.accent },
  cYesText: { fontWeight: '800', color: COLORS.white },
});
