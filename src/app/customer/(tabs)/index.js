import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { PharmacyHeader, Stepper, PrimaryButton } from '../../../components/pharmacy-ui';
import { ChipRow, ErrorState, LoadingState, SearchBox } from '../../../components/ui';
import { MedThumb } from '../../../components/order-ui';
import { useGetShopCategoriesQuery, useGetShopInfoQuery, useGetShopMedicinesQuery } from '../../../store/api/customerApi';
import { addToCart, selectCartCount, selectCartTotal } from '../../../store/slices/cartSlice';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Shop: medicines in stock at the main branch. Add to cart by piece or strip. */
export default function ShopScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user);
  const cartCount = useSelector(selectCartCount);
  const cartTotal = useSelector(selectCartTotal);
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const [category, setCategory] = useState('all');
  const [limit, setLimit] = useState(30);
  useEffect(() => setLimit(30), [term, category]);

  const { data: info } = useGetShopInfoQuery(undefined, { refetchOnFocus: true });
  const { data: cats } = useGetShopCategoriesQuery();
  const { data, isLoading, isFetching, error, refetch } = useGetShopMedicinesQuery({ search: term, category, limit });
  const list = data?.data || [];
  const total = data?.pagination?.total ?? list.length;
  const [picked, setPicked] = useState(null);

  const catOptions = useMemo(
    () => [{ key: 'all', label: 'All' }, ...(cats || []).filter((c) => c.category).map((c) => ({ key: c.category, label: c.category, count: c.count }))],
    [cats]
  );

  const closed = info && !info.ordersEnabled;

  const header = (
    <View>
      <PharmacyHeader
        height={226}
        subtitle={`${greeting()}, ${user?.name?.split(' ')[0] || ''}`}
        title="Order medicine"
        right={
          <Pressable onPress={() => router.navigate('/customer/cart')} style={styles.cartBtn} accessibilityLabel={`Cart, ${cartCount} items`}>
            <Ionicons name="bag-handle" size={21} color={COLORS.primaryDeep} />
            {cartCount > 0 ? (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            ) : null}
          </Pressable>
        }
      >
        <View style={styles.branch}>
          <Ionicons name="storefront" size={13} color={COLORS.cream} />
          <Text style={styles.branchText} numberOfLines={1}>
            {info?.pharmacy?.name ? `From ${info.pharmacy.name}` : 'Netro Pharmacy'}
            {info?.deliveryEnabled ? ' · Home delivery' : ''}
            {info?.pickupEnabled ? ' · Pickup' : ''}
          </Text>
        </View>
        <View style={{ marginTop: 14 }}>
          <SearchBox value={search} onChangeText={setSearch} placeholder="Search medicine or generic name" />
        </View>
      </PharmacyHeader>
      <View style={styles.pad}>
        {closed ? (
          <View style={styles.closed}>
            <Ionicons name="moon" size={18} color={COLORS.amber} />
            <Text style={styles.closedText}>{info.message || 'Online ordering is closed right now.'} You can still look at medicines.</Text>
          </View>
        ) : null}
        {catOptions.length > 1 ? <ChipRow options={catOptions} value={category} onChange={setCategory} /> : null}
        <Text style={styles.count}>
          {total} medicine{total === 1 ? '' : 's'} available
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={isLoading || error ? [] : list}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 130 + (cartCount ? 70 : 0) }}
        refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
        renderItem={({ item }) => <MedicineCard m={item} onAdd={() => setPicked(item)} disabled={closed} />}
        ListEmptyComponent={
          isLoading ? (
            <LoadingState label="Loading medicines…" />
          ) : error ? (
            <View style={styles.pad}>
              <ErrorState message={error.message} onRetry={refetch} />
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="search" size={30} color={COLORS.slate300} />
              <Text style={styles.emptyTitle}>No medicine found</Text>
              <Text style={styles.emptyText}>Try another name. Not in stock? Call the pharmacy.</Text>
            </View>
          )
        }
        ListFooterComponent={
          list.length < total ? (
            <Pressable onPress={() => setLimit((l) => l + 30)} style={styles.more} accessibilityRole="button">
              {isFetching ? <ActivityIndicator color={COLORS.primary} /> : <Text style={styles.moreText}>Show more medicines</Text>}
            </Pressable>
          ) : null
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />

      {cartCount > 0 ? (
        <Pressable
          onPress={() => router.navigate('/customer/cart')}
          style={({ pressed }) => [styles.cartBar, SHADOW.float, { bottom: Math.max(insets.bottom, 12) + 80 }, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
        >
          <View style={styles.cartBarCount}>
            <Text style={styles.cartBarCountText}>{cartCount}</Text>
          </View>
          <Text style={styles.cartBarText}>View cart</Text>
          <Text style={styles.cartBarTotal}>{taka(cartTotal, 2)}</Text>
          <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
        </Pressable>
      ) : null}

      <AddSheet medicine={picked} onClose={() => setPicked(null)} />
    </View>
  );
}

function MedicineCard({ m, onAdd, disabled }) {
  const inCart = useSelector((s) => Object.values(s.cart.lines).filter((l) => l.medicineId === m.id).reduce((a, l) => a + l.quantity, 0));
  return (
    <View style={[styles.card, SHADOW.card]}>
      <MedThumb uri={m.imageUrl} size={54} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.medName} numberOfLines={1}>{m.name}</Text>
        <Text style={styles.medGeneric} numberOfLines={1}>
          {m.generic || m.category || ' '}
        </Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{taka(m.piecePrice, 2)}</Text>
          <Text style={styles.per}>/{String(m.unit).toLowerCase()}</Text>
          {m.perStrip > 1 ? (
            <Text style={styles.stripPrice}>
              {' '}· {taka(m.stripPrice, 2)}/{String(m.strip).toLowerCase()}
            </Text>
          ) : null}
        </View>
        {m.lowStock ? <Text style={styles.low}>Only a few left</Text> : null}
      </View>
      <Pressable
        onPress={onAdd}
        disabled={disabled}
        style={({ pressed }) => [styles.addBtn, inCart > 0 && styles.addBtnOn, disabled && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.94 }] }]}
        accessibilityRole="button"
        accessibilityLabel={`Add ${m.name}`}
      >
        {inCart > 0 ? <Text style={styles.addCount}>{inCart}</Text> : <Ionicons name="add" size={22} color={COLORS.white} />}
      </Pressable>
    </View>
  );
}

