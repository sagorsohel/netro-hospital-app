import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ChipRow, SearchBox, ErrorState, LoadingState } from '../../components/ui';
import { useGetPharmacySalesQuery } from '../../store/api/pharmacyApi';
import { taka, num, prettyDate } from '../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../constants/theme';

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** All sales of this pharmacy: search, paid / due filter, open to see and print again */
export default function SalesList() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [term, status]);
  const { data, isLoading, isFetching, error, refetch } = useGetPharmacySalesQuery({ page, search: term, status });
  const list = data?.data || [];
  const total = data?.pagination?.total ?? list.length;
  const hasMore = list.length < total;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Invoices</Text>
          <Text style={styles.sub}>{total} sale{total === 1 ? '' : 's'}</Text>
        </View>
      </View>
      <View style={styles.filters}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Invoice no, patient, phone or seller" />
        <View style={{ marginTop: 10 }}>
          <ChipRow
            value={status}
            onChange={setStatus}
            options={[
              { key: 'all', label: 'All' },
              { key: 'Paid', label: 'Paid' },
              { key: 'Due', label: 'Due' },
            ]}
            tone={status === 'Due' ? COLORS.accent : COLORS.primary}
          />
        </View>
      </View>
      {isLoading ? (
        <LoadingState label="Loading invoices…" />
      ) : error ? (
        <View style={{ padding: 16 }}>
          <ErrorState message={error.message} onRetry={refetch} />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(x) => x.id}
          contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: insets.bottom + 30 }}
          refreshControl={<RefreshControl refreshing={isFetching && page === 1} onRefresh={() => (page === 1 ? refetch() : setPage(1))} tintColor={COLORS.primary} />}
          onEndReached={() => hasMore && !isFetching && setPage((p) => p + 1)}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={<Text style={styles.empty}>No invoices found.</Text>}
          ListFooterComponent={isFetching && page > 1 ? <ActivityIndicator color={COLORS.primary} style={{ margin: 16 }} /> : null}
          renderItem={({ item: s }) => {
            const due = num(s.dueAmount);
            // delivered order from the customer app
            const fromApp = s.source === 'app' || /^online order/i.test(String(s.paymentMethod || ''));
            return (
              <Pressable onPress={() => router.push(`/pharmacy/sale/${s.id}`)} style={({ pressed }) => [styles.card, SHADOW.card, pressed && { transform: [{ scale: 0.99 }] }]}>
                <View style={[styles.icon, { backgroundColor: due > 0 ? COLORS.accentSoft : fromApp ? '#EDE9FE' : COLORS.primarySoft }]}>
                  <Ionicons name={fromApp ? 'phone-portrait-outline' : 'receipt-outline'} size={18} color={due > 0 ? COLORS.accent : fromApp ? '#7C3AED' : COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {s.customerName}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {fromApp ? 'App order · ' : ''}#{s.invoiceNo} · {prettyDate(s.createdAt)}
                    {s.sellerName ? ` · ${s.sellerName}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.amount}>{taka(s.grandTotal, 2)}</Text>
                  <Text style={[styles.badge, due > 0 ? styles.badgeDue : styles.badgePaid]}>{due > 0 ? `Due ${taka(due)}` : 'Paid'}</Text>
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
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.dark },
  sub: { fontSize: 12.5, color: COLORS.slate500 },
  filters: { padding: 16, paddingBottom: 10 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 13, marginBottom: 10 },
  icon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  meta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  amount: { fontSize: 14.5, fontWeight: '800', color: COLORS.dark },
  badge: { fontSize: 10.5, fontWeight: '800', marginTop: 3, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  badgePaid: { backgroundColor: COLORS.primarySoft, color: COLORS.primaryDeep },
  badgeDue: { backgroundColor: COLORS.accentSoft, color: COLORS.accent },
  empty: { textAlign: 'center', color: COLORS.slate500, marginTop: 40 },
});
