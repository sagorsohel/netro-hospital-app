import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PharmacyHeader, StatTile } from '../../components/pharmacy-ui';
import { Card, EmptyLine, ErrorState, LoadingState } from '../../components/ui';
import { useGetMyAttendanceHistoryQuery } from '../../store/api/attendanceApi';
import { DAY_STATUS, FLAG_LABELS, dhakaTime, minutesText } from '../../lib/attendance';
import { COLORS, RADIUS } from '../../constants/theme';

const MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];

const thisMonth = () => {
  const d = new Date(Date.now() + 6 * 3600000); // Dhaka
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const monthLabel = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return `${MONTHS[mo - 1]} ${y}`;
};
const dayLabel = (ymd) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};

/** Staff: my attendance month by month */
export default function MyAttendance() {
  const router = useRouter();
  const [month, setMonth] = useState(thisMonth);
  const { data, isLoading, isFetching, error, refetch } = useGetMyAttendanceHistoryQuery(month);
  const s = data?.summary;
  const isCurrent = month === thisMonth();
  const records = useMemo(() => data?.records || [], [data]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: 60 }}
      refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
    >
      <PharmacyHeader
        height={150}
        subtitle="স্টাফ হাজিরা"
        title="আমার হাজিরার হিসাব"
        right={
          <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
            <Ionicons name="close" size={20} color={COLORS.cream} />
          </Pressable>
        }
      />
      <View style={styles.body}>
        <View style={styles.monthRow}>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} style={styles.monthBtn} accessibilityLabel="Previous month">
            <Ionicons name="chevron-back" size={18} color={COLORS.primaryDeep} />
          </Pressable>
          <Text style={styles.monthText}>{monthLabel(month)}</Text>
          <Pressable onPress={() => !isCurrent && setMonth((m) => shiftMonth(m, 1))} style={[styles.monthBtn, isCurrent && { opacity: 0.3 }]} accessibilityLabel="Next month">
            <Ionicons name="chevron-forward" size={18} color={COLORS.primaryDeep} />
          </Pressable>
        </View>

        {isLoading ? (
          <LoadingState label="লোড হচ্ছে…" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={refetch} />
        ) : (
          <>
            <View style={styles.grid}>
              <StatTile icon="checkmark-circle" label="উপস্থিত" value={String(s?.present ?? 0)} />
              <StatTile icon="time" label={`দেরি (${minutesText(s?.lateMinutes)})`} value={String(s?.late ?? 0)} tone={COLORS.amber} />
            </View>
            <View style={[styles.grid, { marginTop: 10 }]}>
              <StatTile icon="close-circle" label="অনুপস্থিত" value={String(s?.absent ?? 0)} tone={COLORS.accent} />
              <StatTile icon="exit" label="আগে বের" value={String(s?.earlyLeave ?? 0)} tone={COLORS.secondary} />
            </View>

            <Card style={{ marginTop: 14 }}>
              {records.length === 0 ? (
                <EmptyLine text="এই মাসে কোনো হাজিরা নেই।" />
              ) : (
                records.map((r, i) => {
                  const st = DAY_STATUS[r.dayStatus] || DAY_STATUS.present;
                  return (
                    <View key={r.id} style={[styles.row, i < records.length - 1 && styles.divider]}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.day}>{dayLabel(r.workDate)}</Text>
                        <Text style={styles.meta}>
                          {r.checkInAt ? `In ${dhakaTime(r.checkInAt)}` : 'In —'}
                          {r.lateMinutes ? ` (${minutesText(r.lateMinutes)} দেরি)` : ''}
                          {' · '}
                          {r.checkOutAt ? `Out ${dhakaTime(r.checkOutAt)}` : r.checkOutStatus === 'missing' ? 'চেক-আউট করা হয়নি' : 'Out —'}
                          {r.earlyMinutes ? ` (${minutesText(r.earlyMinutes)} আগে)` : ''}
                        </Text>
                        {(r.flags || []).length ? <Text style={styles.flags}>{r.flags.map((f) => FLAG_LABELS[f] || f).join(' · ')}</Text> : null}
                        {r.editedReason ? <Text style={styles.flags}>ম্যানেজার: {r.editedReason}</Text> : null}
                      </View>
                      <View style={[styles.pill, { backgroundColor: st.bg }]}>
                        <Text style={[styles.pillText, { color: st.fg }]}>{st.label}</Text>
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  back: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  body: { paddingHorizontal: 18, marginTop: -6 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: 6, marginBottom: 12 },
  monthBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primarySoft },
  monthText: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  grid: { flexDirection: 'row', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.slate200 },
  day: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  meta: { fontSize: 12, color: COLORS.slate600, marginTop: 2 },
  flags: { fontSize: 11, color: COLORS.amber, marginTop: 2 },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11.5, fontWeight: '800' },
});
