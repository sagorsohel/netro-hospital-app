import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ChipRow, SearchBox, ErrorState, LoadingState } from '../../components/ui';
import { OrderStatusChip } from '../../components/order-ui';
import { useGetOnlineOrdersQuery } from '../../store/api/pharmacyApi';
import { orderTime } from '../../lib/pharmacy';
import { taka } from '../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../constants/theme';

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Online orders from the customer app (main branch only) */
export default function OnlineOrders() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const [status, setStatus] = useState('pending');
  const { data, isLoading, isFetching, error, refetch } = useGetOnlineOrdersQuery({ status, ...(term ? { search: term } : {}) }, { pollingInterval: 20000 });
  const list = data?.data || [];
  const c = data?.counts || {};

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Online orders</Text>
          <Text style={styles.sub}>From the Netro Pharmacy app</Text>
        </View>
      </View>
      <View style={styles.filters}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Order no, name or phone" />
        <View style={{ marginTop: 10 }}>
          <ChipRow
            value={status}
            onChange={setStatus}
            tone={status === 'pending' ? COLORS.accent : COLORS.primary}
            options={[
              { key: 'pending', label: 'New', count: c.pending || 0 },
              { key: 'active', label: 'All open', count: c.active || 0 },
              { key: 'confirmed', label: 'Confirmed', count: c.confirmed || 0 },
              { key: 'packed', label: 'Packed', count: c.packed || 0 },
              { key: 'out_for_delivery', label: 'On the way', count: c.out_for_delivery || 0 },
              { key: 'ready_for_pickup', label: 'Pickup', count: c.ready_for_pickup || 0 },
              { key: 'completed', label: 'Delivered' },
              { key: 'cancelled', label: 'Cancelled' },
            ]}
          />
        </View>
      </View>
      {isLoading ? (
        <LoadingState label="Loading orders…" />
      ) : error ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error.message} onRetry={refetch} />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(o) => o.id}
          contentContainerStyle={{ padding: 18, paddingTop: 6, paddingBottom: insets.bottom + 30 }}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="phone-portrait-outline" size={32} color={COLORS.slate300} />
              <Text style={styles.emptyText}>{status === 'pending' ? 'No new orders. New ones show here.' : 'No orders here.'}</Text>
            </View>
          }
          renderItem={({ item: o }) => {
            const items = Array.isArray(o.items) ? o.items : [];
            return (
              <Pressable
                onPress={() => router.push({ pathname: '/pharmacy/order/[id]', params: { id: o.id } })}
                style={({ pressed }) => [styles.card, SHADOW.card, o.status === 'pending' && styles.cardNew, pressed && { transform: [{ scale: 0.99 }] }]}
                accessibilityRole="button"
              >
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={1}>{o.customerName}</Text>
                    <Text style={styles.meta}>
                      #{o.orderNo} · {orderTime(o.createdAt)}
                    </Text>
                  </View>
                  <OrderStatusChip status={o.status} />
                </View>
                <Text style={styles.items} numberOfLines={1}>
                  {items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}
                </Text>
                <View style={styles.row}>
                  <Ionicons name={o.fulfillment === 'pickup' ? 'storefront-outline' : 'bicycle-outline'} size={14} color={COLORS.slate500} />
                  <Text style={[styles.meta, { flex: 1 }]}>
                    {o.fulfillment === 'pickup' ? 'Pickup' : 'Delivery'}
                    {o.prescriptionUrl ? ' · Prescription' : ''}
                  </Text>
                  <Text style={styles.total}>{taka(o.total, 2)}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 20, fontWeight: '900', color: COLORS.dark },
  sub: { fontSize: 12, color: COLORS.slate500 },
  filters: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
  card: { padding: 14, borderRadius: RADIUS.lg, backgroundColor: COLORS.white, marginTop: 10, gap: 8 },
  cardNew: { borderWidth: 1.5, borderColor: '#fecdd3' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  meta: { fontSize: 11.5, color: COLORS.slate500 },
  items: { fontSize: 12.5, color: COLORS.slate600 },
  total: { fontSize: 15, fontWeight: '900', color: COLORS.primaryDeep },
  empty: { alignItems: 'center', paddingVertical: 50, gap: 8 },
  emptyText: { fontSize: 13, color: COLORS.slate500 },
});
