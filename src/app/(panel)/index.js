import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useSelector } from 'react-redux';
import { CurvedHeader } from '../../components/curves';
import { Card, EmptyLine, ErrorState, LoadingState, ProgressBar, SectionTitle, StatusChip } from '../../components/ui';
import { router } from 'expo-router';
import { useGetExpenseStatsQuery, useGetHospitalOverviewQuery, useGetMyShareholderQuery } from '../../store/api/shareholderApi';
import { initials, num, percent, prettyDate, shortTaka, taka, titleCase } from '../../lib/format';
import { COLORS, SHADOW } from '../../constants/theme';

// expense types that are not shown on the shareholder dashboard
const HIDDEN_CATEGORIES = /pharmacy\s*inventory|office\s*supplies|stationer|medical\s*supplies|fuel/i;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

/** Ring that fills to the ownership percentage */
function OwnershipRing({ value, size = 104 }) {
  const stroke = 11;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, num(value)));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={COLORS.primarySoft} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={COLORS.primary}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
        />
      </Svg>
      <Text style={styles.ringValue}>{percent(pct)}</Text>
      <Text style={styles.ringLabel}>ownership</Text>
    </View>
  );
}

function StatTile({ icon, label, value, sub, tone = COLORS.primary, soft = COLORS.primarySoft }) {
  return (
    <View style={[styles.tile, SHADOW.card]}>
      <View style={[styles.tileIcon, { backgroundColor: soft }]}>
        <Ionicons name={icon} size={18} color={tone} />
      </View>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, { color: tone === COLORS.accent ? COLORS.accent : COLORS.dark }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? <Text style={styles.tileSub} numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user);
  const me = useGetMyShareholderQuery();
  const expense = useGetExpenseStatsQuery();
  const hospital = useGetHospitalOverviewQuery();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([me.refetch(), expense.refetch(), hospital.refetch()]);
    setRefreshing(false);
  }, [me, expense, hospital]);

  const sh = me.data;
  const summary = sh?.purchaseSummary || { purchaseCount: 0, totalAmount: 0, paidAmount: 0, dueAmount: 0 };
  const payouts = useMemo(() => sh?.payouts || [], [sh]);
  const paidPayouts = useMemo(() => payouts.filter((p) => String(p.status || 'Paid').toLowerCase() === 'paid'), [payouts]);
  const received = paidPayouts.reduce((s, p) => s + num(p.amount), 0);
  const paidRatio = num(summary.totalAmount) > 0 ? num(summary.paidAmount) / num(summary.totalAmount) : 0;
  const topCategories = (expense.data?.categoryBreakdown || []).filter((c) => !HIDDEN_CATEGORIES.test(c.category || '')).slice(0, 5);
  const h = hospital.data;
  const eqStatus = (st) => (h?.equipment?.byStatus || []).find((x) => x.status === st)?.items || 0;
  const topMax = Math.max(1, ...topCategories.map((c) => num(c.totalAmount)));
  const name = sh?.name || user?.name || 'Shareholder';

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.white} colors={[COLORS.primary]} />}
      showsVerticalScrollIndicator={false}
    >
      <CurvedHeader height={250 + insets.top}>
        <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.hello}>{greeting()} 👋</Text>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            <View style={styles.codeRow}>
              {sh?.shareholderCode ? (
                <View style={styles.codePill}>
                  <Text style={styles.codeText}>{sh.shareholderCode}</Text>
                </View>
              ) : null}
              {sh?.joinedDate ? <Text style={styles.joined}>Member since {prettyDate(sh.joinedDate)}</Text> : null}
            </View>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(name)}</Text>
          </View>
        </View>
      </CurvedHeader>

      <View style={styles.body}>
        {me.isLoading ? (
          <Card style={{ marginTop: -70 }}>
            <LoadingState label="Loading your shares…" />
          </Card>
        ) : me.isError ? (
          <View style={{ marginTop: -70 }}>
            <ErrorState message={me.error?.message} onRetry={me.refetch} />
          </View>
        ) : (
          <>
            {/* Stake card */}
            <View style={[styles.stake, SHADOW.float]}>
              <OwnershipRing value={sh?.ownershipPercentage} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.stakeLabel}>Total investment</Text>
                <Text style={styles.stakeValue} numberOfLines={1} adjustsFontSizeToFit>
                  {taka(sh?.investmentAmount)}
                </Text>
                <View style={styles.stakeMeta}>
                  <StatusChip status={sh?.status} />
                  {summary.planNames?.length ? <Text style={styles.plan} numberOfLines={1}>{summary.planNames.join(', ')}</Text> : null}
                </View>
              </View>
            </View>

            {/* Quick numbers */}
            <View style={styles.grid}>
              <StatTile icon="ribbon-outline" label="Shares owned" value={String(summary.purchaseCount || 0)} sub={summary.shareNumbers?.slice(0, 2).join(', ') || 'No shares yet'} />
              <StatTile icon="wallet-outline" label="Share value" value={shortTaka(summary.totalAmount)} sub={taka(summary.totalAmount)} tone={COLORS.secondary} soft={COLORS.secondarySoft} />
              <StatTile icon="checkmark-done-outline" label="You have paid" value={shortTaka(summary.paidAmount)} sub={taka(summary.paidAmount)} />
              <StatTile
                icon={num(summary.dueAmount) > 0 ? 'alert-circle-outline' : 'happy-outline'}
                label="Still due"
                value={shortTaka(summary.dueAmount)}
                sub={num(summary.dueAmount) > 0 ? 'Please clear with the office' : 'All clear'}
                tone={num(summary.dueAmount) > 0 ? COLORS.accent : COLORS.primary}
                soft={num(summary.dueAmount) > 0 ? COLORS.accentSoft : COLORS.primarySoft}
              />
            </View>

            {/* Payment progress */}
            <Card style={styles.block}>
              <SectionTitle icon="trending-up-outline" title="Share payment" hint="How much of your share price is paid" />
              <ProgressBar value={paidRatio} height={12} />
              <View style={styles.progressLegend}>
                <Text style={styles.legendStrong}>{Math.round(paidRatio * 100)}% paid</Text>
                <Text style={styles.legendSoft}>
                  {taka(summary.paidAmount)} of {taka(summary.totalAmount)}
                </Text>
              </View>
            </Card>

            {/* Profit received */}
            <Card style={styles.block}>
              <SectionTitle icon="cash-outline" title="Profit received" hint="Payouts from Netro Hospital" tone={COLORS.secondary} />
              <View style={styles.receivedRow}>
                <View>
                  <Text style={styles.receivedValue}>{taka(received)}</Text>
                  <Text style={styles.legendSoft}>
                    {paidPayouts.length} payout{paidPayouts.length === 1 ? '' : 's'}
                    {paidPayouts[0] ? ` · last on ${prettyDate(paidPayouts[0].paymentDate)}` : ''}
                  </Text>
                </View>
                <View style={styles.receivedBadge}>
                  <Ionicons name="sparkles" size={18} color={COLORS.secondary} />
                </View>
              </View>
              {payouts.length === 0 ? (
                <EmptyLine text="No payouts yet." />
              ) : (
                payouts.slice(0, 4).map((p, i) => (
                  <View key={p.id || i} style={[styles.listRow, i > 0 && styles.listDivider]}>
                    <View style={[styles.listIcon, { backgroundColor: COLORS.secondarySoft }]}>
                      <Ionicons name="arrow-down" size={15} color={COLORS.secondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listTitle}>{p.period}</Text>
                      <Text style={styles.listSub}>
                        {prettyDate(p.paymentDate)} · {p.paymentMethod || 'Payment'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={styles.listAmount}>{taka(p.amount)}</Text>
                      <StatusChip status={p.status || 'Paid'} />
                    </View>
                  </View>
                ))
              )}
            </Card>

            {/* My shares */}
            <Card style={styles.block}>
              <SectionTitle icon="documents-outline" title="My share certificates" hint={`${summary.purchaseCount || 0} active`} />
              {(sh?.purchases || []).length === 0 ? (
                <EmptyLine text="No shares are recorded yet." />
              ) : (
                sh.purchases.map((p, i) => {
                  const ratio = num(p.totalAmount) > 0 ? num(p.paidAmount) / num(p.totalAmount) : 0;
                  return (
                    <View key={p.id || p.shareNumber} style={[styles.share, i > 0 && { marginTop: 10 }]}>
                      <View style={styles.shareTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.shareNo}>#{p.shareNumber}</Text>
                          <Text style={styles.listSub}>
                            {p.planNameSnapshot || 'Share'} · {prettyDate(p.purchaseDate)}
                            {p.quantity > 1 ? ` · ${p.quantity} units` : ''}
                          </Text>
                        </View>
                        <StatusChip status={p.paymentStatus} />
                      </View>
                      <ProgressBar value={ratio} color={num(p.dueAmount) > 0 ? COLORS.amber : COLORS.primary} />
                      <View style={styles.progressLegend}>
                        <Text style={styles.listSub}>
                          Paid {taka(p.paidAmount)} / {taka(p.totalAmount)}
                        </Text>
                        {num(p.dueAmount) > 0 ? <Text style={styles.dueText}>Due {taka(p.dueAmount)}</Text> : null}
                      </View>
                      <Text style={styles.payType}>{titleCase(p.paymentType)}</Text>
                    </View>
                  );
                })
              )}
            </Card>
          </>
        )}

        {/* Hospital team & facilities */}
        <Card style={styles.block}>
          <SectionTitle icon="medical-outline" title="Netro Hospital today" hint="Doctors, departments and beds" />
          {hospital.isLoading ? (
            <LoadingState label="Loading…" />
          ) : hospital.isError ? (
            <EmptyLine text="Hospital figures are not available right now." />
          ) : (
            <>
              <View style={styles.teamGrid}>
                {[
                  { k: 'Doctors', v: h.doctors.total, sub: `${h.doctors.active} active`, icon: 'medkit', c: COLORS.primary, s: COLORS.primarySoft },
                  { k: 'Departments', v: h.departments.total, sub: `${h.departments.active} active`, icon: 'grid', c: COLORS.secondary, s: COLORS.secondarySoft },
                  { k: 'Staff', v: h.staff.total, sub: `${h.staff.active} working`, icon: 'people', c: COLORS.amber, s: COLORS.amberSoft },
                  { k: 'Beds', v: h.beds.total, sub: `${h.beds.occupied} in use · ${h.beds.rooms} rooms`, icon: 'bed', c: COLORS.accent, s: COLORS.accentSoft },
                ].map((x) => (
                  <View key={x.k} style={[styles.team, { backgroundColor: x.s }]}>
                    <View style={styles.teamTop}>
                      <Ionicons name={x.icon} size={17} color={x.c} />
                      <Text style={[styles.teamValue, { color: x.c }]}>{x.v}</Text>
                    </View>
                    <Text style={styles.teamLabel}>{x.k}</Text>
                    <Text style={styles.teamSub} numberOfLines={1}>
                      {x.sub}
                    </Text>
                  </View>
                ))}
              </View>
              {h.departments.list.length ? (
                <>
                  <Text style={styles.subHead}>Departments</Text>
                  <View style={styles.deptWrap}>
                    {h.departments.list.map((d) => (
                      <View key={d.name} style={styles.deptChip}>
                        <Text style={styles.deptChipText}>{d.name}</Text>
                        <View style={styles.deptBadge}>
                          <Ionicons name="person" size={10} color={COLORS.primaryDeep} />
                          <Text style={styles.deptBadgeText}>{d.doctors}</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}
            </>
          )}
        </Card>

        {/* Hospital at a glance (transparency) */}
        <Card style={styles.block}>
          <SectionTitle icon="business-outline" title="Hospital at a glance" hint="Spending and equipment" tone={COLORS.amber} />
          {expense.isLoading ? (
            <LoadingState label="Loading…" />
          ) : expense.isError ? (
            <EmptyLine text="Hospital figures are not available right now." />
          ) : (
            <>
              <View style={styles.triple}>
                {[
                  { k: 'Today', v: expense.data?.totalToday },
                  { k: 'This month', v: expense.data?.totalThisMonth },
                  { k: 'All time', v: expense.data?.totalOverall },
                ].map((x) => (
                  <View key={x.k} style={styles.tripleItem}>
                    <Text style={styles.tripleValue} numberOfLines={1} adjustsFontSizeToFit>
                      {shortTaka(x.v)}
                    </Text>
                    <Text style={styles.tripleLabel}>{x.k}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.subHead}>Where the money is spent</Text>
              {topCategories.length === 0 ? (
                <EmptyLine text="No expenses recorded." />
              ) : (
                topCategories.map((c, i) => (
                  <View key={c.category} style={{ marginTop: i ? 10 : 4 }}>
                    <View style={styles.progressLegend}>
                      <Text style={styles.catName}>{c.category}</Text>
                      <Text style={styles.catValue}>{taka(c.totalAmount)}</Text>
                    </View>
                    <ProgressBar value={num(c.totalAmount) / topMax} color={[COLORS.amber, COLORS.secondary, COLORS.primary, COLORS.accent][i % 4]} height={7} />
                  </View>
                ))
              )}
            </>
          )}
          {h?.equipment ? (
            <>
              <Text style={[styles.subHead, { marginTop: 18 }]}>
                Medical equipment · {h.equipment.items} machines · {shortTaka(h.equipment.totalValue)}
              </Text>
              <View style={styles.equipRow}>
                {[
                  { k: 'Working', v: eqStatus('Functional'), c: COLORS.primary, s: COLORS.primarySoft },
                  { k: 'In repair', v: eqStatus('Under Maintenance'), c: COLORS.amber, s: COLORS.amberSoft },
                  { k: 'Not working', v: eqStatus('Non-functional'), c: COLORS.accent, s: COLORS.accentSoft },
                ].map((x) => (
                  <View key={x.k} style={[styles.equip, { backgroundColor: x.s }]}>
                    <Text style={[styles.equipValue, { color: x.c }]}>{x.v}</Text>
                    <Text style={styles.equipLabel}>{x.k}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
          <Pressable onPress={() => router.navigate('/details')} style={({ pressed }) => [styles.detailsLink, pressed && { opacity: 0.85 }]} accessibilityRole="link">
            <Text style={styles.detailsLinkText}>See all expenses & equipment</Text>
            <Ionicons name="arrow-forward" size={16} color={COLORS.primaryDeep} />
          </Pressable>
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 22, gap: 14 },
  hello: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
  name: { color: COLORS.white, fontSize: 24, fontWeight: '800', marginTop: 2 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' },
  codePill: { backgroundColor: 'rgba(255,253,208,0.18)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  codeText: { color: COLORS.cream, fontWeight: '800', fontSize: 12, letterSpacing: 0.8 },
  joined: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  avatarText: { color: COLORS.primaryDeep, fontWeight: '900', fontSize: 18 },
  body: { paddingHorizontal: 18 },
  stake: {
    marginTop: -78,
    backgroundColor: COLORS.white,
    borderRadius: 30,
    borderTopRightRadius: 52,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  ringValue: { fontSize: 20, fontWeight: '900', color: COLORS.primaryDeep },
  ringLabel: { fontSize: 10.5, color: COLORS.slate500, marginTop: -1 },
  stakeLabel: { fontSize: 12.5, color: COLORS.slate500, fontWeight: '600' },
  stakeValue: { fontSize: 26, fontWeight: '900', color: COLORS.dark },
  stakeMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  plan: { flex: 1, fontSize: 12, color: COLORS.slate500 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  tile: { width: '47.5%', flexGrow: 1, backgroundColor: COLORS.white, borderRadius: 22, padding: 14 },
  tileIcon: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  tileLabel: { fontSize: 12, color: COLORS.slate500, fontWeight: '600' },
  tileValue: { fontSize: 22, fontWeight: '900', marginTop: 2 },
  tileSub: { fontSize: 11, color: COLORS.slate400, marginTop: 2 },
  block: { marginTop: 14 },
  progressLegend: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 8 },
  legendStrong: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDeep },
  legendSoft: { fontSize: 12.5, color: COLORS.slate500 },
  receivedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  receivedValue: { fontSize: 26, fontWeight: '900', color: COLORS.secondary },
  receivedBadge: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.secondarySoft, alignItems: 'center', justifyContent: 'center' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  listDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  listIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  listTitle: { fontSize: 14, fontWeight: '700', color: COLORS.dark },
  listSub: { fontSize: 12, color: COLORS.slate500, marginTop: 1 },
  listAmount: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  share: { borderRadius: 18, padding: 14, backgroundColor: COLORS.creamSoft, borderWidth: 1, borderColor: '#F1EEC4', gap: 8 },
  shareTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  shareNo: { fontSize: 15, fontWeight: '900', color: COLORS.dark, letterSpacing: 0.4 },
  dueText: { fontSize: 12, fontWeight: '800', color: COLORS.accent },
  payType: { fontSize: 11, color: COLORS.slate400, fontWeight: '600' },
  triple: { flexDirection: 'row', gap: 8 },
  tripleItem: { flex: 1, backgroundColor: COLORS.slate50, borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  tripleValue: { fontSize: 17, fontWeight: '900', color: COLORS.dark },
  tripleLabel: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  subHead: { fontSize: 12.5, fontWeight: '800', color: COLORS.slate700, marginTop: 16, marginBottom: 4 },
  catName: { fontSize: 13, color: COLORS.slate700, fontWeight: '600', flex: 1 },
  catValue: { fontSize: 13, fontWeight: '800', color: COLORS.dark },
  equipRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  teamGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  team: { width: '47.5%', flexGrow: 1, borderRadius: 18, padding: 13 },
  teamTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  teamValue: { fontSize: 24, fontWeight: '900' },
  teamLabel: { fontSize: 13, fontWeight: '800', color: COLORS.dark, marginTop: 4 },
  teamSub: { fontSize: 11, color: COLORS.slate600, marginTop: 1 },
  deptWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  deptChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 11, paddingRight: 5, height: 32, borderRadius: 16, backgroundColor: COLORS.slate50, borderWidth: 1, borderColor: COLORS.slate200 },
  deptChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700 },
  deptBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, height: 22, borderRadius: 11, backgroundColor: COLORS.primarySoft },
  deptBadgeText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryDeep },
  detailsLink: { marginTop: 16, height: 46, borderRadius: 23, backgroundColor: COLORS.primarySoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  detailsLinkText: { color: COLORS.primaryDeep, fontWeight: '800', fontSize: 13.5 },
  equip: { flex: 1, borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  equipValue: { fontSize: 20, fontWeight: '900' },
  equipLabel: { fontSize: 11, color: COLORS.slate600, marginTop: 2, fontWeight: '600' },
});
