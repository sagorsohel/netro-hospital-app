import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { Card, ErrorState, LoadingState } from '../../../components/ui';
import { PrimaryButton } from '../../../components/pharmacy-ui';
import { useGetPharmacySaleQuery } from '../../../store/api/pharmacyApi';
import { billDiscounts } from '../../../lib/pharmacy';
import { getReceiptPaper, printReceipt, shareReceipt } from '../../../lib/receipt';
import { taka, num, prettyDate } from '../../../lib/format';
import { COLORS, SHADOW } from '../../../constants/theme';

/** One sale (cash memo): items, money, print again / share */
export default function SaleMemo() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pharmacy = useSelector((s) => s.auth.pharmacy);
  const { data: inv, isLoading, error, refetch } = useGetPharmacySaleQuery(id);
  const [paper, setPaper] = useState('80');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    getReceiptPaper().then(setPaper);
  }, []);

  const run = async (share) => {
    setBusy(true);
    setMsg('');
    try {
      if (share) await shareReceipt(inv, pharmacy, paper);
      else await printReceipt(inv, pharmacy, paper);
    } catch (e) {
      if (!/cancel/i.test(String(e?.message))) setMsg(e?.message || 'Could not open the printer.');
    } finally {
      setBusy(false);
    }
  };

  const items = Array.isArray(inv?.items) ? inv.items : [];
  const due = num(inv?.dueAmount);
  const row = (label, value, style) => (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, style]}>{label}</Text>
      <Text style={[styles.rowValue, style]}>{value}</Text>
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
      <View style={styles.top}>
        <Pressable onPress={() => router.back()} style={styles.back} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Cash memo</Text>
          <Text style={styles.sub}>{inv ? `#${inv.invoiceNo}` : ''}</Text>
        </View>
      </View>
      {isLoading ? (
        <LoadingState label="Loading memo…" />
      ) : error || !inv ? (
        <View style={{ padding: 16 }}>
          <ErrorState message={error?.message || 'Invoice not found.'} onRetry={refetch} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
          <Card>
            <View style={styles.head}>
              <View>
                <Text style={styles.patient}>{inv.customerName}</Text>
                <Text style={styles.meta}>
                  {inv.phone && inv.phone !== '01700000000' ? `${inv.phone} · ` : ''}
                  {prettyDate(inv.createdAt)}
                </Text>
                {inv.sellerName ? <Text style={styles.meta}>Served by {inv.sellerName}</Text> : null}
              </View>
              <Text style={[styles.stamp, due > 0 ? styles.stampDue : styles.stampPaid]}>{due > 0 ? 'DUE' : 'PAID'}</Text>
            </View>
          </Card>

          <Card style={{ marginTop: 12 }}>
            {items.map((it, i) => {
              const qty = num(it.quantity);
              const gross = qty * num(it.unitPrice);
              const disc = Math.max(0, gross - num(it.totalPrice ?? gross));
              return (
                <View key={`${it.medicineId}-${i}`} style={[styles.item, i > 0 && styles.divider]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>
                      {i + 1}. {it.name}
                    </Text>
                    <Text style={styles.meta}>
                      {qty} {it.unitType === 'strip' ? 'strip' : 'pc'} × {taka(it.unitPrice, 2)}
                      {disc > 0 ? ` · −${taka(disc, 2)}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.itemTotal}>{taka(it.totalPrice ?? gross, 2)}</Text>
                </View>
              );
            })}
          </Card>

          <Card style={{ marginTop: 12 }}>
            {row('Subtotal', taka(inv.subtotal, 2))}
            {billDiscounts(inv).map((d) => (
              <React.Fragment key={d.label}>{row(d.label, `− ${taka(d.amount, 2)}`, { color: COLORS.primary })}</React.Fragment>
            ))}
            {num(inv.discountAmount) > 0 && inv.discountNote ? <Text style={styles.note}>Note: {inv.discountNote}</Text> : null}
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Net total</Text>
              <Text style={styles.totalValue}>{taka(inv.grandTotal, 2)}</Text>
            </View>
            {row(`Paid (${inv.paymentMethod || 'Cash'})`, taka(inv.paidAmount ?? inv.grandTotal, 2))}
            {inv.cashReceived !== null && inv.cashReceived !== undefined && inv.cashReceived !== '' && row('Cash received', taka(inv.cashReceived, 2))}
            {num(inv.changeAmount) > 0 && row('Change returned', taka(inv.changeAmount, 2))}
            {due > 0 && row('Due (বাকি)', taka(due, 2), { color: COLORS.accent, fontWeight: '800' })}
            {num(inv.pointsEarned) > 0 && row('Points earned', `+${inv.pointsEarned}`)}
            {num(inv.pointsPending) > 0 && row('Points after the due is paid', String(inv.pointsPending))}
          </Card>

          {msg ? <Text style={styles.err}>{msg}</Text> : null}
          <PrimaryButton title={`Print receipt (${paper}mm)`} icon="print" onPress={() => run(false)} loading={busy} style={{ marginTop: 16 }} />
          <Pressable onPress={() => run(true)} disabled={busy} style={[styles.share, SHADOW.card]}>
            <Ionicons name="share-social-outline" size={18} color={COLORS.primaryDeep} />
            <Text style={styles.shareText}>Share as PDF</Text>
          </Pressable>
        </ScrollView>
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
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  patient: { fontSize: 16, fontWeight: '800', color: COLORS.dark },
  meta: { fontSize: 12, color: COLORS.slate500, marginTop: 2 },
  stamp: { fontSize: 12, fontWeight: '900', letterSpacing: 1.5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 2, overflow: 'hidden' },
  stampPaid: { color: COLORS.primary, borderColor: COLORS.primary },
  stampDue: { color: COLORS.accent, borderColor: COLORS.accent },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  itemName: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  itemTotal: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  rowLabel: { fontSize: 13.5, color: COLORS.slate600 },
  rowValue: { fontSize: 13.5, fontWeight: '700', color: COLORS.dark },
  note: { fontSize: 12, fontStyle: 'italic', color: COLORS.amber, marginBottom: 4 },
  totalBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: COLORS.primaryInk, marginVertical: 8 },
  totalLabel: { color: '#6ee7a8', fontSize: 12, fontWeight: '800', textTransform: 'uppercase' },
  totalValue: { color: COLORS.white, fontSize: 20, fontWeight: '800' },
  err: { color: COLORS.accent, fontSize: 12.5, fontWeight: '700', marginTop: 12 },
  share: { marginTop: 12, height: 50, borderRadius: 25, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shareText: { fontSize: 14.5, fontWeight: '800', color: COLORS.primaryDeep },
});
