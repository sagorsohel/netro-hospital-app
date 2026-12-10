import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { PharmacyHeader, NoAccess, EXPIRY_TONE } from '../../../components/pharmacy-ui';
import { ChipRow, SearchBox, ErrorState, LoadingState } from '../../../components/ui';
import { useGetPharmacyMedicinesQuery } from '../../../store/api/pharmacyApi';
import { userPermissions, expiryInfo } from '../../../lib/pharmacy';
import { taka, num, prettyDate } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function PharmacyStock() {
  const router = useRouter();
  const user = useSelector((s) => s.auth.user);
  const perms = userPermissions(user);
  const canSee = perms.includes('inventory') || perms.includes('stock_in');
  const canAdd = perms.includes('stock_in');

  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const [expiry, setExpiry] = useState('all');
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [term, expiry]);

  const { data, isLoading, isFetching, error, refetch } = useGetPharmacyMedicinesQuery({ page, search: term, expiry }, { skip: !canSee });
  const list = data?.data || [];
  const total = data?.pagination?.total ?? list.length;
  const counts = data?.expiryCounts || {};
  const hasMore = list.length < total;

  if (!canSee) {
    return (
      <View style={styles.root}>
        <PharmacyHeader title="Stock" subtitle="Medicines" height={150} />
        <NoAccess page="Medicine stock" />
      </View>
    );
  }

  const header = (
    <>
      <PharmacyHeader title="Medicine stock" subtitle={`${total} medicine${total === 1 ? '' : 's'}`} height={196}>
        <View style={{ marginTop: 14 }}>
          <SearchBox value={search} onChangeText={setSearch} placeholder="Search name, generic or batch" />
        </View>
      </PharmacyHeader>
      <View style={styles.filters}>
        <ChipRow
          value={expiry}
          onChange={setExpiry}
          options={[
            { key: 'all', label: 'All', count: counts.all },
            { key: 'soon', label: 'Expiring soon', count: counts.soon },
            { key: 'expired', label: 'Expired', count: counts.expired },
          ]}
          tone={expiry === 'expired' ? COLORS.accent : expiry === 'soon' ? COLORS.amber : COLORS.primary}
        />
      </View>
      {isLoading ? <LoadingState label="Loading medicines…" /> : null}
      {error ? (
        <View style={{ paddingHorizontal: 16 }}>
          <ErrorState message={error.message} onRetry={refetch} />
        </View>
      ) : null}
    </>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={isLoading || error ? [] : list}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 130 }}
        refreshControl={<RefreshControl refreshing={isFetching && page === 1 && !isLoading} onRefresh={() => (page === 1 ? refetch() : setPage(1))} tintColor={COLORS.primary} />}
        onEndReached={() => hasMore && !isFetching && setPage((p) => p + 1)}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          !isLoading && !error ? (
            <View style={styles.empty}>
              <Ionicons name="cube-outline" size={34} color={COLORS.slate300} />
              <Text style={styles.emptyText}>{term ? `No medicine found for “${term}”.` : 'No medicines here yet.'}</Text>
            </View>
          ) : null
        }
        ListFooterComponent={isFetching && page > 1 ? <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} /> : null}
        renderItem={({ item: m }) => <MedicineCard m={m} />}
        showsVerticalScrollIndicator={false}
      />
      {canAdd && (
        <Pressable onPress={() => router.push('/pharmacy/add-medicine')} style={({ pressed }) => [styles.fab, SHADOW.float, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button" accessibilityLabel="Add medicine">
          <Ionicons name="add" size={22} color={COLORS.white} />
          <Text style={styles.fabText}>Add medicine</Text>
        </Pressable>
      )}
    </View>
  );
}

function MedicineCard({ m }) {
  const pieces = num(m.totalPieces);
  const per = num(m.piecePerPacket) || 1;
  const low = pieces > 0 && pieces <= num(m.minThresholdPieces || 0);
  const exp = expiryInfo(m.expiryDate);
  const tone = EXPIRY_TONE[exp.tone];
  return (
    <View style={[styles.card, SHADOW.card, exp.tone === 'expired' && { borderColor: '#fecdd3' }, exp.tone === 'soon' && { borderColor: '#fde68a' }]}>
      <View style={styles.cardTop}>
        <View style={[styles.medIcon, { backgroundColor: pieces <= 0 ? COLORS.accentSoft : COLORS.primarySoft }]}>
          <Ionicons name="medical" size={17} color={pieces <= 0 ? COLORS.accent : COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>
            {m.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {m.generic}
            {m.category ? ` · ${m.category}` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.price}>{taka(m.unitSellingPrice, 2)}</Text>
          <Text style={styles.priceSub}>per piece</Text>
        </View>
      </View>
      <View style={styles.cardBottom}>
        <View style={[styles.badge, { backgroundColor: pieces <= 0 ? COLORS.accentSoft : low ? COLORS.amberSoft : COLORS.slate100 }]}>
          <Ionicons name="cube-outline" size={12} color={pieces <= 0 ? COLORS.accent : low ? COLORS.amber : COLORS.slate600} />
          <Text style={[styles.badgeText, { color: pieces <= 0 ? COLORS.accent : low ? COLORS.amber : COLORS.slate600 }]}>
            {pieces <= 0 ? 'Out of stock' : `${pieces} pcs${per > 1 ? ` · ${Math.floor(pieces / per)} strips` : ''}`}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: tone.bg }]}>
          <Ionicons name="calendar-outline" size={12} color={tone.fg} />
          <Text style={[styles.badgeText, { color: tone.fg }]}>{exp.tone === 'ok' ? `Exp ${prettyDate(m.expiryDate)}` : exp.tone === 'expired' ? `Expired ${prettyDate(m.expiryDate)}` : exp.label}</Text>
        </View>
        {m.rackLocation ? (
          <View style={[styles.badge, { backgroundColor: COLORS.secondarySoft }]}>
            <Text style={[styles.badgeText, { color: COLORS.secondary }]}>{m.rackLocation}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  filters: { paddingHorizontal: 16, marginTop: -4, marginBottom: 10 },
  card: { marginHorizontal: 16, marginBottom: 10, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 14, gap: 10, borderWidth: 1, borderColor: 'transparent' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14.5, fontWeight: '800', color: COLORS.dark },
  meta: { fontSize: 12, color: COLORS.slate500, marginTop: 2 },
  price: { fontSize: 15, fontWeight: '800', color: COLORS.primaryDeep },
  priceSub: { fontSize: 10.5, color: COLORS.slate400 },
  cardBottom: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  emptyText: { fontSize: 13.5, color: COLORS.slate500 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 104,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 50,
    paddingHorizontal: 18,
    borderRadius: 25,
    backgroundColor: COLORS.primary,
  },
  fabText: { color: COLORS.white, fontSize: 14.5, fontWeight: '800' },
});
