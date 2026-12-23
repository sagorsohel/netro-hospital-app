import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { num, taka } from '../lib/format';
import { COLORS, RADIUS } from '../constants/theme';

const count = (n) => num(n).toLocaleString('en-IN');

/** Member discount and points for the pharmacy staff (the customer's own side is in member-ui.js) */

/** same sum as the server (utils/membership.js memberDiscountFor), to show it while the bill is being written */
export const memberDiscountPreview = (lines, rule) => {
  if (!rule) return 0;
  const gross = lines.reduce((a, l) => a + l.gross, 0);
  if (!(rule.discountPercent > 0) || gross < rule.minOrderAmount) return 0;
  const total = lines.reduce((a, l) => {
    let amount = (l.gross * Math.min(rule.discountPercent, l.maxPercent ?? 100)) / 100;
    if (rule.protectCost && l.cost > 0) amount = Math.min(amount, Math.max(0, l.gross - l.cost));
    return a + Math.floor(amount * 100 + 1e-6) / 100;
  }, 0);
  return Number(total.toFixed(2));
};

/** How many points to use, in whole steps */
export function PointsStepper({ value, max, step, onChange, text }) {
  return (
    <View style={styles.stepRow}>
      <Text style={styles.stepText}>{text}</Text>
      <Pressable onPress={() => onChange(Math.max(0, value - step))} disabled={value <= 0} style={[styles.stepBtn, value <= 0 && { opacity: 0.35 }]} hitSlop={4} accessibilityRole="button" accessibilityLabel="Use fewer points">
        <Ionicons name="remove" size={18} color="#92400e" />
      </Pressable>
      <Text style={styles.stepValue}>{count(value)}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + step))} disabled={value >= max} style={[styles.stepBtn, value >= max && { opacity: 0.35 }]} hitSlop={4} accessibilityRole="button" accessibilityLabel="Use more points">
        <Ionicons name="add" size={18} color="#92400e" />
      </Pressable>
      <Pressable onPress={() => onChange(value === max ? 0 : max)} style={styles.maxBtn} accessibilityRole="button">
        <Text style={styles.maxText}>{value === max ? 'None' : 'Max'}</Text>
      </Pressable>
    </View>
  );
}

/** Member box on the POS bill: which discount counts, the points and how many of them to use */
export function MemberBill({ quote: q, waiting, failed, onRetry, points, onPoints }) {
  if (failed && !waiting) {
    return (
      <View style={[styles.box, { backgroundColor: COLORS.accentSoft }]}>
        <Text style={[styles.note, { color: '#9f1239' }]}>Could not check the member discount.</Text>
        <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
          <Text style={styles.retry}>Try again</Text>
        </Pressable>
      </View>
    );
  }
  if (!q) {
    return waiting ? (
      <View style={styles.wait}>
        <ActivityIndicator size="small" color={COLORS.slate400} />
        <Text style={styles.waitText}>Checking membership…</Text>
      </View>
    ) : null;
  }
  const { rule } = q;
  const note = q.memberApplied
    ? `Member discount ${taka(q.memberDiscount, 2)} applied`
    : q.memberDiscountOffered > 0
      ? `Your discount is bigger than the member discount (${taka(q.memberDiscountOffered, 2)}), so yours counts`
      : q.memberReason === 'min_order'
        ? `Member discount starts at ${taka(rule.minOrderAmount)}`
        : q.memberReason === 'off'
          ? 'Member discount is switched off'
          : 'No member discount on these medicines';
  return (
    <View style={styles.box}>
      <MemberLine points={q.points} />
      <Text style={styles.note}>
        {note}
        {q.willEarn > 0 ? ` · earns ${q.willEarn} point${q.willEarn === 1 ? '' : 's'}` : ''}
      </Text>
      {q.maxPoints > 0 ? (
        <PointsStepper value={points} max={q.maxPoints} step={rule.redeemPoints} onChange={onPoints} text="Use points" />
      ) : rule.pointsEnabled && q.points > 0 ? (
        <Text style={styles.note}>
          Points can be used {rule.redeemPoints} at a time ({taka(rule.redeemAmount)} off).
        </Text>
      ) : null}
    </View>
  );
}

/** "Member" and the balance */
export function MemberLine({ points, percent }) {
  return (
    <View style={styles.line}>
      <Ionicons name="ribbon" size={17} color="#92400e" />
      <Text style={styles.member}>Member{percent > 0 ? ` · up to ${percent}% off` : ''}</Text>
      <Text style={styles.points}>{count(points)} points</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginTop: 14, padding: 12, gap: 6, borderRadius: RADIUS.md, backgroundColor: COLORS.amberSoft },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  member: { flex: 1, fontSize: 13.5, fontWeight: '900', color: '#92400e' },
  points: { fontSize: 15, fontWeight: '900', color: '#92400e', fontVariant: ['tabular-nums'] },
  note: { fontSize: 12.5, lineHeight: 18, color: '#92400e' },
  retry: { fontSize: 13, fontWeight: '800', color: '#9f1239', textDecorationLine: 'underline' },
  wait: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  waitText: { fontSize: 12.5, color: COLORS.slate500 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  stepText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#92400e' },
  stepBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 40, textAlign: 'center', fontSize: 15, fontWeight: '900', color: COLORS.dark, fontVariant: ['tabular-nums'] },
  maxBtn: { height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: '#92400e', justifyContent: 'center' },
  maxText: { fontSize: 13, fontWeight: '800', color: COLORS.white },
});
