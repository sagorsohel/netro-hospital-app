import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import { OrderItems, OrderStatusChip, OrderTracker, RequestedList } from '../../../components/order-ui';
import { RxGallery } from '../../../components/rx-gallery';
import { MemberLine, PointsStepper } from '../../../components/member-staff';
import { BillEditor, lineProblems, linesFromItems, linesToPayload } from '../../../components/bill-editor';
import {
  useAssignOrderRiderMutation,
  useClaimOnlineOrderMutation,
  useGetOnlineOrderQuery,
  useGetOrderRidersQuery,
  useLogOnlineOrderCallMutation,
  useUpdateOnlineOrderItemsMutation,
  useUpdateOnlineOrderStatusMutation,
} from '../../../store/api/pharmacyApi';
import { ORDER_ACTION_LABEL, ORDER_STATUS, orderTime, timeLeft } from '../../../lib/pharmacy';
import { isPdf } from '../../../lib/config';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const REASONS = ['Out of stock', 'Customer not reachable', 'Prescription needed', 'Address too far'];
const OUTCOMES = [
  { key: 'confirmed', label: 'রাজি', sub: 'দাম মেনেছেন — অর্ডার কনফার্ম', icon: 'checkmark-circle', tone: COLORS.primary },
  { key: 'no_answer', label: 'ধরেনি', sub: 'ফোন ধরেননি', icon: 'call-outline', tone: COLORS.slate600 },
  { key: 'call_later', label: 'পরে কল', sub: 'পরে ফোন করতে বললেন', icon: 'time-outline', tone: COLORS.amber },
  { key: 'rejected', label: 'নেবে না', sub: 'অর্ডার বাতিল হবে', icon: 'close-circle', tone: COLORS.accent },
];

