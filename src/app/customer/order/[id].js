import React, { useEffect, useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import { OrderItems, OrderStatusChip, OrderTracker, RequestedList } from '../../../components/order-ui';
import { PointsUse } from '../../../components/member-ui';
import { RxGallery } from '../../../components/rx-gallery';
import { useApproveMyOrderMutation, useCancelMyOrderMutation, useGetMyOrderQuery, useReorderMyOrderMutation } from '../../../store/api/customerApi';
import { ORDER_STATUS, orderTime, timeLeft } from '../../../lib/pharmacy';
import { isPdf } from '../../../lib/config';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

/**
 * Track one order. Prescription orders: the pharmacy looks at it (pending), sends a bill (priced) —
 * the customer taps "দাম ঠিক আছে" (or agrees on the phone) — then the usual steps.
 */
export default function CustomerOrder() {
  const { id, placed } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // poll fast (3s) while waiting for the pharmacy to send the price, then every 15s (also keeps signed photo links fresh)
  const [pollMs, setPollMs] = useState(3000);
  const { data: o, isLoading, isFetching, error, refetch } = useGetMyOrderQuery(id, { pollingInterval: pollMs, refetchOnFocus: true });
  useEffect(() => {
    setPollMs(o?.status === 'pending' ? 3000 : 15000);
  }, [o?.status]);
  const [cancel, { isLoading: cancelling }] = useCancelMyOrderMutation();
  const [approve, { isLoading: approving }] = useApproveMyOrderMutation();
  const [reorder, { isLoading: reordering }] = useReorderMyOrderMutation();
  const [wantPoints, setWantPoints] = useState(0);
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 60000);
    return () => clearInterval(t);
  }, []);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/customer/orders'));

  const doCancel = async () => {
    setMsg(null);
    try {
      await cancel({ id, reason: 'Cancelled by customer' }).unwrap();
      setAsking(false);
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'বাতিল করা যায়নি।' });
    }
  };
  const doApprove = async () => {
    setMsg(null);
    try {
      await approve({ id, usePoints: points }).unwrap();
      setMsg({ ok: true, text: 'ধন্যবাদ! অর্ডার কনফার্ম হয়েছে। ফার্মেসি ওষুধ গুছিয়ে দিচ্ছে।' });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'কনফার্ম করা যায়নি। আবার চেষ্টা করুন।' });
      refetch();
    }
  };

  const orderAgain = async () => {
    setMsg(null);
    try {
      const res = await reorder(id).unwrap();
      router.replace({ pathname: '/customer/order/[id]', params: { id: res.data.id, placed: '1' } });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'আবার অর্ডার করা যায়নি।' });
    }
  };

  // points a member can use on this price
  const offer = o?.status === 'priced' ? o.pointsOffer : null;
  const points = Math.min(wantPoints, offer?.maxPoints || 0);
  const pointsOff = offer?.step ? (points / offer.step) * offer.stepAmount : 0;
  const s = o ? ORDER_STATUS[o.status] || ORDER_STATUS.pending : null;
  const isRequest = o?.orderType === 'request';
  const left = o ? timeLeft(o.expiresAt) : null;
  const billed = (o?.items || []).length > 0;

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
        {o ? <OrderStatusChip status={o.status} bangla={isRequest} /> : null}
      </View>

      {isLoading ? (
        <LoadingState label="অর্ডার লোড হচ্ছে…" />
      ) : error || !o ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error?.message || 'অর্ডার পাওয়া যায়নি।'} onRetry={refetch} />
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
                <Text style={styles.thanksTitle}>অর্ডার পাঠানো হয়েছে!</Text>
                <Text style={styles.thanksText}>ফার্মেসি দেখে দাম জানাবে। প্রতিটি ধাপে নোটিফিকেশন পাবেন।</Text>
              </View>
            </View>
          ) : null}

          {/* ---- what is happening now */}
          {isRequest && o.status === 'pending' ? (
            <View style={[styles.hero, { backgroundColor: s.soft }]}>
              <View style={[styles.heroIcon, { backgroundColor: s.tone }]}>
                <Ionicons name="eye" size={24} color={COLORS.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.heroTitle, { color: s.tone, fontSize: 16 }]}>ফার্মেসি আপনার প্রেসক্রিপশন দেখছে</Text>
                <Text style={styles.heroBn}>দাম ঠিক হলে নোটিফিকেশন পাবেন{left ? ` · ${left} এর মধ্যে না হলে নিজে থেকে বাতিল হবে` : ''}</Text>
              </View>
            </View>
          ) : isRequest && o.status === 'priced' ? (
            <View style={[styles.hero, { backgroundColor: s.soft }]}>
              <View style={[styles.heroIcon, { backgroundColor: s.tone }]}>
                <Ionicons name="pricetag" size={24} color={COLORS.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.heroTitle, { color: s.tone }]}>দাম ঠিক হয়েছে · {taka(o.total, 0)}</Text>
                <Text style={styles.heroBn}>নিচের বিল দেখে "দাম ঠিক আছে" চাপুন, নয়তো ফার্মেসি আপনাকে ফোন করবে।</Text>
              </View>
            </View>
          ) : (
            <View style={[styles.hero, { backgroundColor: s.soft }]}>
              <View style={[styles.heroIcon, { backgroundColor: s.tone }]}>
                <Ionicons name={s.icon} size={24} color={COLORS.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.heroTitle, { color: s.tone }]}>{isRequest ? s.bn : s.label}</Text>
                <Text style={styles.heroBn}>{isRequest ? s.label : s.bn}</Text>
              </View>
            </View>
          )}

          {msg ? (
            <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]} accessibilityLiveRegion="polite">
              <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
            </View>
          ) : null}

          {/* ---- 6-digit delivery code (for rider verification at the door) */}
          {o.fulfillment !== 'pickup' && o.deliveryOtp && ['confirmed', 'packed', 'out_for_delivery'].includes(o.status) ? (
            <View style={styles.otpCard}>
              <View style={styles.otpIcon}>
                <Ionicons name="shield-checkmark" size={24} color={COLORS.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.otpLabel}>ডেলিভারি কোড (Delivery OTP)</Text>
                <Text style={styles.otpCode} selectable>{o.deliveryOtp}</Text>
                <Text style={styles.otpHint}>ওষুধ হাতে পেয়ে রাইডারকে এই ৬ ডিজিট কোডটি দিন। আগে কাউকে দেবেন না।</Text>
              </View>
            </View>
          ) : null}

          {/* ---- the bill */}
          {billed ? (
            <Card style={[{ marginTop: 14 }, o.status === 'priced' && styles.billCard]}>
              <SectionTitle icon="receipt" title={isRequest ? 'বিল' : 'Medicines'} hint={o.status === 'priced' && left ? `${left} বাকি` : undefined} />
              <OrderItems order={o} />
              {o.status === 'priced' ? (
                <View style={{ marginTop: 14, gap: 10 }}>
                  {offer ? <PointsUse offer={offer} value={points} onChange={setWantPoints} /> : null}
                  <PrimaryButton title={`দাম ঠিক আছে · ${taka(Number(o.total) - pointsOff, 0)}`} icon="checkmark-circle" onPress={doApprove} loading={approving} />
                  <Text style={styles.small}>টাকা দেবেন ওষুধ হাতে পেয়ে ({o.fulfillment === 'pickup' ? 'কাউন্টারে' : 'ডেলিভারির সময়'})।</Text>
                </View>
              ) : null}
            </Card>
          ) : null}

          {['completed', 'cancelled'].includes(o.status) ? (
            <View style={{ marginTop: 14, gap: 6 }}>
              <PrimaryButton title="আবার অর্ডার করুন" icon="repeat" onPress={orderAgain} loading={reordering} />
              <Text style={styles.small}>একই ওষুধ, একই ঠিকানা। ফার্মেসি আজকের দাম জানাবে, তারপর আপনি কনফার্ম করবেন।</Text>
            </View>
          ) : null}

          {/* ---- what the customer sent */}
          {isRequest && (o.prescriptionPreviews?.length || o.requestedItems?.length) ? (
            <Card style={{ marginTop: 14 }}>
              <SectionTitle icon="document-text" title="আপনি যা পাঠিয়েছেন" tone={COLORS.secondary} />
              <RxGallery previews={o.prescriptionPreviews} height={180} />
              {o.requestedItems?.length ? (
                <View style={{ marginTop: o.prescriptionPreviews?.length ? 12 : 0 }}>
                  <RequestedList rows={o.requestedItems} />
                </View>
              ) : null}
            </Card>
          ) : null}

          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="git-commit" title={isRequest ? 'অর্ডারের ধাপ' : 'Order progress'} />
            <OrderTracker order={o} />
          </Card>

          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon={o.fulfillment === 'pickup' ? 'storefront' : 'location'} title={o.fulfillment === 'pickup' ? 'যেখান থেকে নেবেন' : 'ডেলিভারি ঠিকানা'} tone={COLORS.secondary} />
            <Text style={styles.addr}>{o.fulfillment === 'pickup' ? [o.pharmacy?.name, o.pharmacy?.address].filter(Boolean).join('\n') : o.deliveryAddress}</Text>
            {o.fulfillment !== 'pickup' && o.distanceKm ? (
              <Text style={styles.note}>
                ফার্মেসি থেকে {Number(o.distanceKm).toFixed(1)} km · ডেলিভারি চার্জ ৳{Number(o.deliveryCharge || 0).toFixed(0)}
              </Text>
            ) : null}
            {o.note ? <Text style={styles.note}>নোট: {o.note}</Text> : null}
            {o.prescriptionUrl ? (
              <Pressable onPress={() => Linking.openURL(o.prescriptionUrl)} style={styles.rx} accessibilityRole="link">
                {isPdf(o.prescriptionUrl) ? <Ionicons name="document-text" size={26} color={COLORS.secondary} /> : <Image source={{ uri: o.prescriptionUrl }} style={styles.rxImg} />}
                <Text style={styles.rxText}>Prescription attached</Text>
              </Pressable>
            ) : null}
            {o.pharmacy?.phone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${o.pharmacy.phone}`)} style={styles.call} accessibilityRole="button">
                <Ionicons name="call" size={17} color={COLORS.white} />
                <Text style={styles.callText}>ফার্মেসিতে ফোন করুন</Text>
              </Pressable>
            ) : null}
          </Card>

          {o.canCancel ?? ['pending', 'priced'].includes(o.status) ? (
            asking ? (
              <View style={[styles.confirm, SHADOW.card]}>
                <Text style={styles.confirmTitle}>অর্ডারটি বাতিল করতে চান?</Text>
                <Text style={styles.confirmText}>Cancel this order?</Text>
                <View style={styles.confirmRow}>
                  <Pressable onPress={() => setAsking(false)} style={[styles.cBtn, styles.cKeep]} accessibilityRole="button">
                    <Text style={styles.cKeepText}>না, রাখুন</Text>
                  </Pressable>
                  <Pressable onPress={doCancel} disabled={cancelling} style={[styles.cBtn, styles.cYes, cancelling && { opacity: 0.6 }]} accessibilityRole="button">
                    <Text style={styles.cYesText}>{cancelling ? 'বাতিল হচ্ছে…' : 'হ্যাঁ, বাতিল'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable onPress={() => setAsking(true)} style={styles.cancel} accessibilityRole="button">
                <Text style={styles.cancelText}>অর্ডার বাতিল করুন</Text>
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
  heroBn: { fontSize: 12.5, color: COLORS.slate600, marginTop: 2, lineHeight: 18 },
  otpCard: {
    marginTop: 14,
    padding: 16,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 2,
    borderColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  otpIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  otpLabel: { fontSize: 12, fontWeight: '800', color: COLORS.primaryInk },
  otpCode: { fontSize: 28, fontWeight: '900', color: COLORS.primaryInk, letterSpacing: 6, marginTop: 2 },
  otpHint: { fontSize: 11.5, color: COLORS.slate700, marginTop: 4, lineHeight: 16 },
  billCard: { borderWidth: 2, borderColor: COLORS.amber },
  msg: { marginTop: 14, padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700', lineHeight: 19 },
  small: { fontSize: 11.5, color: COLORS.slate500, textAlign: 'center' },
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
  confirmRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cBtn: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  cKeep: { backgroundColor: COLORS.slate100 },
  cKeepText: { fontWeight: '800', color: COLORS.slate700 },
  cYes: { backgroundColor: COLORS.accent },
  cYesText: { fontWeight: '800', color: COLORS.white },
});
