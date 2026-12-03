import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CurvedHeader } from '../../components/curves';
import { ImageViewer } from '../../components/image-viewer';
import { Card, ChipRow, EmptyLine, ErrorState, LoadingState, ProgressBar, SearchBox, Segmented, SectionTitle } from '../../components/ui';
import { useGetEquipmentListQuery, useGetExpensesQuery, useGetHospitalOverviewQuery } from '../../store/api/shareholderApi';
import { fileUrl } from '../../lib/config';
import { num, prettyDate, shortTaka, taka } from '../../lib/format';
import { COLORS, SHADOW } from '../../constants/theme';

/* ---------- helpers ---------- */

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PERIODS = [
  { key: 'all', label: 'All time' },
  { key: 'today', label: 'Today' },
  { key: 'month', label: 'This month' },
  { key: 'last', label: 'Last month' },
  { key: 'year', label: 'This year' },
];

const periodRange = (key) => {
  const now = new Date();
  if (key === 'today') return { startDate: ymd(now), endDate: ymd(now) };
  if (key === 'month') return { startDate: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), endDate: ymd(now) };
  if (key === 'last')
    return { startDate: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), endDate: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
  if (key === 'year') return { startDate: ymd(new Date(now.getFullYear(), 0, 1)), endDate: ymd(now) };
  return {};
};

/** page number that falls back to 1 whenever the filters change */
const usePageFor = (filters) => {
  const key = JSON.stringify(filters);
  const [state, setState] = useState({ key, page: 1 });
  const page = state.key === key ? state.page : 1;
  const next = () => setState({ key, page: page + 1 });
  return [page, next];
};