/** One online order for the pharmacy: details + next step buttons. Prescription orders: bill, price, phone call. */
export default function PharmacyOnlineOrder() {
  const { id, confirm } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useSelector((s) => s.auth.user);
  const { data: o, isLoading, isFetching, error, refetch } = useGetOnlineOrderQuery(id, { pollingInterval: 20000 });
  const [update, { isLoading: saving }] = useUpdateOnlineOrderStatusMutation();
  const [claim, { isLoading: claiming }] = useClaimOnlineOrderMutation();
  const [saveItems, { isLoading: savingBill }] = useUpdateOnlineOrderItemsMutation();
  const [logCall, { isLoading: logging }] = useLogOnlineOrderCallMutation();
  const [assignRider, { isLoading: assigning }] = useAssignOrderRiderMutation();
  const canPickRider = Boolean(o && o.fulfillment === 'delivery' && ['confirmed', 'packed'].includes(o.status));
  const { data: riders = [] } = useGetOrderRidersQuery(undefined, { skip: !canPickRider });
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState(null);
  const [lines, setLines] = useState(null); // bill being edited (null = not editing)
  const [callSheet, setCallSheet] = useState(false);
  const [callNote, setCallNote] = useState('');
  const calling = useRef(false);
  // points the customer asked to use, on the phone
  const [usePoints, setUsePoints] = useState(0);
  const offer = o?.status === 'priced' ? o.membership?.offer || null : null;
  const points = Math.min(usePoints, offer?.maxPoints || 0);
  const pointsOff = offer?.step ? (points / offer.step) * offer.stepAmount : 0;
  const memberRule = o?.membership?.rule || null;

  const isRequest = o?.orderType === 'request';
  const editable = isRequest && ['pending', 'priced'].includes(o?.status);
  const holder = o?.reviewing && String(o.reviewing.id) !== String(me?.id) ? o.reviewing : null;
  const mine = o?.reviewing && String(o.reviewing.id) === String(me?.id);
  const dirty = lines !== null;

  const say = (ok, text) => setMsg({ ok, text });
  const go = async (status, why) => {
    setMsg(null);
    try {
      const res = await update({ id, status, reason: why, ...(status === 'confirmed' && points ? { usePoints: points } : {}) }).unwrap();
      say(true, res.message);
      setCancelling(false);
      setReason('');
    } catch (e) {
      say(false, e?.message || 'Could not update the order.');
    }
  };

  // opened from the notification's "Confirm" button (old cart orders only: a prescription order needs a price first)
  const autoDone = useRef(false);
  useEffect(() => {
    if (confirm !== '1' || !o || autoDone.current) return;
    autoDone.current = true;
    if (o.orderType === 'request') return;
    if (o.status === 'pending') go('confirmed');
    else if (o.confirmedByName) say(false, `${o.confirmedByName} already confirmed this order.`);
  }, [confirm, o]); // eslint-disable-line react-hooks/exhaustive-deps

  // back from the phone app after a call: ask what the customer said
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && calling.current) {
        calling.current = false;
        setCallSheet(true);
      }
    });
    return () => sub.remove();
  }, []);
  const callCustomer = () => {
    if (isRequest && editable) calling.current = true;
    Linking.openURL(`tel:${o.phone}`).catch(() => {
      calling.current = false;
    });
  };

  const takeClaim = async (force) => {
    setMsg(null);
    try {
      await claim({ id, force }).unwrap();
      return true;
    } catch (e) {
      say(false, e?.message || 'Could not take this order.');
      return false;
    }
  };
  const startEdit = async () => {
    if (!mine && !(await takeClaim(Boolean(holder)))) return;
    setLines(linesFromItems(o.items || []));
  };
  const saveBill = async () => {
    const problems = lineProblems(lines);
    if (!lines.length) return say(false, 'অন্তত একটি ওষুধ যোগ করুন।');
    if (problems.length) return say(false, problems.join('\n'));
    try {
      const res = await saveItems({ id, lines: linesToPayload(lines), force: Boolean(holder) }).unwrap();
      setLines(null);
      say(true, res.message || 'বিল সেভ হয়েছে।');
    } catch (e) {
      say(false, e?.message || 'বিল সেভ হয়নি।');
    }
  };
  const sendCall = async (outcome) => {
    if (outcome === 'rejected' && !callNote.trim()) return say(false, 'কেন নেবেন না লিখুন (কাস্টমার দেখবেন)।');
    try {
      const res = await logCall({ id, outcome, note: callNote.trim() || undefined, ...(outcome === 'confirmed' && points ? { usePoints: points } : {}) }).unwrap();
      setCallSheet(false);
      setCallNote('');
      say(true, res.message);
    } catch (e) {
      say(false, e?.message || 'কল সেভ হয়নি।');
    }
  };
  const pickRider = async (riderId) => {
    setMsg(null);
    try {
      const res = await assignRider({ id, riderId }).unwrap();
      say(true, res?.message || (riderId ? 'রাইডার অ্যাসাইন হয়েছে।' : 'রাইডার সরানো হয়েছে।'));
    } catch (e) {
      say(false, e?.message || 'রাইডার অ্যাসাইন করা যায়নি।');
    }
  };

  const next = (o?.nextStatuses || []).filter((s) => s !== 'cancelled' && !(isRequest && (s === 'priced' || s === 'pending')));
  const canCancel = (o?.nextStatuses || []).includes('cancelled');
  const billedCount = (o?.items || []).filter((i) => i.lineType !== 'unavailable').length;
  const left = o ? timeLeft(o.expiresAt) : null;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/pharmacy/orders'))} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{o ? `#${o.orderNo}` : 'Order'}</Text>
          {o ? (
            <Text style={styles.sub}>
              {orderTime(o.createdAt)}
              {isRequest ? ' · প্রেসক্রিপশন অর্ডার' : ''}
            </Text>
          ) : null}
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
          {/* ---- who is on it, time left, calls */}
          {editable ? (
            <View style={[styles.claim, holder ? styles.claimOther : mine ? styles.claimMine : null]}>
              <Ionicons name={holder ? 'eye' : mine ? 'person-circle' : 'hand-left-outline'} size={18} color={holder ? '#92400e' : COLORS.primaryDeep} />
              <Text style={[styles.claimText, holder && { color: '#92400e' }]}>
                {holder ? `${holder.name} দেখছেন` : mine ? 'আপনি দেখছেন' : 'কেউ দেখছেন না'}
                {left ? ` · ${left} পর নিজে বাতিল` : ''}
                {o.callAttempts ? ` · ${o.callAttempts} বার কল` : ''}
              </Text>
              {!mine ? (
                <Pressable onPress={() => takeClaim(Boolean(holder))} disabled={claiming} style={styles.claimBtn} accessibilityRole="button">
                  <Text style={styles.claimBtnText}>{holder ? 'আমি নেব' : 'আমি দেখছি'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <Card style={editable ? { marginTop: 12 } : null}>
            <View style={styles.custRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cust}>{o.customerName}</Text>
                <Text style={styles.phone} selectable>
                  {o.phone}
                </Text>
                {o.membership?.isMember ? (
                  <View style={styles.member}>
                    <MemberLine points={o.member?.pointsBalance} percent={memberRule?.discountPercent} />
                  </View>
                ) : null}
                {o.member?.memberCode ? <Text style={styles.sub}>{o.member.memberCode}</Text> : null}
              </View>
              <Pressable onPress={callCustomer} style={styles.callBtn} accessibilityLabel={`Call ${o.customerName}`}>
                <Ionicons name="call" size={20} color={COLORS.white} />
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
                  <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${o.deliveryLat},${o.deliveryLng}`)} style={styles.mapLink} accessibilityRole="link">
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
                  {o.customerApprovedVia === 'app' ? ' (customer in app)' : o.customerApprovedVia === 'phone' ? ' (on the phone)' : ''}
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

          {/* ---- what the customer sent */}
          {isRequest && (o.prescriptionPreviews?.length || o.requestedItems?.length) ? (
            <Card style={{ marginTop: 14 }}>
              <SectionTitle icon="document-text" title="কাস্টমার যা পাঠিয়েছেন" hint={o.prescriptionPreviews?.length ? `${o.prescriptionPreviews.length}টি ছবি · চাপ দিয়ে বড় করুন` : undefined} tone={COLORS.secondary} />
              <RxGallery previews={o.prescriptionPreviews} height={240} />
              {o.requestedItems?.length && !dirty ? (
                <View style={{ marginTop: o.prescriptionPreviews?.length ? 12 : 0 }}>
                  <RequestedList rows={o.requestedItems} />
                </View>
              ) : null}
            </Card>
          ) : null}

          {/* ---- the bill */}
          <Card style={{ marginTop: 14 }}>
            <SectionTitle
              icon="receipt"
              title={isRequest ? 'বিল' : 'Medicines'}
              right={
                editable && !dirty ? (
                  <Pressable onPress={startEdit} style={styles.editBtn} accessibilityRole="button">
                    <Ionicons name="create-outline" size={15} color={COLORS.primary} />
                    <Text style={styles.editText}>{(o.items || []).length ? 'বিল বদলান' : 'বিল বানান'}</Text>
                  </Pressable>
                ) : null
              }
            />
            {dirty ? (
              <>
                <BillEditor lines={lines} onChange={setLines} requested={o.requestedItems || []} deliveryCharge={o.deliveryCharge} memberRule={memberRule} />
                {o.status === 'priced' ? <Text style={styles.warn}>দাম পাঠানো হয়ে গেছে — বদলালে কাস্টমারকে আবার দাম পাঠাতে হবে।</Text> : null}
                <View style={styles.editRow}>
                  <Pressable onPress={() => setLines(null)} style={[styles.cBtn, { backgroundColor: COLORS.slate100 }]}>
                    <Text style={{ fontWeight: '800', color: COLORS.slate700 }}>বাদ দিন</Text>
                  </Pressable>
                  <PrimaryButton title="বিল সেভ করুন" icon="save" onPress={saveBill} loading={savingBill} style={{ flex: 1.4 }} />
                </View>
              </>
            ) : (o.items || []).length ? (
              <OrderItems order={o} />
            ) : (
              <Text style={styles.emptyBill}>এখনো বিল বানানো হয়নি। ছবি দেখে "বিল বানান" চাপুন।</Text>
            )}
          </Card>

          {/* ---- delivery rider assignment / status */}
          {o.fulfillment === 'delivery' && ['confirmed', 'packed', 'out_for_delivery', 'completed'].includes(o.status) ? (
            <Card style={{ marginTop: 14 }}>
              <SectionTitle icon="bicycle" title="ডেলিভারি ম্যান (Rider)" tone={COLORS.secondary} />
              {canPickRider ? (
                riders.length ? (
                  <View style={styles.riderList}>
                    {riders.map((r) => {
                      const on = o.riderId === r.id;
                      return (
                        <Pressable
                          key={r.id}
                          disabled={assigning}
                          onPress={() => pickRider(on ? null : r.id)}
                          style={[styles.riderChip, on && styles.riderChipOn, assigning && { opacity: 0.6 }]}
                          accessibilityRole="button"
                        >
                          <Ionicons name={on ? 'checkmark-circle' : 'person-outline'} size={16} color={on ? COLORS.white : COLORS.secondary} />
                          <View>
                            <Text style={[styles.riderChipName, on && { color: COLORS.white }]}>{r.name}</Text>
                            <Text style={[styles.riderChipSub, on && { color: 'rgba(255,255,255,0.85)' }]}>
                              {r.phone}
                              {r.activeOrders ? ` · ${r.activeOrders} active` : ''}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.emptyBill}>কোনো অ্যাক্টিভ রাইডার নেই। ফার্মেসি প্যানেল থেকে রাইডার তৈরি করুন।</Text>
                )
              ) : o.riderName ? (
                <View style={styles.riderAssigned}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.riderName}>{o.riderName}</Text>
                    {o.riderPhone ? <Text style={styles.sub}>{o.riderPhone}</Text> : null}
                    {o.cashStatus ? (
                      <Text style={[styles.sub, { color: COLORS.primaryDeep, fontWeight: '700', marginTop: 2 }]}>
                        Cash: {o.cashStatus.replace('_', ' ')}
                      </Text>
                    ) : null}
                  </View>
                  {o.riderPhone ? (
                    <Pressable onPress={() => Linking.openURL(`tel:${o.riderPhone}`)} style={styles.riderCallBtn} accessibilityRole="button">
                      <Ionicons name="call" size={16} color={COLORS.white} />
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <Text style={styles.emptyBill}>কোনো রাইডার অ্যাসাইন করা হয়নি।</Text>
              )}
              {o.completedByName ? (
                <Text style={[styles.sub, { marginTop: 8 }]}>
                  Completed by: <Text style={{ fontWeight: '800', color: COLORS.dark }}>{o.completedByName}</Text>
                  {o.deliveredWithOtp ? ' · OTP verified' : ''}
                </Text>
              ) : null}
            </Card>
          ) : null}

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

          {/* ---- actions */}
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
              {isRequest && o.status === 'pending' && !dirty ? (
                <>
                  <PrimaryButton title={`দাম পাঠান · ${taka(o.total, 0)}`} icon="paper-plane" onPress={() => go('priced')} loading={saving} disabled={!billedCount} />
                  {!billedCount ? <Text style={styles.hint}>আগে বিল বানান (অন্তত একটি ওষুধের দাম)।</Text> : <Text style={styles.hint}>কাস্টমার নোটিফিকেশন পাবেন — অ্যাপে "দাম ঠিক আছে" চাপবেন বা আপনি ফোন করবেন।</Text>}
                </>
              ) : null}
              {isRequest && o.status === 'priced' && !dirty ? (
                <>
                  {offer?.maxPoints > 0 ? (
                    <View style={styles.usePoints}>
                      <PointsStepper value={points} max={offer.maxPoints} step={offer.step} onChange={setUsePoints} text={points ? `পয়েন্টে ${taka(pointsOff)} ছাড়` : 'পয়েন্ট ব্যবহার করবেন? আগে জিজ্ঞেস করুন'} />
                      {points ? <Text style={styles.usePointsTotal}>কাস্টমার দেবেন {taka(Number(o.total) - pointsOff, 2)}</Text> : null}
                    </View>
                  ) : null}
                  <PrimaryButton title="অর্ডার কনফার্ম করুন" icon="checkmark-circle" onPress={() => go('confirmed')} loading={saving} />
                  <PrimaryButton title="কাস্টমারকে ফোন করুন" icon="call" tone={COLORS.secondary} onPress={callCustomer} />
                  <Pressable onPress={() => setCallSheet(true)} style={styles.outline} accessibilityRole="button">
                    <Text style={styles.outlineText}>কলের ফল লিখুন</Text>
                  </Pressable>
                </>
              ) : null}
              {!isRequest || !['pending', 'priced'].includes(o.status)
                ? next.map((s) => <PrimaryButton key={s} title={ORDER_ACTION_LABEL[s] || ORDER_STATUS[s]?.label} icon={ORDER_STATUS[s]?.icon} onPress={() => go(s)} loading={saving} />)
                : null}
              {next.includes('completed') ? <Text style={styles.hint}>Delivered = medicines leave the stock and a sale invoice of {taka(Number(o.subtotal) - Number(o.memberDiscount || 0) - Number(o.pointsDiscount || 0), 2)} is made.</Text> : null}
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

      {/* ---- what did the customer say on the phone? */}
      <Modal visible={callSheet} transparent animationType="slide" onRequestClose={() => setCallSheet(false)}>
        <Pressable style={styles.sheetBack} onPress={() => setCallSheet(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.grab} />
          <Text style={styles.sheetTitle}>কাস্টমার কী বললেন?</Text>
          <Text style={styles.sub}>
            {o?.customerName} · {taka(Number(o?.total) - pointsOff, 0)}
            {o?.callAttempts ? ` · আগে ${o.callAttempts} বার কল` : ''}
          </Text>
          <View style={styles.outcomes}>
            {OUTCOMES.filter((x) => x.key !== 'confirmed' || o?.status === 'priced').map((x) => (
              <Pressable key={x.key} disabled={logging} onPress={() => sendCall(x.key)} style={({ pressed }) => [styles.outcome, { borderColor: x.tone }, pressed && { backgroundColor: COLORS.slate50 }]} accessibilityRole="button">
                <Ionicons name={x.icon} size={24} color={x.tone} />
                <Text style={[styles.outcomeLabel, { color: x.tone }]}>{x.label}</Text>
                <Text style={styles.outcomeSub}>{x.sub}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={callNote} onChangeText={setCallNote} placeholder='নোট (ঐচ্ছিক) · "নেবে না" হলে কারণ লিখুন' placeholderTextColor={COLORS.slate400} style={styles.reasonInput} maxLength={300} />
          {o?.status !== 'priced' ? <Text style={[styles.hint, { marginTop: 8 }]}>দাম পাঠানোর পরেই "রাজি" দেওয়া যায়।</Text> : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 6 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  sub: { fontSize: 12, color: COLORS.slate500 },
  claim: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: RADIUS.md, backgroundColor: COLORS.slate100 },
  claimOther: { backgroundColor: COLORS.amberSoft },
  claimMine: { backgroundColor: COLORS.primarySoft },
  claimText: { flex: 1, fontSize: 12.5, fontWeight: '800', color: COLORS.primaryInk },
  claimBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: COLORS.white },
  claimBtnText: { fontSize: 12, fontWeight: '900', color: COLORS.primaryDeep },
  distRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  distText: { fontSize: 12.5, fontWeight: '800', color: COLORS.slate700 },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: COLORS.secondarySoft },
  mapLinkText: { fontSize: 12, fontWeight: '800', color: COLORS.secondary },
  confirmedBy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, padding: 8, borderRadius: 10, backgroundColor: COLORS.primarySoft },
  confirmedByText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: COLORS.primaryInk },
  custRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cust: { fontSize: 17, fontWeight: '900', color: COLORS.dark },
  phone: { fontSize: 19, fontWeight: '900', color: COLORS.secondary, marginTop: 2, letterSpacing: 0.5 },
  member: { marginTop: 8, marginBottom: 2, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: COLORS.amberSoft },
  usePoints: { padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.amberSoft },
  usePointsTotal: { fontSize: 13, fontWeight: '800', color: '#92400e', marginTop: 8 },
  callBtn: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.secondary, alignItems: 'center', justifyContent: 'center' },
  where: { flexDirection: 'row', gap: 8, marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: COLORS.slate50 },
  whereText: { flex: 1, fontSize: 13, color: COLORS.dark, fontWeight: '600', lineHeight: 19 },
  note: { fontSize: 12.5, color: COLORS.slate600, marginTop: 8 },
  rx: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  rxImg: { width: 48, height: 48, borderRadius: 10, backgroundColor: COLORS.slate100 },
  rxText: { fontSize: 13, fontWeight: '800', color: COLORS.secondary },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.primarySoft },
  editText: { fontSize: 12, fontWeight: '900', color: COLORS.primary },
  editRow: { flexDirection: 'row', gap: 10, marginTop: 14, alignItems: 'center' },
  warn: { fontSize: 12, color: '#92400e', marginTop: 10, fontWeight: '700' },
  emptyBill: { fontSize: 13, color: COLORS.slate500, paddingVertical: 8 },
  msg: { marginTop: 14, padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700', lineHeight: 19 },
  invoice: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14, borderRadius: RADIUS.md, backgroundColor: COLORS.primarySoft },
  invoiceText: { flex: 1, fontWeight: '800', color: COLORS.primaryDeep },
  hint: { fontSize: 11.5, color: COLORS.slate500, textAlign: 'center' },
  outline: { height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: COLORS.secondary, alignItems: 'center', justifyContent: 'center' },
  outlineText: { color: COLORS.secondary, fontWeight: '800' },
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
  sheetBack: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: 18 },
  grab: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: COLORS.slate200, marginBottom: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  outcomes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14 },
  outcome: { width: '48%', flexGrow: 1, padding: 12, borderRadius: 16, borderWidth: 1.5, gap: 2 },
  outcomeLabel: { fontSize: 16, fontWeight: '900', marginTop: 4 },
  outcomeSub: { fontSize: 11.5, color: COLORS.slate500 },
  riderList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  riderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#bfdbfe',
    backgroundColor: '#eff6ff',
  },
  riderChipOn: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  riderChipName: { fontSize: 13, fontWeight: '800', color: COLORS.dark },
  riderChipSub: { fontSize: 11, color: COLORS.slate500 },
  riderAssigned: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: COLORS.slate50 },
  riderName: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  riderCallBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.secondary, alignItems: 'center', justifyContent: 'center' },
});
