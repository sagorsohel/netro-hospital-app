import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { CurvedHeader } from '../../../components/curves';
import { Card, ErrorState, LoadingState, SectionTitle } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import { useGetRiderCashQuery, useRiderHandoverMutation } from '../../../store/api/riderApi';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const STATUS_STYLE = {
  pending: { label: 'Pending', bg: '#fef3c7', color: '#b45309' },
  approved: { label: 'Received', bg: '#dcfce7', color: '#15803d' },
  rejected: { label: 'Rejected', bg: '#fee2e2', color: '#b91c1c' },
};

export default function RiderCashScreen() {
  const insets = useSafeAreaInsets();
  const { data, isLoading, isFetching, error, refetch } = useGetRiderCashQuery(undefined, { refetchOnFocus: true });
  const [handover, { isLoading: submitting }] = useRiderHandoverMutation();
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState(null);

  const submitCash = async () => {
    setMsg(null);
    try {
      const r = await handover({ note: note.trim() || undefined }).unwrap();
      setNote('');
      setMsg({ ok: true, text: r?.message || 'Sent for approval.' });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'Could not submit cash.' });
    }
  };

  return (
    <View style={styles.root}>
      <CurvedHeader height={140 + insets.top} variant="wave">
        <View style={[styles.hero, { paddingTop: insets.top + 18 }]}>
          <Text style={styles.hi}>Cash Handover</Text>
          <Text style={styles.sub}>ফার্মেসিতে ক্যাশ বুঝিয়ে দিন</Text>
        </View>
      </CurvedHeader>

      {isLoading ? (
        <LoadingState label="হিসাব লোড হচ্ছে…" />
      ) : error ? (
        <View style={{ padding: 18 }}>
          <ErrorState message={error?.message || 'Could not load cash data.'} onRetry={refetch} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={COLORS.primary} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.kpiRow}>
            <View style={[styles.kpi, SHADOW.card, { borderColor: '#fde68a', borderWidth: 1 }]}>
              <Text style={styles.kpiLabel}>In my hand</Text>
              <Text style={[styles.kpiVal, { color: '#b45309' }]}>{taka(data?.inHand || 0, 0)}</Text>
              <Text style={styles.kpiSub}>{data?.inHandOrders?.length || 0} order(s)</Text>
            </View>
            <View style={[styles.kpi, SHADOW.card]}>
              <Text style={styles.kpiLabel}>Waiting approval</Text>
              <Text style={[styles.kpiVal, { color: COLORS.secondary }]}>{taka(data?.waitingApproval || 0, 0)}</Text>
              <Text style={styles.kpiSub}>Sent to pharmacy</Text>
            </View>
          </View>

          {msg ? (
            <View style={[styles.msg, { backgroundColor: msg.ok ? COLORS.primarySoft : COLORS.accentSoft }]}>
              <Text style={[styles.msgText, { color: msg.ok ? COLORS.primaryInk : '#9f1239' }]}>{msg.text}</Text>
            </View>
          ) : null}

          {Number(data?.inHand || 0) > 0 ? (
            <Card>
              <SectionTitle icon="cash" title="Hand over cash to pharmacy" />
              {(data?.inHandOrders || []).map((o) => (
                <View key={o.id} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.orderNo}>#{o.orderNo} · {o.customerName}</Text>
                  </View>
                  <Text style={styles.amt}>{taka(o.cashAmount, 0)}</Text>
                </View>
              ))}
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Note (optional, e.g. given to manager)"
                placeholderTextColor={COLORS.slate400}
                style={styles.input}
              />
              <View style={{ marginTop: 12 }}>
                <PrimaryButton
                  title={`Submit ${taka(data?.inHand || 0, 0)} for approval`}
                  icon="checkmark-circle"
                  loading={submitting}
                  onPress={submitCash}
                />
              </View>
            </Card>
          ) : (
            <Card>
              <View style={styles.allClear}>
                <Ionicons name="checkmark-circle" size={28} color={COLORS.primary} />
                <Text style={styles.allClearText}>No cash pending in hand. Great job!</Text>
              </View>
            </Card>
          )}

          <Card>
            <SectionTitle icon="time" title="Handover history" />
            {(data?.handovers || []).length === 0 ? (
              <Text style={styles.none}>No handovers yet.</Text>
            ) : (
              (data?.handovers || []).map((h) => {
                const st = STATUS_STYLE[h.status] || STATUS_STYLE.pending;
                return (
                  <View key={h.id} style={styles.hRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.hTitle}>
                        {taka(h.expectedAmount, 0)} · {h.orderCount} order(s)
                      </Text>
                      <Text style={styles.hSub}>
                        {h.approvedByName ? `${st.label} by ${h.approvedByName}` : 'Waiting for admin approval'}
                        {h.adminNote ? ` · ${h.adminNote}` : ''}
                      </Text>
                    </View>
                    <View style={[styles.chip, { backgroundColor: st.bg }]}>
                      <Text style={[styles.chipText, { color: st.color }]}>{st.label}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </Card>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  hero: { paddingHorizontal: 20 },
  hi: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  kpiRow: { flexDirection: 'row', gap: 12 },
  kpi: { flex: 1, backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 14 },
  kpiLabel: { fontSize: 11.5, fontWeight: '700', color: COLORS.slate500 },
  kpiVal: { fontSize: 20, fontWeight: '900', marginTop: 4 },
  kpiSub: { fontSize: 11, color: COLORS.slate400, marginTop: 2 },
  msg: { padding: 12, borderRadius: RADIUS.md },
  msgText: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.slate100 },
  orderNo: { fontSize: 13, fontWeight: '700', color: COLORS.dark },
  amt: { fontSize: 13.5, fontWeight: '900', color: COLORS.primaryInk },
  input: { marginTop: 12, height: 46, borderRadius: 14, borderWidth: 1, borderColor: COLORS.slate200, backgroundColor: COLORS.slate50, paddingHorizontal: 14, fontSize: 13, color: COLORS.dark },
  allClear: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  allClearText: { fontSize: 13.5, fontWeight: '700', color: COLORS.slate700 },
  none: { fontSize: 13, color: COLORS.slate400 },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.slate100 },
  hTitle: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  hSub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  chip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  chipText: { fontSize: 11, fontWeight: '800' },
});