/** waits until the user stops typing */
const useDebounced = (value, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

const STATUS = {
  Functional: { label: 'Working', fg: COLORS.primaryDeep, bg: COLORS.primarySoft, icon: 'checkmark-circle' },
  'Under Maintenance': { label: 'In repair', fg: COLORS.amber, bg: COLORS.amberSoft, icon: 'construct' },
  'Non-functional': { label: 'Not working', fg: COLORS.accent, bg: COLORS.accentSoft, icon: 'close-circle' },
};

function LoadMore({ shown, total, loading, onPress }) {
  if (total <= shown) return total > 0 ? <Text style={styles.endText}>All {total} shown</Text> : null;
  return (
    <Pressable onPress={onPress} disabled={loading} style={({ pressed }) => [styles.more, pressed && { opacity: 0.85 }]}>
      {loading ? <ActivityIndicator color={COLORS.primary} /> : <Text style={styles.moreText}>Show more ({total - shown} left)</Text>}
    </Pressable>
  );
}

/* ---------- Expenses ---------- */

function ExpensesView({ categories }) {
  const [search, setSearch] = useState('');
  const [period, setPeriod] = useState('all');
  const [category, setCategory] = useState('all');
  const q = useDebounced(search);
  const filters = useMemo(() => ({ search: q.trim(), category, ...periodRange(period) }), [q, category, period]);
  const [page, nextPage] = usePageFor(filters);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetExpensesQuery({ ...filters, page });
  const list = data?.data || [];
  const total = num(data?.pagination?.total);
  const amount = num(data?.pagination?.totalAmount);
  const periodLabel = PERIODS.find((p) => p.key === period)?.label;

  return (
    <>
      {/* summary */}
      <View style={[styles.sumCard, SHADOW.float]}>
        <View style={[styles.sumIcon, { backgroundColor: COLORS.amberSoft }]}>
          <Ionicons name="wallet" size={22} color={COLORS.amber} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sumLabel}>
            Total spent · {periodLabel}
            {category !== 'all' ? ` · ${category}` : ''}
          </Text>
          <Text style={styles.sumValue} numberOfLines={1} adjustsFontSizeToFit>
            {isLoading ? '…' : taka(amount)}
          </Text>
          <Text style={styles.sumSub}>{total} expense record{total === 1 ? '' : 's'}</Text>
        </View>
      </View>

      <View style={styles.filters}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Search title, paid to, voucher…" />
        <ChipRow options={PERIODS} value={period} onChange={setPeriod} tone={COLORS.amber} />
        <ChipRow options={[{ key: 'all', label: 'All categories' }, ...categories.map((c) => ({ key: c, label: c }))]} value={category} onChange={setCategory} />
      </View>

      <Card style={styles.block}>
        <SectionTitle icon="receipt-outline" title="Expenses" hint="Newest first" tone={COLORS.amber} />
        {isLoading ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState message={error?.message} onRetry={refetch} />
        ) : list.length === 0 ? (
          <EmptyLine text="No expenses match these filters." />
        ) : (
          list.map((e, i) => (
            <View key={e.id} style={[styles.expRow, i > 0 && styles.divider]}>
              <View style={styles.expDate}>
                <Text style={styles.expDay}>{String(e.date || '').slice(8, 10) || '—'}</Text>
                <Text style={styles.expMon}>{prettyDate(e.date).slice(3, 6)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.expTitle} numberOfLines={2}>
                  {e.title}
                </Text>
                <View style={styles.expTags}>
                  <View style={styles.catTag}>
                    <Text style={styles.catTagText}>{e.category}</Text>
                  </View>
                  {e.paymentMethod ? <Text style={styles.expMeta}>{e.paymentMethod}</Text> : null}
                </View>
                {e.paidTo || e.voucherNo ? (
                  <Text style={styles.expMeta} numberOfLines={1}>
                    {[e.paidTo && `Paid to ${e.paidTo}`, e.voucherNo && `Voucher ${e.voucherNo}`].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.expAmount}>{taka(e.amount)}</Text>
            </View>
          ))
        )}
        <LoadMore shown={list.length} total={total} loading={isFetching && page > 1} onPress={nextPage} />
      </Card>
    </>
  );
}

/* ---------- Equipment ---------- */

function EquipmentView({ overview }) {
  const eq = overview?.equipment;
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [viewer, setViewer] = useState(null);
  const q = useDebounced(search);
  const filters = useMemo(() => ({ search: q.trim(), department, status, category }), [q, department, status, category]);
  const [page, nextPage] = usePageFor(filters);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetEquipmentListQuery({ ...filters, page });
  const list = data?.data || [];
  const total = num(data?.pagination?.total);
  const deptMax = Math.max(1, ...(eq?.byDepartment || []).map((d) => d.value));
  const statusCount = (s) => (eq?.byStatus || []).find((x) => x.status === s)?.items || 0;

  return (
    <>
      <View style={[styles.sumCard, SHADOW.float]}>
        <View style={[styles.sumIcon, { backgroundColor: COLORS.secondarySoft }]}>
          <Ionicons name="hardware-chip" size={22} color={COLORS.secondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.sumLabel}>Total equipment value</Text>
          <Text style={styles.sumValue} numberOfLines={1} adjustsFontSizeToFit>
            {eq ? taka(eq.totalValue) : '…'}
          </Text>
          <Text style={styles.sumSub}>{eq ? `${eq.items} machines in ${eq.byDepartment.length} services` : ' '}</Text>
        </View>
      </View>

      {eq ? (
        <View style={styles.statusRow}>
          {Object.entries(STATUS).map(([key, s]) => (
            <Pressable
              key={key}
              onPress={() => setStatus(status === key ? 'all' : key)}
              style={[styles.statusBox, { backgroundColor: s.bg }, status === key && { borderColor: s.fg }]}
            >
              <Ionicons name={s.icon} size={16} color={s.fg} />
              <Text style={[styles.statusValue, { color: s.fg }]}>{statusCount(key)}</Text>
              <Text style={styles.statusLabel}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {eq?.byDepartment?.length ? (
        <Card style={styles.block}>
          <SectionTitle icon="git-branch-outline" title="Equipment by service" hint="Tap a service to see its machines" tone={COLORS.secondary} />
          {eq.byDepartment.map((d, i) => {
            const on = department === d.department;
            return (
              <Pressable
                key={d.department}
                onPress={() => setDepartment(on ? 'all' : d.department)}
                style={[styles.deptRow, i > 0 && { marginTop: 10 }, on && styles.deptOn]}
              >
                <View style={styles.legendRow}>
                  <Text style={styles.deptName} numberOfLines={1}>
                    {d.department}
                  </Text>
                  <Text style={styles.deptValue}>{taka(d.value)}</Text>
                </View>
                <ProgressBar value={d.value / deptMax} color={[COLORS.secondary, COLORS.primary, COLORS.amber, COLORS.accent][i % 4]} height={7} />
                <Text style={styles.deptSub}>{d.items} machine{d.items === 1 ? '' : 's'}</Text>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <View style={styles.filters}>
        <SearchBox value={search} onChangeText={setSearch} placeholder="Search name, model, serial, room…" />
        <ChipRow
          options={[{ key: 'all', label: 'All services' }, ...(eq?.byDepartment || []).map((d) => ({ key: d.department, label: d.department, count: d.items }))]}
          value={department}
          onChange={setDepartment}
          tone={COLORS.secondary}
        />
        <ChipRow
          options={[{ key: 'all', label: 'All types' }, ...(eq?.byCategory || []).map((c) => ({ key: c.category, label: c.category, count: c.items }))]}
          value={category}
          onChange={setCategory}
        />
      </View>

      <Card style={styles.block}>
        <SectionTitle
          icon="medkit-outline"
          title="Equipment list"
          hint={`${total} record${total === 1 ? '' : 's'}${status !== 'all' ? ` · ${STATUS[status]?.label}` : ''}`}
          tone={COLORS.secondary}
        />
        {isLoading ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState message={error?.message} onRetry={refetch} />
        ) : list.length === 0 ? (
          <EmptyLine text="No equipment matches these filters." />
        ) : (
          list.map((e, i) => {
            const s = STATUS[e.status] || STATUS.Functional;
            const photo = fileUrl(e.photo || e.images?.[0]);
            const qty = num(e.quantity) || 1;
            return (
              <View key={e.id} style={[styles.eqCard, i > 0 && { marginTop: 10 }]}>
                <View style={styles.eqTop}>
                  {photo ? (
                    <Pressable onPress={() => setViewer({ uri: photo, title: e.name })}>
                      <Image source={{ uri: photo }} style={styles.eqPhoto} />
                    </Pressable>
                  ) : (
                    <View style={[styles.eqPhoto, styles.eqPhotoEmpty]}>
                      <Ionicons name="hardware-chip-outline" size={22} color={COLORS.secondary} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.eqName} numberOfLines={2}>
                      {e.name}
                    </Text>
                    <Text style={styles.expMeta} numberOfLines={1}>
                      {[e.category, e.manufacturer, e.modelNo].filter(Boolean).join(' · ')}
                    </Text>
                    <View style={[styles.eqStatus, { backgroundColor: s.bg }]}>
                      <Ionicons name={s.icon} size={12} color={s.fg} />
                      <Text style={[styles.eqStatusText, { color: s.fg }]}>{s.label}</Text>
                    </View>
                  </View>
                </View>
                <View style={styles.eqGrid}>
                  {[
                    { l: 'Service', v: e.department },
                    { l: 'Room / floor', v: [e.roomNumber, e.floor].filter(Boolean).join(' · ') || '—' },
                    { l: 'Quantity', v: `${qty} × ${taka(e.price)}` },
                    { l: 'Value', v: taka(num(e.price) * qty), strong: true },
                    { l: 'Purchased', v: prettyDate(e.purchaseDate) },
                    { l: 'Next service', v: prettyDate(e.nextServiceDate) },
                  ].map((f) => (
                    <View key={f.l} style={styles.eqField}>
                      <Text style={styles.eqLabel}>{f.l}</Text>
                      <Text style={[styles.eqValue, f.strong && { color: COLORS.secondary }]} numberOfLines={2}>
                        {f.v}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            );
          })
        )}
        <LoadMore shown={list.length} total={total} loading={isFetching && page > 1} onPress={nextPage} />
      </Card>
      <ImageViewer uri={viewer?.uri} title={viewer?.title} onClose={() => setViewer(null)} />
    </>
  );
}

/* ---------- screen ---------- */

export default function DetailsScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('expenses');
  const overview = useGetHospitalOverviewQuery();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const onRefresh = async () => {
    setRefreshing(true);
    await overview.refetch();
    setRefreshKey((k) => k + 1); // remounts the lists so they load fresh
    setRefreshing(false);
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.white} colors={[COLORS.primary]} />}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <CurvedHeader height={200 + insets.top} variant="arc">
        <View style={[styles.head, { paddingTop: insets.top + 16 }]}>
          <Text style={styles.headTitle}>Hospital details</Text>
          <Text style={styles.headSub}>Where the money goes and what the hospital owns</Text>
          <View style={{ marginTop: 16 }}>
            <Segmented
              options={[
                { key: 'expenses', label: 'Expenses', icon: 'wallet-outline' },
                { key: 'equipment', label: 'Equipment', icon: 'hardware-chip-outline' },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>
        </View>
      </CurvedHeader>

      <View style={styles.body} key={refreshKey}>
        {overview.isError && tab === 'equipment' ? (
          <View style={{ marginTop: -40 }}>
            <ErrorState message={overview.error?.message} onRetry={overview.refetch} />
          </View>
        ) : tab === 'expenses' ? (
          <ExpensesView categories={overview.data?.expenseCategories || []} />
        ) : (
          <EquipmentView overview={overview.data} />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  head: { paddingHorizontal: 20 },
  headTitle: { color: COLORS.white, fontSize: 22, fontWeight: '800' },
  headSub: { color: 'rgba(255,255,255,0.78)', fontSize: 13, marginTop: 3 },
  body: { paddingHorizontal: 18 },
  block: { marginTop: 14 },
  sumCard: { marginTop: -34, backgroundColor: COLORS.white, borderRadius: 26, borderTopLeftRadius: 44, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14 },
  sumIcon: { width: 50, height: 50, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  sumLabel: { fontSize: 12.5, color: COLORS.slate500, fontWeight: '600' },
  sumValue: { fontSize: 27, fontWeight: '900', color: COLORS.dark, marginTop: 1 },
  sumSub: { fontSize: 12, color: COLORS.slate400, marginTop: 1 },
  filters: { marginTop: 14, gap: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  expRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  expDate: { width: 44, height: 48, borderRadius: 14, backgroundColor: COLORS.amberSoft, alignItems: 'center', justifyContent: 'center' },
  expDay: { fontSize: 16, fontWeight: '900', color: COLORS.amber },
  expMon: { fontSize: 10.5, fontWeight: '800', color: COLORS.amber, marginTop: -2 },
  expTitle: { fontSize: 14, fontWeight: '700', color: COLORS.dark },
  expTags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  catTag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: COLORS.slate100 },
  catTagText: { fontSize: 11, fontWeight: '700', color: COLORS.slate600 },
  expMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  expAmount: { fontSize: 14.5, fontWeight: '900', color: COLORS.dark },
  more: { marginTop: 12, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  moreText: { color: COLORS.primaryDeep, fontWeight: '800', fontSize: 13 },
  endText: { textAlign: 'center', color: COLORS.slate400, fontSize: 12, marginTop: 12 },
  statusRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  statusBox: { flex: 1, borderRadius: 18, paddingVertical: 12, alignItems: 'center', gap: 2, borderWidth: 1.5, borderColor: 'transparent' },
  statusValue: { fontSize: 20, fontWeight: '900' },
  statusLabel: { fontSize: 11, color: COLORS.slate600, fontWeight: '700' },
  deptRow: { padding: 10, borderRadius: 14, borderWidth: 1.5, borderColor: 'transparent' },
  deptOn: { borderColor: COLORS.secondary, backgroundColor: COLORS.secondarySoft },
  legendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 },
  deptName: { flex: 1, fontSize: 13.5, fontWeight: '700', color: COLORS.slate700 },
  deptValue: { fontSize: 13.5, fontWeight: '900', color: COLORS.dark },
  deptSub: { fontSize: 11, color: COLORS.slate500, marginTop: 4 },
  eqCard: { borderRadius: 18, padding: 12, backgroundColor: COLORS.slate50, gap: 10 },
  eqTop: { flexDirection: 'row', gap: 12 },
  eqPhoto: { width: 62, height: 62, borderRadius: 16, backgroundColor: COLORS.white },
  eqPhotoEmpty: { backgroundColor: COLORS.secondarySoft, alignItems: 'center', justifyContent: 'center' },
  eqName: { fontSize: 14.5, fontWeight: '800', color: COLORS.dark },
  eqStatus: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  eqStatusText: { fontSize: 11, fontWeight: '800' },
  eqGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, backgroundColor: COLORS.white, borderRadius: 14, padding: 10 },
  eqField: { width: '50%', paddingRight: 6 },
  eqLabel: { fontSize: 10, fontWeight: '800', color: COLORS.slate400, textTransform: 'uppercase', letterSpacing: 0.4 },
  eqValue: { fontSize: 12.5, fontWeight: '700', color: COLORS.dark, marginTop: 1 },
});
