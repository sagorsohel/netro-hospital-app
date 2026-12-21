import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { CurvedHeader } from '../../../components/curves';
import { ErrorState, LoadingState } from '../../../components/ui';
import { useGetRiderOrdersQuery } from '../../../store/api/riderApi';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const STATUS_BADGE = {
  confirmed: { label: 'Confirmed', bg: '#e0f2fe', color: '#0369a1' },
  packed: { label: 'Packed · Ready', bg: '#ede9fe', color: '#6d28d9' },
  out_for_delivery: { label: 'On the way', bg: '#fef3c7', color: '#b45309' },
  completed: { label: 'Delivered', bg: '#dcfce7', color: '#15803d' },
};

export default function RiderOrdersScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const user = useSelector((s) => s.auth.user);
  const [tab, setTab] = useState('mine');

  const { data, isLoading, isFetching, error, refetch } = useGetRiderOrdersQuery({ tab }, { pollingInterval: 20000, refetchOnFocus: true });
  const orders = data?.data || [];
  const counts = data?.counts || {};

  return (
    <View style={styles.root}>
      <CurvedHeader height={150 + insets.top} variant="wave">
        <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
          <View>
            <Text style={styles.hi}>Rider Panel · {user?.name || 'Rider'}</Text>
            <Text style={styles.sub}>{user?.phone || ''}</Text>
          </View>
          <View style={styles.badge}>
            <Ionicons name="bicycle" size={20} color={COLORS.primary} />
          </View>
        </View>
      </CurvedHeader>

      <View style={styles.toggleRow}>
        {[
          { id: 'mine', label: `Active (${counts.mine || 0})` },
          { id: 'done', label: 'Delivered' },
        ].map((t) => (
          <Pressable
            key={t.id}
            onPress={() => setTab(t.id)}
            style={[styles.toggleBtn, tab === t.id && styles.toggleOn]}
            accessibilityRole="button"
          >
            <Text style={[styles.toggleText, tab === t.id && styles.toggleTextOn]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {isLoading ? (
        <LoadingState label="অর্ডার লোড হচ্ছে…" />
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
              <Ionicons name={tab === 'mine' ? 'bicycle-outline' : 'checkmark-done-circle-outline'} size={42} color={COLORS.slate300} />
              <Text style={styles.emptyTitle}>{tab === 'mine' ? 'No active deliveries' : 'No delivered orders yet'}</Text>
              <Text style={styles.emptySub}>{tab === 'mine' ? 'Check the Open tab to pick up available orders.' : 'Completed orders will appear here.'}</Text>
            </View>
          }
          renderItem={({ item: o }) => {
            const st = STATUS_BADGE[o.status] || { label: o.statusLabel || o.status, bg: COLORS.slate100, color: COLORS.slate700 };
            return (
              <Pressable onPress={() => router.push(`/rider/order/${o.id}`)} style={({ pressed }) => [styles.card, SHADOW.card, pressed && { opacity: 0.92 }]}>
                <View style={styles.cardTop}>
                  <Text style={styles.orderNo}>#{o.orderNo}</Text>
                  <View style={[styles.chip, { backgroundColor: st.bg }]}>
                    <Text style={[styles.chipText, { color: st.color }]}>{st.label}</Text>
                  </View>
                </View>
                <Text style={styles.name}>{o.customerName}</Text>
                <Text style={styles.addr} numberOfLines={2}>
                  <Ionicons name="location-outline" size={13} color={COLORS.slate500} /> {o.deliveryAddress || 'No address'}
                </Text>
                <View style={styles.cardFoot}>
                  <Text style={styles.cash}>Collect {taka(o.cashToCollect, 0)}</Text>
                  <View style={styles.openBtn}>
                    <Text style={styles.openText}>Open</Text>
                    <Ionicons name="chevron-forward" size={14} color={COLORS.primary} />
                  </View>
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
  hero: { paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hi: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  badge: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  toggleRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, marginTop: -22, zIndex: 10 },
  toggleBtn: { flex: 1, height: 42, borderRadius: 21, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  toggleOn: { backgroundColor: COLORS.primaryDeep },
  toggleText: { fontSize: 13, fontWeight: '800', color: COLORS.slate600 },
  toggleTextOn: { color: COLORS.white },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 15 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNo: { fontSize: 13, fontWeight: '800', color: COLORS.slate500 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  chipText: { fontSize: 11, fontWeight: '800' },
  name: { fontSize: 16, fontWeight: '900', color: COLORS.dark, marginTop: 6 },
  addr: { fontSize: 13, color: COLORS.slate600, marginTop: 4, lineHeight: 18 },
  cardFoot: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.slate100, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cash: { fontSize: 15, fontWeight: '900', color: COLORS.primaryInk },
  openBtn: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  openText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  empty: { paddingVertical: 60, alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.slate600 },
  emptySub: { fontSize: 12.5, color: COLORS.slate400, textAlign: 'center', paddingHorizontal: 24 },
});
