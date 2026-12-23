import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ORDER_STATUS, orderSteps, orderTime, rxUnitLabel } from '../lib/pharmacy';
import { scheduleText } from './schedule-editor';
import { taka } from '../lib/format';
import { fileUrl } from '../lib/config';
import { COLORS, RADIUS } from '../constants/theme';

/** Small coloured status label */
export function OrderStatusChip({ status, bangla }) {
  const s = ORDER_STATUS[status] || ORDER_STATUS.pending;
  return (
    <View style={[styles.chip, { backgroundColor: s.soft }]}>
      <Ionicons name={s.icon} size={12} color={s.tone} />
      <Text style={[styles.chipText, { color: s.tone }]}>{bangla ? s.bn : s.label}</Text>
    </View>
  );
}

/** Step tracker: placed → confirmed → packed → on the way / ready → delivered */
export function OrderTracker({ order }) {
  if (order.status === 'cancelled') {
    return (
      <View style={styles.cancelBox}>
        <Ionicons name="close-circle" size={22} color={COLORS.accent} />
        <View style={{ flex: 1 }}>
          <Text style={styles.cancelTitle}>Order cancelled · বাতিল</Text>
          {order.cancelReason ? <Text style={styles.cancelText}>{order.cancelReason}</Text> : null}
        </View>
      </View>
    );
  }
  const steps = orderSteps(order.fulfillment, order.orderType);
  const when = Object.fromEntries((order.timeline || []).map((t) => [t.status, t.at]));
  const current = steps.indexOf(order.status);
  return (
    <View>
      {steps.map((st, i) => {
        const s = ORDER_STATUS[st];
        const done = i <= current;
        const now = i === current;
        return (
          <View key={st} style={styles.stepRow}>
            <View style={styles.stepRail}>
              <View style={[styles.stepDot, done && { backgroundColor: COLORS.primary, borderColor: COLORS.primary }, now && styles.stepNow]}>
                <Ionicons name={done ? (now ? s.icon : 'checkmark') : s.icon} size={now ? 16 : 13} color={done ? COLORS.white : COLORS.slate300} />
              </View>
              {i < steps.length - 1 ? <View style={[styles.stepLine, i < current && { backgroundColor: COLORS.primary }]} /> : null}
            </View>
            <View style={styles.stepBody}>
              <Text style={[styles.stepLabel, !done && { color: COLORS.slate400 }, now && { color: COLORS.primaryDeep }]}>{s.label}</Text>
              <Text style={styles.stepSub}>{when[st] ? orderTime(when[st]) : s.bn}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Lines of the order + totals */
export function OrderItems({ order }) {
  const items = Array.isArray(order.items) ? order.items : [];
  // billed lines first, then the ones the pharmacy does not have
  const sorted = [...items.filter((i) => i.lineType !== 'unavailable'), ...items.filter((i) => i.lineType === 'unavailable')];
  return (
    <View>
      {sorted.map((it, i) =>
        it.lineType === 'unavailable' ? (
          <View key={`u-${i}`} style={[styles.item, i > 0 && styles.itemBorder]}>
            <Ionicons name="close-circle" size={18} color={COLORS.slate400} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, styles.struck]} numberOfLines={1}>{it.name}</Text>
              <Text style={styles.itemSub} numberOfLines={2}>
                পাওয়া যায়নি{it.note ? ` · ${it.note}` : ''}
              </Text>
            </View>
          </View>
        ) : (
          <View key={`${it.medicineId || 'c'}-${i}`} style={[styles.item, i > 0 && styles.itemBorder]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemName} numberOfLines={1}>{it.name}</Text>
              <Text style={styles.itemSub} numberOfLines={1}>
                {it.quantity} {it.lineType === 'custom' ? it.unitLabel || 'pc' : it.unitType === 'strip' ? 'strip' : 'pc'} × {taka(it.unitPrice, 2)}
                {it.generic ? ` · ${it.generic}` : ''}
              </Text>
              {it.schedule?.times?.length ? <Text style={styles.itemSub}>⏰ {scheduleText(it.schedule)}</Text> : null}
            </View>
            <Text style={styles.itemTotal}>{taka(it.totalPrice, 2)}</Text>
          </View>
        )
      )}
      <View style={styles.sumBox}>
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>Medicines</Text>
          <Text style={styles.sumValue}>{taka(order.subtotal, 2)}</Text>
        </View>
        {Number(order.memberDiscount) > 0 ? (
          <View style={styles.sumRow}>
            <Text style={styles.sumOff}>মেম্বার ছাড়</Text>
            <Text style={styles.sumOff}>−{taka(order.memberDiscount, 2)}</Text>
          </View>
        ) : null}
        {Number(order.pointsDiscount) > 0 ? (
          <View style={styles.sumRow}>
            <Text style={styles.sumOff}>পয়েন্ট ব্যবহার ({order.pointsUsed})</Text>
            <Text style={styles.sumOff}>−{taka(order.pointsDiscount, 2)}</Text>
          </View>
        ) : null}
        {Number(order.deliveryCharge) > 0 ? (
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Delivery charge</Text>
            <Text style={styles.sumValue}>{taka(order.deliveryCharge, 2)}</Text>
          </View>
        ) : null}
        <View style={[styles.sumRow, { marginTop: 4 }]}>
          <Text style={styles.totalLabel}>Total · {order.paymentMethod || 'Cash on delivery'}</Text>
          <Text style={styles.totalValue}>{taka(order.total, 2)}</Text>
        </View>
        {Number(order.pointsEarned) > 0 ? <Text style={styles.earned}>এই অর্ডারে {order.pointsEarned} পয়েন্ট পাওয়া গেছে</Text> : null}
      </View>
    </View>
  );
}

/** What the customer wrote: medicine names with quantity and unit */
export function RequestedList({ rows }) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {list.map((r, i) => (
        <View key={i} style={styles.asked}>
          <Text style={styles.askedNo}>{i + 1}</Text>
          <Text style={styles.askedName} numberOfLines={2}>{r.name}</Text>
          {r.quantity ? (
            <Text style={styles.askedQty}>
              {r.quantity} {rxUnitLabel(r.unit)}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** Square medicine picture or a pill icon */
export function MedThumb({ uri, size = 48 }) {
  const src = fileUrl(uri);
  return src ? (
    <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: 14, backgroundColor: COLORS.slate100 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: 14, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="medkit" size={size * 0.42} color={COLORS.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  chipText: { fontSize: 11, fontWeight: '800' },
  cancelBox: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: RADIUS.md, backgroundColor: COLORS.accentSoft },
  cancelTitle: { fontSize: 14, fontWeight: '800', color: '#9f1239' },
  cancelText: { fontSize: 12.5, color: '#9f1239', marginTop: 2 },
  stepRow: { flexDirection: 'row', gap: 12 },
  stepRail: { alignItems: 'center', width: 32 },
  stepDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: COLORS.slate200, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  stepNow: { width: 32, height: 32, borderRadius: 16, borderWidth: 4, borderColor: COLORS.primarySoft },
  stepLine: { width: 2.5, flex: 1, minHeight: 18, backgroundColor: COLORS.slate200, marginVertical: 2, borderRadius: 2 },
  stepBody: { flex: 1, paddingBottom: 16, paddingTop: 4 },
  stepLabel: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  stepSub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.dark },
  itemSub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  struck: { textDecorationLine: 'line-through', color: COLORS.slate400 },
  asked: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 12, backgroundColor: COLORS.slate50 },
  askedNo: { width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, fontSize: 11, fontWeight: '900', color: COLORS.primaryDeep, backgroundColor: COLORS.primarySoft, overflow: 'hidden' },
  askedName: { flex: 1, fontSize: 13.5, fontWeight: '700', color: COLORS.dark },
  askedQty: { fontSize: 12.5, fontWeight: '800', color: COLORS.slate600 },
  itemTotal: { fontSize: 14, fontWeight: '800', color: COLORS.dark, fontVariant: ['tabular-nums'] },
  sumBox: { marginTop: 8, padding: 12, borderRadius: 14, backgroundColor: COLORS.slate50, gap: 4 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLabel: { fontSize: 12.5, color: COLORS.slate500 },
  sumValue: { fontSize: 13, fontWeight: '700', color: COLORS.dark, fontVariant: ['tabular-nums'] },
  sumOff: { fontSize: 12.5, fontWeight: '800', color: COLORS.primary, fontVariant: ['tabular-nums'] },
  earned: { fontSize: 12, fontWeight: '700', color: '#92400e', marginTop: 4 },
  totalLabel: { fontSize: 13, fontWeight: '800', color: COLORS.dark, flex: 1 },
  totalValue: { fontSize: 18, fontWeight: '900', color: COLORS.primaryDeep, fontVariant: ['tabular-nums'] },
});
