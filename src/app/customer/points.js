import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Card, EmptyLine, ErrorState, LoadingState, SectionTitle } from '../../components/ui';
import { PointsCard, ruleLines } from '../../components/member-ui';
import { useGetMyPointsQuery } from '../../store/api/customerApi';
import { orderTime } from '../../lib/pharmacy';
import { COLORS, SHADOW } from '../../constants/theme';

const TYPE = {
  earn: { label: 'কেনাকাটায় পেয়েছেন', icon: 'add', tone: COLORS.primary, soft: COLORS.primarySoft },
  redeem: { label: 'ছাড় নিয়েছেন', icon: 'pricetag', tone: COLORS.amber, soft: COLORS.amberSoft },
  refund: { label: 'ফেরত এসেছে', icon: 'refresh', tone: COLORS.secondary, soft: COLORS.secondarySoft },
  adjust: { label: 'ফার্মেসি ঠিক করেছে', icon: 'create', tone: COLORS.slate600, soft: COLORS.slate100 },
};

/** Points: balance, the rules, and where every point came from or went */
export default function PointsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(1);
  const { data: res, isLoading, isFetching, error, refetch } = useGetMyPointsQuery({ page }, { refetchOnMountOrArgChange: true });
  const d = res?.data;
  const pages = res?.pagination?.totalPages || 1;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/customer/profile'));

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={back} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <Text style={styles.title}>পয়েন্টের হিসাব</Text>
      </View>
      {isLoading ? (
        <LoadingState label="পয়েন্ট লোড হচ্ছে…" />
      ) : error || !d ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error?.message || 'পয়েন্ট দেখা যায়নি।'} onRetry={refetch} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40, gap: 14 }}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={COLORS.primary} />}
          showsVerticalScrollIndicator={false}
        >
          <PointsCard points={d.points} rule={d.rule} />
          {!d.isMember ? <Text style={styles.note}>আপনি এখন মেম্বার নন, তাই পয়েন্ট জমবে না বা ব্যবহার করা যাবে না। মেম্বার হতে ফার্মেসিতে বলুন।</Text> : null}

          <Card>
            <SectionTitle icon="information-circle" title="নিয়ম" tone={COLORS.secondary} />
            {ruleLines(d.rule).map((t) => (
              <View key={t} style={styles.rule}>
                <Ionicons name="checkmark-circle" size={16} color={COLORS.primary} />
                <Text style={styles.ruleText}>{t}</Text>
              </View>
            ))}
          </Card>

          <Card>
            <SectionTitle icon="time" title="কবে কত পয়েন্ট" />
            {d.history.length ? (
              d.history.map((t, i) => {
                const s = TYPE[t.type] || TYPE.adjust;
                return (
                  <View key={t.id} style={[styles.row, i > 0 && styles.border]}>
                    <View style={[styles.icon, { backgroundColor: s.soft }]}>
                      <Ionicons name={s.icon} size={16} color={s.tone} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{s.label}</Text>
                      <Text style={styles.rowSub}>{[orderTime(t.createdAt), t.refNo ? `#${t.refNo}` : null].filter(Boolean).join(' · ')}</Text>
                      {t.note && t.type === 'adjust' ? <Text style={styles.rowSub}>{t.note}</Text> : null}
                    </View>
                    <Text style={[styles.points, { color: t.points > 0 ? COLORS.primary : COLORS.accent }]}>
                      {t.points > 0 ? '+' : '−'}
                      {Math.abs(t.points)}
                    </Text>
                  </View>
                );
              })
            ) : (
              <EmptyLine text="এখনও কোনো পয়েন্ট নেই। ওষুধ কিনলে এখানে জমবে।" />
            )}
            {pages > 1 ? (
              <View style={styles.pager}>
                <Pressable onPress={() => setPage(page - 1)} disabled={page <= 1 || isFetching} style={[styles.pageBtn, page <= 1 && { opacity: 0.35 }]} accessibilityRole="button">
                  <Text style={styles.pageText}>নতুন</Text>
                </Pressable>
                <Text style={styles.rowSub}>
                  {page} / {pages}
                </Text>
                <Pressable onPress={() => setPage(page + 1)} disabled={page >= pages || isFetching} style={[styles.pageBtn, page >= pages && { opacity: 0.35 }]} accessibilityRole="button">
                  <Text style={styles.pageText}>পুরোনো</Text>
                </Pressable>
              </View>
            ) : null}
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 6 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  title: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  note: { fontSize: 13, lineHeight: 19, color: '#92400e', fontWeight: '600' },
  rule: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  ruleText: { flex: 1, fontSize: 13.5, lineHeight: 20, color: COLORS.slate700 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  border: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: COLORS.dark },
  rowSub: { fontSize: 12, color: COLORS.slate500, marginTop: 1 },
  points: { fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  pageBtn: { paddingHorizontal: 16, height: 40, borderRadius: 20, backgroundColor: COLORS.slate100, justifyContent: 'center' },
  pageText: { fontSize: 13, fontWeight: '800', color: COLORS.slate700 },
});
