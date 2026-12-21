import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { CurvedHeader } from '../../../components/curves';
import { ErrorState, LoadingState } from '../../../components/ui';
import { useGetRiderOrdersQuery, useRiderAcceptMutation } from '../../../store/api/riderApi';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

export default function RiderAvailableScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data, isLoading, isFetching, error, refetch } = useGetRiderOrdersQuery({ tab: 'available' }, { pollingInterval: 15000, refetchOnFocus: true });
  const [accept, { isLoading: accepting }] = useRiderAcceptMutation();
  const [msg, setMsg] = useState(null);
  const orders = data?.data || [];

  const take = async (id) => {
    setMsg(null);
    try {
      const r = await accept(id).unwrap();
      setMsg({ ok: true, text: r?.message || 'Order assigned to you!' });
      router.push(`/rider/order/${id}`);
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'Could not take this order.' });
      refetch();
    }
  };

  return (
    <View style={styles.root}>
      <CurvedHeader height={140 + insets.top} variant="wave">
        <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
          <Text style={styles.hi}>Available Orders ({orders.length})</Text>
          <Text style={styles.sub}>Tap "Pick Order" to deliver it</Text>
        </View>
      </CurvedHeader>

      {msg ? (
        <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]}>
          <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
        </View>
      ) : null}

      {isLoading ? (
        <LoadingState label="খুঁজছি…" />
      ) : error ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error?.message || 'Could not load orders.'} onRetry={refetch} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 12 }}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="cube-outline" size={42} color={COLORS.slate300} />
              <Text style={styles.emptyTitle}>No open orders right now</Text>
              <Text style={styles.emptySub}>Packed delivery orders without a rider will show here.</Text>
            </View>
          }
          renderItem={({ item: o }) => (
            <View style={[styles.card, SHADOW.card]}>
              <View style={styles.top}>
                <Text style={styles.orderNo}>#{o.orderNo}</Text>
                <Text style={styles.dist}>{o.distanceKm ? `${o.distanceKm.toFixed(1)} km` : o.statusLabel}</Text>
              </View>
              <Text style={styles.name}>{o.customerName}</Text>
              <Text style={styles.addr} numberOfLines={2}>
                {o.deliveryAddress || 'No address'}
              </Text>
              <View style={styles.foot}>
                <View>
                  <Text style={styles.cashLabel}>Cash to collect</Text>
                  <Text style={styles.cash}>{taka(o.cashToCollect, 0)}</Text>
                </View>
                <Pressable onPress={() => take(o.id)} disabled={accepting} style={[styles.btn, accepting && { opacity: 0.6 }]} accessibilityRole="button">
                  <Ionicons name="hand-left" size={16} color={COLORS.white} />
                  <Text style={styles.btnText}>Pick Order</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  hero: { paddingHorizontal: 20 },
  hi: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  msg: { marginHorizontal: 16, marginTop: 10, padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 15 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { fontSize: 13, fontWeight: '800', color: COLORS.slate500 },
  dist: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  name: { fontSize: 16, fontWeight: '900', color: COLORS.dark, marginTop: 6 },
  addr: { fontSize: 13, color: COLORS.slate600, marginTop: 4, lineHeight: 18 },
  foot: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.slate100, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cashLabel: { fontSize: 11, color: COLORS.slate500 },
  cash: { fontSize: 17, fontWeight: '900', color: COLORS.primaryInk },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 42, paddingHorizontal: 18, borderRadius: 21, backgroundColor: COLORS.primary },
  btnText: { color: COLORS.white, fontSize: 13.5, fontWeight: '800' },
  empty: { paddingVertical: 60, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.slate600 },
  emptySub: { fontSize: 12.5, color: COLORS.slate400, textAlign: 'center', paddingHorizontal: 24 },
});
