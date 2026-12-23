import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFocusEffect } from 'expo-router';
import { PharmacyHeader, PrimaryButton } from '../../../components/pharmacy-ui';
import { ErrorState, LoadingState } from '../../../components/ui';
import { OrderStatusChip } from '../../../components/order-ui';
import { useApproveMyOrderMutation, useGetMyOrdersQuery, useGetShopInfoQuery, useReorderMyOrderMutation } from '../../../store/api/customerApi';
import { orderSummaryText, orderTime, timeLeft } from '../../../lib/pharmacy';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

/** My orders: running ones and old ones */
export default function OrdersScreen() {
  const router = useRouter();
  const [tab, setTab] = useState('active');
  const { data: shop } = useGetShopInfoQuery();
  const { data, isLoading, isFetching, error, refetch } = useGetMyOrdersQuery(
    { status: tab },
    { pollingInterval: tab === 'active' ? 5000 : 0, refetchOnFocus: true }
  );
  const [approve] = useApproveMyOrderMutation();
  const [reorder] = useReorderMyOrderMutation();
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState(null);
  useFocusEffect(
    React.useCallback(() => {
      refetch();
    }, [refetch])
  );
  const list = data?.data || [];

  const confirmFromList = async (o) => {
    setMsg(null);
    setBusyId(o.id);
    try {
      await approve({ id: o.id }).unwrap();
      setMsg({ ok: true, text: `#${o.orderNo} কনফার্ম হয়েছে! ফার্মেসি ওষুধ গুছিয়ে দিচ্ছে।` });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'কনফার্ম করা যায়নি। আবার চেষ্টা করুন।' });
      refetch();
    } finally {
      setBusyId(null);
    }
  };

  const orderAgain = async (o) => {
    setMsg(null);
    setBusyId(o.id);
    try {
      const res = await reorder(o.id).unwrap();
      router.push({ pathname: '/customer/order/[id]', params: { id: res.data.id, placed: '1' } });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'আবার অর্ডার করা যায়নি।' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={isLoading || error ? [] : list}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ paddingBottom: 130 }}
        refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
        ListHeaderComponent={
          <View>
            <PharmacyHeader
              height={196}
              subtitle={shop?.pharmacy?.name || 'অর্ডার ট্র্যাক করুন'}
              logoUrl={shop?.pharmacy?.logoUrl}
              title="My orders"
            >
              <View style={styles.tabs}>
                {[
                  { key: 'active', label: 'Running' },
                  { key: 'past', label: 'Old orders' },
                ].map((t) => {
                  const on = t.key === tab;
                  return (
                    <Pressable key={t.key} onPress={() => setTab(t.key)} style={[styles.tab, on && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
                      <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </PharmacyHeader>
            {msg ? (
              <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]}>
                <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: o }) => {
          return (
            <Pressable
              onPress={() => router.push({ pathname: '/customer/order/[id]', params: { id: o.id } })}
              style={({ pressed }) => [styles.card, SHADOW.card, o.status === 'priced' && styles.cardPriced, pressed && { transform: [{ scale: 0.99 }] }]}
              accessibilityRole="button"
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.no}>#{o.orderNo}</Text>
                  <Text style={styles.when}>{orderTime(o.createdAt)}</Text>
                </View>
                <OrderStatusChip status={o.status} />
              </View>
              <Text style={styles.items} numberOfLines={2}>
                {orderSummaryText(o)}
              </Text>
              {o.status === 'priced' ? (
                <View style={styles.pricedBox}>
                  <View style={styles.priced}>
                    <Ionicons name="pricetag" size={13} color="#92400e" />
                    <Text style={styles.pricedText}>
                      দাম এসেছে · {taka(o.total, 0)}
                      {timeLeft(o.expiresAt) ? ` · ${timeLeft(o.expiresAt)} বাকি` : ''}
                    </Text>
                  </View>
                  <View style={styles.confirmRow}>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        confirmFromList(o);
                      }}
                      disabled={busyId === o.id}
                      style={[styles.confirmBtn, busyId === o.id && { opacity: 0.6 }]}
                      accessibilityRole="button"
                    >
                      <Ionicons name="checkmark-circle" size={16} color={COLORS.white} />
                      <Text style={styles.confirmBtnText}>{busyId === o.id ? 'কনফার্ম হচ্ছে…' : `দাম ঠিক আছে · কনফার্ম`}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => router.push({ pathname: '/customer/order/[id]', params: { id: o.id } })}
                      style={styles.billBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.billBtnText}>বিল দেখুন</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
              {['completed', 'cancelled'].includes(o.status) ? (
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    orderAgain(o);
                  }}
                  disabled={busyId !== null}
                  style={[styles.againBtn, busyId !== null && { opacity: 0.6 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${o.orderNo} আবার অর্ডার করুন`}
                >
                  <Ionicons name="repeat" size={17} color={COLORS.primaryDeep} />
                  <Text style={styles.againText}>{busyId === o.id ? 'অর্ডার হচ্ছে…' : 'আবার অর্ডার করুন'}</Text>
                </Pressable>
              ) : null}
              <View style={styles.cardBottom}>
                <View style={styles.way}>
                  <Ionicons name={o.fulfillment === 'pickup' ? 'storefront-outline' : 'bicycle-outline'} size={14} color={COLORS.slate500} />
                  <Text style={styles.wayText}>{o.fulfillment === 'pickup' ? 'Pickup' : 'Home delivery'}</Text>
                </View>
                <Text style={styles.total}>{o.orderType === 'request' && o.status === 'pending' ? 'দাম আসছে' : taka(o.total, 2)}</Text>
                <Ionicons name="chevron-forward" size={16} color={COLORS.slate400} />
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <LoadingState label="Loading your orders…" />
          ) : error ? (
            <View style={{ paddingHorizontal: 18 }}>
              <ErrorState message={error.message} onRetry={refetch} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="receipt-outline" size={34} color={COLORS.slate300} />
              <Text style={styles.emptyTitle}>{tab === 'active' ? 'No running orders' : 'No old orders yet'}</Text>
              <Text style={styles.emptyText}>প্রেসক্রিপশনের ছবি বা ওষুধের নাম দিয়ে অর্ডার করুন, এখানে খবর পাবেন।</Text>
              <PrimaryButton title="অর্ডার করুন" icon="document-text" onPress={() => router.navigate('/customer')} style={{ alignSelf: 'stretch', marginTop: 14 }} />
            </View>
          )
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  tabs: { flexDirection: 'row', marginTop: 14, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 22, padding: 4, gap: 4 },
  tab: { flex: 1, height: 38, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: COLORS.white },
  tabText: { fontSize: 13.5, fontWeight: '800', color: 'rgba(255,255,255,0.85)' },
  tabTextOn: { color: COLORS.primaryDeep },
  card: { marginHorizontal: 18, marginTop: 12, padding: 14, borderRadius: RADIUS.lg, backgroundColor: COLORS.white },
  cardPriced: { borderWidth: 1.5, borderColor: COLORS.amber },
  msg: { marginHorizontal: 18, marginTop: 12, padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700' },
  pricedBox: { marginTop: 10, gap: 8 },
  confirmRow: { flexDirection: 'row', gap: 8 },
  confirmBtn: { flex: 1, height: 40, borderRadius: 20, backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  confirmBtnText: { color: COLORS.white, fontSize: 12.5, fontWeight: '800' },
  againBtn: { marginTop: 10, height: 42, borderRadius: 21, backgroundColor: COLORS.primarySoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  againText: { color: COLORS.primaryDeep, fontSize: 13.5, fontWeight: '800' },
  billBtn: { height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: COLORS.slate100, alignItems: 'center', justifyContent: 'center' },
  billBtnText: { color: COLORS.slate700, fontSize: 12.5, fontWeight: '800' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  no: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  when: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  items: { fontSize: 12.5, color: COLORS.slate600, marginTop: 10, lineHeight: 18 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  way: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  wayText: { fontSize: 12, color: COLORS.slate500, fontWeight: '600' },
  total: { fontSize: 15, fontWeight: '900', color: COLORS.primaryDeep },
  priced: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: COLORS.amberSoft, alignSelf: 'flex-start' },
  pricedText: { fontSize: 12, fontWeight: '800', color: '#92400e' },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: 34, gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '900', color: COLORS.dark },
  emptyText: { fontSize: 12.5, color: COLORS.slate500, textAlign: 'center' },
});
