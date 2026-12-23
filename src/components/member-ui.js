import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProgressBar } from './ui';
import { num, taka } from '../lib/format';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

const count = (n) => num(n).toLocaleString('en-IN');

/** "প্রতি ৳100 ওষুধে 1 পয়েন্ট" and the member discount, from the rules the hospital admin set */
export const ruleLines = (rule) => {
  if (!rule) return [];
  const out = [];
  if (rule.discountPercent > 0) {
    out.push(`ওষুধে ${rule.discountPercent}% পর্যন্ত ছাড়${rule.minOrderAmount > 0 ? `, ${taka(rule.minOrderAmount)} বা বেশি কিনলে` : ''}। কিছু ওষুধে ছাড় কম বা নেই।`);
  }
  if (rule.pointsEnabled) {
    out.push(`প্রতি ${taka(rule.earnPerAmount)} ওষুধ কিনলে ${rule.earnPoints} পয়েন্ট।`);
    out.push(`${rule.redeemPoints} পয়েন্ট জমলে ${taka(rule.redeemAmount)} ছাড়।`);
  }
  return out;
};

/** The points, as big as they can be: balance, what it is worth and how far the next discount is */
export function PointsCard({ points = 0, rule, onPress }) {
  const step = num(rule?.redeemPoints);
  const ready = step > 0 ? Math.floor(points / step) : 0;
  const into = step > 0 ? points - ready * step : 0;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.card, SHADOW.float, pressed && { opacity: 0.92 }]} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`আপনার ${points} পয়েন্ট আছে`}>
      <View style={styles.glow} />
      <View style={styles.topRow}>
        <Text style={styles.label}>আমার পয়েন্ট</Text>
        {onPress ? (
          <View style={styles.link}>
            <Text style={styles.linkText}>হিসাব দেখুন</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.cream} />
          </View>
        ) : null}
      </View>
      <Text style={styles.big} numberOfLines={1} adjustsFontSizeToFit>
        {count(points)}
      </Text>
      {ready > 0 ? (
        <Text style={styles.worth}>এখনই {taka(ready * num(rule.redeemAmount))} ছাড় নিতে পারবেন</Text>
      ) : (
        <Text style={styles.worth}>ওষুধ কিনলেই পয়েন্ট জমবে</Text>
      )}
      {step > 0 && rule.pointsEnabled ? (
        <View style={{ marginTop: 14, gap: 6 }}>
          <ProgressBar value={into / step} color={COLORS.cream} track="rgba(255,255,255,0.18)" height={8} />
          <Text style={styles.next}>
            আর {count(step - into)} পয়েন্ট হলে {ready > 0 ? 'আরও ' : ''}
            {taka(rule.redeemAmount)} ছাড়
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** On a priced bill: how many points to use, in whole steps */
export function PointsUse({ offer, value, onChange }) {
  const { step, stepAmount, maxPoints, balance, willEarn } = offer;
  const off = step ? (value / step) * stepAmount : 0;
  if (!maxPoints) {
    return willEarn > 0 ? <Text style={styles.earn}>ওষুধ হাতে পেলে এই অর্ডারে {willEarn} পয়েন্ট পাবেন।</Text> : null;
  }
  return (
    <View style={styles.use}>
      <View style={{ flex: 1 }}>
        <Text style={styles.useTitle}>{value ? `${count(value)} পয়েন্টে ${taka(off)} ছাড়` : 'পয়েন্ট দিয়ে ছাড় নেবেন?'}</Text>
        <Text style={styles.useSub}>
          আছে {count(balance)} · এই বিলে সর্বোচ্চ {count(maxPoints)}
        </Text>
      </View>
      <View style={styles.useBtns}>
        <Pressable onPress={() => onChange(Math.max(0, value - step))} disabled={value <= 0} style={[styles.useBtn, value <= 0 && { opacity: 0.35 }]} hitSlop={6} accessibilityRole="button" accessibilityLabel="পয়েন্ট কমান">
          <Ionicons name="remove" size={18} color="#92400e" />
        </Pressable>
        <Pressable onPress={() => onChange(Math.min(maxPoints, value + step))} disabled={value >= maxPoints} style={[styles.useBtn, value >= maxPoints && { opacity: 0.35 }]} hitSlop={6} accessibilityRole="button" accessibilityLabel="পয়েন্ট বাড়ান">
          <Ionicons name="add" size={18} color="#92400e" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.xl, padding: 20, backgroundColor: COLORS.primaryDeep, overflow: 'hidden' },
  glow: { position: 'absolute', right: -60, top: -60, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,253,208,0.12)' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 14, fontWeight: '800', color: 'rgba(255,255,255,0.85)' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  linkText: { fontSize: 12.5, fontWeight: '800', color: COLORS.cream },
  big: { fontSize: 76, lineHeight: 88, fontWeight: '900', color: COLORS.cream, fontVariant: ['tabular-nums'] },
  worth: { fontSize: 15, fontWeight: '800', color: COLORS.white },
  next: { fontSize: 12.5, fontWeight: '600', color: 'rgba(255,255,255,0.85)' },
  earn: { fontSize: 12.5, fontWeight: '700', color: '#92400e', textAlign: 'center' },
  use: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.amberSoft },
  useTitle: { fontSize: 14, fontWeight: '900', color: '#92400e' },
  useSub: { fontSize: 12, color: '#92400e', marginTop: 2 },
  useBtns: { flexDirection: 'row', gap: 8 },
  useBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
});