/** Bottom sheet: choose piece or strip, and how many */
function AddSheet({ medicine: m, onClose }) {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const [unitType, setUnitType] = useState('piece');
  const [qty, setQty] = useState(1);
  useEffect(() => {
    if (m) {
      setUnitType(m.perStrip > 1 && m.available >= m.perStrip ? 'strip' : 'piece');
      setQty(1);
    }
  }, [m]);
  if (!m) return null;
  const canStrip = m.perStrip > 1 && m.available >= m.perStrip;
  const per = unitType === 'strip' ? m.perStrip : 1;
  const max = Math.max(1, Math.floor(m.available / per));
  const price = unitType === 'strip' ? m.stripPrice : m.piecePrice;
  const add = () => {
    dispatch(addToCart({ medicine: m, unitType, quantity: Math.min(qty, max) }));
    onClose();
  };
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.grabber} />
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <MedThumb uri={m.imageUrl} size={58} />
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetName}>{m.name}</Text>
            {m.generic ? <Text style={styles.medGeneric}>{m.generic}</Text> : null}
            {m.dosage ? <Text style={styles.dosage}>{m.dosage}</Text> : null}
          </View>
        </View>

        {canStrip ? (
          <View style={styles.units}>
            {[
              { key: 'strip', label: `${m.strip} (${m.perStrip} ${String(m.unit).toLowerCase()})`, price: m.stripPrice },
              { key: 'piece', label: `Single ${String(m.unit).toLowerCase()}`, price: m.piecePrice },
            ].map((u) => {
              const on = u.key === unitType;
              return (
                <Pressable
                  key={u.key}
                  onPress={() => {
                    setUnitType(u.key);
                    setQty(1);
                  }}
                  style={[styles.unit, on && styles.unitOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={18} color={on ? COLORS.primary : COLORS.slate400} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.unitLabel}>{u.label}</Text>
                    <Text style={styles.unitPrice}>{taka(u.price, 2)}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.qtyRow}>
          <View>
            <Text style={styles.qtyLabel}>How many?</Text>
            <Text style={styles.qtyHint}>
              {max} {unitType === 'strip' ? String(m.strip).toLowerCase() : String(m.unit).toLowerCase()} available
            </Text>
          </View>
          <Stepper value={qty} onChange={setQty} min={1} max={max} />
        </View>

        <PrimaryButton title={`Add to cart · ${taka(price * qty, 2)}`} icon="bag-add" onPress={add} style={{ marginTop: 18 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  pad: { paddingHorizontal: 18 },
  branch: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  branchText: { flex: 1, color: COLORS.cream, fontSize: 12.5, fontWeight: '600' },
  cartBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  cartBadge: { position: 'absolute', top: -3, right: -3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 4, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  cartBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '900' },
  closed: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.amberSoft, marginBottom: 12 },
  closedText: { flex: 1, fontSize: 12.5, color: '#92400e', lineHeight: 18, fontWeight: '600' },
  count: { fontSize: 12, color: COLORS.slate500, fontWeight: '700', marginTop: 12, marginBottom: 6 },
  card: { marginHorizontal: 18, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: RADIUS.lg, backgroundColor: COLORS.white },
  medName: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  medGeneric: { fontSize: 12, color: COLORS.slate500, marginTop: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: 5 },
  price: { fontSize: 15, fontWeight: '900', color: COLORS.primaryDeep },
  per: { fontSize: 11.5, color: COLORS.slate500 },
  stripPrice: { fontSize: 11.5, color: COLORS.slate600, fontWeight: '700' },
  low: { fontSize: 10.5, color: COLORS.amber, fontWeight: '800', marginTop: 3 },
  addBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  addBtnOn: { backgroundColor: COLORS.primaryDeep },
  addCount: { color: COLORS.white, fontWeight: '900', fontSize: 15 },
  empty: { alignItems: 'center', paddingVertical: 50, gap: 6, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  emptyText: { fontSize: 12.5, color: COLORS.slate500, textAlign: 'center' },
  more: { margin: 18, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  moreText: { color: COLORS.primary, fontWeight: '800', fontSize: 13.5 },
  cartBar: { position: 'absolute', left: 22, right: 22, height: 56, borderRadius: 28, backgroundColor: COLORS.primaryDeep, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  cartBarCount: { minWidth: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  cartBarCountText: { color: COLORS.primaryDeep, fontWeight: '900', fontSize: 13 },
  cartBarText: { flex: 1, color: COLORS.white, fontWeight: '800', fontSize: 15 },
  cartBarTotal: { color: COLORS.cream, fontWeight: '900', fontSize: 15 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 20, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: COLORS.slate200, marginBottom: 16 },
  sheetName: { fontSize: 17, fontWeight: '900', color: COLORS.dark },
  dosage: { fontSize: 11.5, color: COLORS.secondary, marginTop: 3, fontWeight: '600' },
  units: { gap: 8, marginTop: 18 },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.slate200 },
  unitOn: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  unitLabel: { fontSize: 13.5, fontWeight: '700', color: COLORS.dark },
  unitPrice: { fontSize: 13, fontWeight: '900', color: COLORS.primaryDeep, marginTop: 1 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  qtyLabel: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  qtyHint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
});
