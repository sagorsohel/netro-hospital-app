import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { PharmacyHeader, StatTile } from '../../../components/pharmacy-ui';
import { AttendanceCard } from '../../../components/attendance-card';
import { Card, ErrorState, LoadingState, SectionTitle, EmptyLine } from '../../../components/ui';
import { useGetOnlineOrderSummaryQuery, useGetPharmacyOverviewQuery } from '../../../store/api/pharmacyApi';
import { PERMISSION_LABELS, roleLabel, userPermissions } from '../../../lib/pharmacy';
import { shortTaka, taka, prettyDate, num } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function PharmacyHome() {
  const router = useRouter();
  const { user, pharmacy } = useSelector((s) => s.auth);
  const perms = userPermissions(user);
  const canDash = perms.includes('dashboard');
  const { data, isLoading, isFetching, error, refetch } = useGetPharmacyOverviewQuery(undefined, { skip: !canDash });

  // online orders from the customer app reach the main branch only
  const canOrders = perms.includes('online_orders') && Boolean(pharmacy?.isMainBranch);
  const { data: orderSum } = useGetOnlineOrderSummaryQuery(undefined, { skip: !canOrders, pollingInterval: 30000 });
  const actions = [
    canOrders && {
      key: 'orders',
      icon: 'phone-portrait',
      label: 'Online orders',
      sub: orderSum?.pending ? `${orderSum.pending} new · ${orderSum.active} open` : `${orderSum?.active || 0} open`,
      tone: '#7C3AED',
      badge: orderSum?.pending || 0,
      go: () => router.push('/pharmacy/orders'),
    },
    perms.includes('pos') && { key: 'pos', icon: 'cart', label: 'New sale', sub: 'POS billing', tone: COLORS.primary, go: () => router.navigate('/pharmacy/pos') },
    perms.includes('stock_in') && { key: 'add', icon: 'add-circle', label: 'Add medicine', sub: 'New stock', tone: COLORS.secondary, go: () => router.push('/pharmacy/add-medicine') },
    (perms.includes('invoices') || perms.includes('pos')) && { key: 'sales', icon: 'receipt', label: 'Invoices', sub: 'Sales & reprint', tone: COLORS.accent, go: () => router.push('/pharmacy/sales') },
    (perms.includes('inventory') || perms.includes('stock_in')) && { key: 'stock', icon: 'cube', label: 'Medicine stock', sub: 'Search & expiry', tone: COLORS.amber, go: () => router.navigate('/pharmacy/stock') },
  ].filter(Boolean);

  const t = data?.totals;
  const today = data?.today;
  const stock = data?.stock;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: 120 }}
      refreshControl={canDash ? <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} /> : undefined}
      showsVerticalScrollIndicator={false}
    >
      <PharmacyHeader
        height={canDash ? 250 : 200}
        subtitle={`${greeting()}, ${user?.name?.split(' ')[0] || ''}`}
        title={pharmacy?.name || 'Pharmacy'}
        logoUrl={pharmacy?.logoUrl}
        right={
          <View style={styles.idBadge}>
            <Text style={styles.idText}>#{pharmacy?.id}</Text>
          </View>
        }
      >
        <View style={styles.roleRow}>
          <View style={styles.roleChip}>
            <Ionicons name="shield-checkmark" size={12} color={COLORS.cream} />
            <Text style={styles.roleText}>{roleLabel(user?.role)}</Text>
          </View>
          {pharmacy?.address ? (
            <Text style={styles.addr} numberOfLines={1}>
              {pharmacy.address}
            </Text>
          ) : null}
        </View>
        {canDash && today ? (
          <View style={styles.todayCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayLabel}>Sold today</Text>
              <Text style={styles.todayValue}>{taka(today.sales)}</Text>
            </View>
            <View style={styles.todaySplit} />
            <View style={styles.todaySide}>
              <Text style={styles.todaySmall}>{today.invoices} bills</Text>
              <Text style={styles.todaySmall}>Profit {shortTaka(today.grossProfit)}</Text>
            </View>
          </View>
        ) : null}
      </PharmacyHeader>

      <View style={styles.body}>
        <AttendanceCard />

        {actions.length > 0 && (
          <View style={styles.actions}>
            {actions.map((a) => (
              <Pressable key={a.key} onPress={a.go} style={({ pressed }) => [styles.action, SHADOW.card, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityRole="button">
                {a.badge ? (
                  <View style={styles.actionBadge}>
                    <Text style={styles.actionBadgeText}>{a.badge}</Text>
                  </View>
                ) : null}
                <View style={[styles.actionIcon, { backgroundColor: `${a.tone}18` }]}>
                  <Ionicons name={a.icon} size={22} color={a.tone} />
                </View>
                <Text style={styles.actionLabel}>{a.label}</Text>
                <Text style={styles.actionSub}>{a.sub}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {canDash ? (
          isLoading ? (
            <LoadingState label="Loading pharmacy figures…" />
          ) : error ? (
            <ErrorState message={error.message} onRetry={refetch} />
          ) : t ? (
            <>
              <Text style={styles.groupTitle}>Money (all time)</Text>
              <View style={styles.grid}>
                <StatTile icon="trending-up" label="Total sales" value={shortTaka(t.sales)} />
                <StatTile icon="wallet" label="Net profit" value={shortTaka(t.netProfit)} tone={t.netProfit < 0 ? COLORS.accent : COLORS.primary} />
              </View>
              <View style={[styles.grid, { marginTop: 10 }]}>
                <StatTile icon="cash" label="Cash in hand" value={shortTaka(t.cashBalance)} tone={COLORS.secondary} />
                <StatTile icon="people" label="Patients owe" value={shortTaka(t.customerDue)} tone={COLORS.amber} />
              </View>

              <Text style={styles.groupTitle}>Stock</Text>
              <View style={styles.grid}>
                <StatTile icon="medkit" label="Medicines" value={num(stock?.medicines).toLocaleString()} />
                <StatTile icon="alert-circle" label="Low stock" value={String(stock?.lowStock ?? 0)} tone={COLORS.amber} />
              </View>
              <View style={[styles.grid, { marginTop: 10 }]}>
                <StatTile icon="time" label="Expiring soon" value={String(stock?.expiringSoon ?? 0)} tone={COLORS.amber} />
                <StatTile icon="close-circle" label="Expired" value={String(stock?.expired ?? 0)} tone={COLORS.accent} />
              </View>

              <Card style={{ marginTop: 16 }}>
                <SectionTitle icon="receipt-outline" title="Recent sales" />
                {(data.recentSales || []).length === 0 ? (
                  <EmptyLine text="No sales yet." />
                ) : (
                  data.recentSales.slice(0, 6).map((s, i, arr) => (
                    <View key={s.id} style={[styles.saleRow, i < arr.length - 1 && styles.divider]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.saleName} numberOfLines={1}>
                          {s.customerName}
                        </Text>
                        <Text style={styles.saleMeta}>
                          {s.invoiceNo} · {prettyDate(s.createdAt)}
                          {s.sellerName ? ` · ${s.sellerName}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.saleAmt}>{taka(s.grandTotal)}</Text>
                    </View>
                  ))
                )}
              </Card>

              {(data.topMedicines || []).length > 0 && (
                <Card style={{ marginTop: 14 }}>
                  <SectionTitle icon="flame-outline" title="Best selling medicines" tone={COLORS.accent} />
                  {data.topMedicines.slice(0, 5).map((m, i, arr) => (
                    <View key={`${m.medicineId}-${i}`} style={[styles.saleRow, i < arr.length - 1 && styles.divider]}>
                      <View style={styles.rank}>
                        <Text style={styles.rankText}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.saleName} numberOfLines={1}>
                          {m.name}
                        </Text>
                        <Text style={styles.saleMeta}>{num(m.pieces).toLocaleString()} pcs sold</Text>
                      </View>
                      <Text style={styles.saleAmt}>{shortTaka(m.revenue)}</Text>
                    </View>
                  ))}
                </Card>
              )}
            </>
          ) : null
        ) : (
          <Card style={{ marginTop: 6 }}>
            <SectionTitle icon="key-outline" title="Pages you can use" hint="Set by your pharmacy owner" />
            <View style={styles.permWrap}>
              {perms.map((k) => (
                <View key={k} style={styles.permChip}>
                  <Ionicons name="checkmark-circle" size={13} color={COLORS.primary} />
                  <Text style={styles.permText}>{PERMISSION_LABELS[k] || k}</Text>
                </View>
              ))}
            </View>
          </Card>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  idBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)' },
  idText: { color: COLORS.cream, fontWeight: '800', fontSize: 12.5 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  roleChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.18)' },
  roleText: { color: COLORS.cream, fontSize: 11.5, fontWeight: '800' },
  addr: { flex: 1, color: 'rgba(255,255,255,0.75)', fontSize: 12 },
  todayCard: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  todayLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '700' },
  todayValue: { color: COLORS.white, fontSize: 26, fontWeight: '800', marginTop: 2 },
  todaySplit: { width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.2)' },
  todaySide: { gap: 4 },
  todaySmall: { color: COLORS.cream, fontSize: 12.5, fontWeight: '700' },
  body: { paddingHorizontal: 18, marginTop: -6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 6 },
  action: { flexBasis: '47%', flexGrow: 1, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 12, gap: 3 },
  actionIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  actionLabel: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  actionSub: { fontSize: 11, color: COLORS.slate500 },
  actionBadge: { position: 'absolute', top: 10, right: 10, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' },
  actionBadgeText: { color: COLORS.white, fontSize: 11, fontWeight: '900' },
  groupTitle: { fontSize: 13, fontWeight: '800', color: COLORS.slate600, marginTop: 18, marginBottom: 10, marginLeft: 2 },
  grid: { flexDirection: 'row', gap: 10 },
  saleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.slate200 },
  saleName: { fontSize: 13.5, fontWeight: '700', color: COLORS.dark },
  saleMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  saleAmt: { fontSize: 14, fontWeight: '800', color: COLORS.primaryDeep },
  rank: { width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 12, fontWeight: '800', color: COLORS.accent },
  permWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  permChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.primarySoft },
  permText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryDeep },
});
