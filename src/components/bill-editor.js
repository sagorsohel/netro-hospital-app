import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Stepper, PrimaryButton } from './pharmacy-ui';
import { useLazySearchOrderMedicinesQuery } from '../store/api/pharmacyApi';
import { rxUnitLabel } from '../lib/pharmacy';
import { taka } from '../lib/format';
import { memberDiscountPreview } from './member-staff';
import { ScheduleEditor } from './schedule-editor';
import { COLORS, RADIUS } from '../constants/theme';

/**
 * Bill of a prescription order, written by staff on the phone.
 * Stock medicines come from the search (price from the inventory — the server prices them again on save);
 * medicines not in stock are added with a hand-written price ("custom"); missing ones are marked unavailable.
 */

let seq = 0;
const k = () => `l${Date.now()}_${++seq}`;
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** order.items -> editor lines */
export const linesFromItems = (items = []) =>
  items.map((i) => {
    const type = i.lineType === 'custom' ? 'custom' : i.lineType === 'unavailable' ? 'unavailable' : 'stock';
    const per = Math.max(1, num(i.piecePerPacket) || 1);
    const piecePrice = i.unitType === 'strip' ? num(i.unitPrice) / per : num(i.unitPrice);
    return {
      key: k(),
      type,
      medicineId: i.medicineId || null,
      name: i.name,
      generic: i.generic || null,
      unitType: i.unitType === 'strip' ? 'strip' : 'piece',
      quantity: Math.max(1, num(i.quantity) || 1),
      perStrip: per,
      piecePrice,
      stripPrice: i.unitType === 'strip' ? num(i.unitPrice) : piecePrice * per,
      available: null,
      unitLabel: i.unitLabel || 'Piece',
      unitPrice: type === 'custom' ? String(i.unitPrice ?? '') : '',
      // buying price per unit as saved (stock lines: from the inventory unless staff typed one)
      costPrice: num(i.costPrice) > 0 ? String(i.costPrice) : '',
      pieceCost: i.unitType === 'strip' ? num(i.costPrice) / per : num(i.costPrice),
      stripCost: i.unitType === 'strip' ? num(i.costPrice) : num(i.costPrice) * per,
      note: i.note || '',
      // highest member discount % of this medicine (null = no limit)
      maxPercent: i.maxDiscountPercent ?? null,
      schedule: i.schedule || null,
    };
  });

/** buying price per unit: typed, else the inventory's for stock lines */
export const lineCost = (l) =>
  l.type === 'unavailable' ? 0 : l.costPrice !== '' && l.costPrice !== undefined ? num(l.costPrice) : l.type === 'stock' ? num(l.unitType === 'strip' ? l.stripCost : l.pieceCost) : 0;
export const lineCostTotal = (l) => (l.type === 'unavailable' ? 0 : lineCost(l) * num(l.quantity));

export const linePrice = (l) => (l.type === 'stock' ? (l.unitType === 'strip' ? l.stripPrice : l.piecePrice) : l.type === 'custom' ? num(l.unitPrice) : 0);
export const lineTotal = (l) => (l.type === 'unavailable' ? 0 : linePrice(l) * num(l.quantity));

/** member discount on the bill being written (the server works it out again on save) */
export const memberDiscountOf = (lines, rule) =>
  memberDiscountPreview(
    lines.filter((l) => lineTotal(l) > 0).map((l) => ({ gross: Number(lineTotal(l).toFixed(2)), maxPercent: l.maxPercent === null || l.maxPercent === undefined ? null : num(l.maxPercent), cost: lineCostTotal(l) })),
    rule
  );
const withSchedule = (l) => (l.schedule?.times.length ? { schedule: l.schedule } : {});

/** editor lines -> PUT /online-orders/:id/items body lines */
export const linesToPayload = (lines) =>
  lines.map((l) =>
    l.type === 'stock'
      ? { medicineId: l.medicineId, unitType: l.unitType, quantity: num(l.quantity), ...(l.costPrice === '' || l.costPrice === undefined ? {} : { costPrice: num(l.costPrice) }), ...withSchedule(l) }
      : l.type === 'custom'
        ? { custom: true, name: l.name.trim(), quantity: num(l.quantity), unitLabel: l.unitLabel || 'Piece', unitPrice: num(l.unitPrice), costPrice: l.costPrice === '' ? undefined : num(l.costPrice), ...withSchedule(l) }
        : { unavailable: true, name: l.name.trim(), quantity: num(l.quantity) || undefined, note: l.note?.trim() || undefined }
  );

/** problems that stop saving (empty when fine) */
export const lineProblems = (lines) => {
  const out = [];
  lines.forEach((l, i) => {
    if (l.name.trim().length < 2) out.push(`লাইন ${i + 1}: ওষুধের নাম লিখুন`);
    if (l.type !== 'unavailable' && l.schedule && !l.schedule.times.length) out.push(`${l.name || `লাইন ${i + 1}`}: কখন খাবেন বাছুন, না হলে খাওয়ার সময় সরান`);
    if (l.type === 'custom' && !(num(l.unitPrice) > 0)) out.push(`${l.name || `লাইন ${i + 1}`}: দাম লিখুন`);
    if (l.type === 'stock' && l.available !== null && l.available !== undefined && num(l.quantity) * (l.unitType === 'strip' ? l.perStrip : 1) > l.available) {
      out.push(`${l.name}: স্টকে আছে ${l.available} পিস`);
    }
  });
  return out;
};

export function BillEditor({ lines, onChange, requested = [], deliveryCharge = 0, memberRule, disabled }) {
  const [searchFor, setSearchFor] = useState(null); // query text or ''
  const set = (key, patch) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const remove = (key) => onChange(lines.filter((l) => l.key !== key));
  const add = (line) => onChange([...lines, { key: k(), quantity: 1, unitType: 'piece', perStrip: 1, unitLabel: 'Piece', unitPrice: '', costPrice: '', note: '', ...line }]);
  const subtotal = lines.reduce((a, l) => a + lineTotal(l), 0);
  const cost = lines.reduce((a, l) => a + lineCostTotal(l), 0);
  const memberDiscount = memberDiscountOf(lines, memberRule);
  const profit = subtotal - memberDiscount - cost;
  const billedNames = new Set(lines.map((l) => l.name.trim().toLowerCase()));

  return (
    <View>
      {requested.length ? (
        <View style={styles.asked}>
          <Text style={styles.askedTitle}>কাস্টমার লিখেছেন — চাপ দিয়ে খুঁজুন</Text>
          <View style={styles.askedRow}>
            {requested.map((r, i) => {
              const done = billedNames.has(String(r.name).trim().toLowerCase());
              return (
                <Pressable key={i} disabled={disabled} onPress={() => setSearchFor(r.name)} style={[styles.askedChip, done && styles.askedChipDone]} accessibilityRole="button">
                  <Ionicons name={done ? 'checkmark-circle' : 'search'} size={13} color={done ? COLORS.primary : COLORS.secondary} />
                  <Text style={[styles.askedChipText, done && { color: COLORS.primaryDeep }]} numberOfLines={1}>
                    {r.name}
                    {r.quantity ? ` · ${r.quantity} ${rxUnitLabel(r.unit)}` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {lines.map((l, i) => (
        <View key={l.key} style={[styles.line, i > 0 && styles.lineBorder, l.type === 'unavailable' && { opacity: 0.75 }]}>
          <View style={styles.lineTop}>
            <View style={[styles.tag, l.type === 'custom' ? styles.tagCustom : l.type === 'unavailable' ? styles.tagNa : styles.tagStock]}>
              <Text style={styles.tagText}>{l.type === 'custom' ? 'হাতে দাম' : l.type === 'unavailable' ? 'নেই' : 'স্টক'}</Text>
            </View>
            {l.type === 'stock' ? (
              <Text style={styles.lineName} numberOfLines={1}>{l.name}</Text>
            ) : (
              <TextInput value={l.name} editable={!disabled} onChangeText={(t) => set(l.key, { name: t.slice(0, 200) })} placeholder="ওষুধের নাম" placeholderTextColor={COLORS.slate400} style={[styles.input, { flex: 1 }]} />
            )}
            <Pressable disabled={disabled} onPress={() => remove(l.key)} hitSlop={10} accessibilityLabel={`${l.name} সরান`}>
              <Ionicons name="trash-outline" size={18} color={COLORS.accent} />
            </Pressable>
          </View>

          {l.type === 'unavailable' ? (
            <TextInput value={l.note} editable={!disabled} onChangeText={(t) => set(l.key, { note: t.slice(0, 200) })} placeholder="কারণ (ঐচ্ছিক) — কাস্টমার দেখবেন" placeholderTextColor={COLORS.slate400} style={[styles.input, { marginTop: 8 }]} />
          ) : (
            <View style={styles.lineMid}>
              <Stepper value={num(l.quantity) || 1} min={1} max={10000} onChange={(q) => set(l.key, { quantity: q })} />
              {l.type === 'stock' ? (
                l.perStrip > 1 ? (
                  <View style={styles.units}>
                    {['piece', 'strip'].map((u) => (
                      <Pressable
                        key={u}
                        disabled={disabled}
                        onPress={() => {
                          const auto = u === 'strip' ? l.stripCost : l.pieceCost;
                          set(l.key, { unitType: u, costPrice: num(auto) > 0 ? String(Number(num(auto).toFixed(2))) : '' });
                        }} style={[styles.unit, l.unitType === u && styles.unitOn]}>
                        <Text style={[styles.unitText, l.unitType === u && { color: COLORS.white }]}>{u === 'strip' ? `পাতা (${l.perStrip})` : 'পিস'}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.meta}>পিস</Text>
                )
              ) : (
                <TextInput value={l.unitLabel} editable={!disabled} onChangeText={(t) => set(l.key, { unitLabel: t.slice(0, 30) })} placeholder="একক" placeholderTextColor={COLORS.slate400} style={[styles.input, { width: 90 }]} />
              )}
            </View>
          )}

          {l.type === 'custom' ? (
            <View style={styles.priceRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>বিক্রির দাম (প্রতি একক) *</Text>
                <TextInput value={l.unitPrice} editable={!disabled} onChangeText={(t) => set(l.key, { unitPrice: t.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" placeholder="৳" placeholderTextColor={COLORS.slate400} style={styles.input} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>কেনার দাম (ঐচ্ছিক)</Text>
                <TextInput value={l.costPrice} editable={!disabled} onChangeText={(t) => set(l.key, { costPrice: t.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" placeholder="৳" placeholderTextColor={COLORS.slate400} style={styles.input} />
              </View>
            </View>
          ) : l.type === 'stock' ? (
            <View style={styles.priceRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>কেনার দাম (প্রতি {l.unitType === 'strip' ? 'পাতা' : 'পিস'})</Text>
                <TextInput
                  value={l.costPrice}
                  editable={!disabled}
                  onChangeText={(t) => set(l.key, { costPrice: t.replace(/[^0-9.]/g, '') })}
                  keyboardType="decimal-pad"
                  placeholder={num(l.unitType === 'strip' ? l.stripCost : l.pieceCost) > 0 ? `স্টক থেকে ${taka(l.unitType === 'strip' ? l.stripCost : l.pieceCost, 2)}` : '৳'}
                  placeholderTextColor={COLORS.slate400}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1, justifyContent: 'flex-end' }}>
                <Text style={[styles.meta, { color: linePrice(l) - lineCost(l) < 0 ? COLORS.accent : COLORS.primary }]}>
                  {linePrice(l) - lineCost(l) < 0 ? 'ক্ষতি' : 'লাভ'} {taka(Math.abs(lineTotal(l) - lineCostTotal(l)), 2)}
                </Text>
              </View>
            </View>
          ) : null}

          {l.type !== 'unavailable' ? <ScheduleEditor value={l.schedule || null} disabled={disabled} onChange={(schedule) => set(l.key, { schedule })} /> : null}

          <View style={styles.lineBottom}>
            {l.type !== 'unavailable' ? (
              <Text style={styles.meta}>
                {taka(linePrice(l), 2)} × {num(l.quantity)}
                {l.type === 'stock' && l.available !== null && l.available !== undefined ? ` · স্টকে ${l.available} পিস` : ''}
              </Text>
            ) : (
              <Text style={styles.meta}>কাস্টমার দেখবেন "পাওয়া যায়নি"</Text>
            )}
            <Pressable
              disabled={disabled}
              onPress={() => set(l.key, l.type === 'unavailable' ? { type: l.prevType || (l.medicineId ? 'stock' : 'custom') } : { prevType: l.type, type: 'unavailable' })}
              style={styles.naToggle}
              accessibilityRole="switch"
              accessibilityState={{ checked: l.type === 'unavailable' }}
            >
              <Ionicons name={l.type === 'unavailable' ? 'checkbox' : 'square-outline'} size={16} color={COLORS.slate600} />
              <Text style={styles.naText}>পাওয়া যায়নি</Text>
            </Pressable>
            {l.type !== 'unavailable' ? <Text style={styles.total}>{taka(lineTotal(l), 2)}</Text> : null}
          </View>
        </View>
      ))}

      {!disabled ? (
        <View style={styles.addRow}>
          <Pressable onPress={() => setSearchFor('')} style={[styles.addBtn, { flex: 1.4 }]} accessibilityRole="button">
            <Ionicons name="search" size={16} color={COLORS.primary} />
            <Text style={styles.addText}>স্টক থেকে খুঁজুন</Text>
          </Pressable>
          <Pressable onPress={() => add({ type: 'custom', name: '' })} style={styles.addBtn} accessibilityRole="button">
            <Ionicons name="create-outline" size={16} color={COLORS.amber} />
            <Text style={[styles.addText, { color: COLORS.amber }]}>হাতে দাম</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.sum}>
        <Row label="ওষুধ" value={taka(subtotal, 2)} />
        {memberDiscount > 0 ? <Row label="মেম্বার ছাড়" value={`−${taka(memberDiscount, 2)}`} /> : null}
        {memberRule?.discountPercent > 0 && subtotal > 0 && subtotal < memberRule.minOrderAmount ? <Text style={styles.sumLabel}>{taka(memberRule.minOrderAmount)} হলে মেম্বার ছাড় শুরু হবে</Text> : null}
        {cost > 0 ? <Row label="কেনার দাম" value={taka(cost, 2)} /> : null}
        {cost > 0 ? <Row label={profit < 0 ? 'ক্ষতি (ওষুধে)' : 'লাভ (ওষুধে)'} value={taka(Math.abs(profit), 2)} /> : null}
        {num(deliveryCharge) > 0 ? <Row label="ডেলিভারি চার্জ" value={taka(deliveryCharge, 2)} /> : null}
        <View style={[styles.sumRow, { marginTop: 4 }]}>
          <Text style={styles.sumTotalLabel}>মোট</Text>
          <Text style={styles.sumTotal}>{taka(subtotal - memberDiscount + num(deliveryCharge), 2)}</Text>
        </View>
      </View>

      <SearchSheet
        query={searchFor}
        onClose={() => setSearchFor(null)}
        onPickStock={(m) => {
          add({
            type: 'stock',
            medicineId: m.id,
            name: m.name,
            generic: m.generic,
            unitType: m.perStrip > 1 ? 'strip' : 'piece',
            perStrip: m.perStrip,
            piecePrice: m.piecePrice,
            stripPrice: m.stripPrice,
            pieceCost: num(m.pieceCost),
            stripCost: num(m.stripCost),
            costPrice: num(m.perStrip > 1 ? m.stripCost : m.pieceCost) > 0 ? String(num(m.perStrip > 1 ? m.stripCost : m.pieceCost)) : '',
            available: m.available,
            maxPercent: m.maxDiscountPercent ?? null,
          });
          setSearchFor(null);
        }}
        onCustom={(name) => {
          add({ type: 'custom', name });
          setSearchFor(null);
        }}
        onUnavailable={(name) => {
          add({ type: 'unavailable', name });
          setSearchFor(null);
        }}
      />
    </View>
  );
}

function Row({ label, value }) {
  return (
    <View style={styles.sumRow}>
      <Text style={styles.sumLabel}>{label}</Text>
      <Text style={styles.sumValue}>{value}</Text>
    </View>
  );
}

/** bottom sheet: search in-stock medicines; or add the typed name as a custom / unavailable line */
function SearchSheet({ query, onClose, onPickStock, onCustom, onUnavailable }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [search, { data = [], isFetching }] = useLazySearchOrderMedicinesQuery();
  const timer = useRef(null);
  useEffect(() => {
    if (query !== null) setQ(query);
  }, [query]);
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) return undefined;
    timer.current = setTimeout(() => search(q.trim(), true), 300);
    return () => clearTimeout(timer.current);
  }, [q, search]);
  const results = useMemo(() => (q.trim().length >= 2 ? data : []), [q, data]);
  const name = q.trim();
  return (
    <Modal visible={query !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.sheetBack} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
        <View style={styles.grab} />
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={COLORS.slate400} />
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder="ওষুধের নাম বা জেনেরিক" placeholderTextColor={COLORS.slate400} style={styles.searchInput} returnKeyType="search" />
          {isFetching ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
        </View>
        <FlatList
          data={results}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: 340 }}
          ListEmptyComponent={
            name.length >= 2 && !isFetching ? <Text style={styles.none}>স্টকে "{name}" পাওয়া যায়নি</Text> : <Text style={styles.none}>অন্তত ২ অক্ষর লিখুন</Text>
          }
          renderItem={({ item: m }) => (
            <Pressable onPress={() => onPickStock(m)} style={({ pressed }) => [styles.result, pressed && { backgroundColor: COLORS.primarySoft }]} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={styles.resName} numberOfLines={1}>{m.name}</Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {m.generic} · স্টকে {m.available} পিস{m.lowStock ? ' · কম' : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.resPrice}>{taka(m.piecePrice, 2)}/পিস</Text>
                {m.perStrip > 1 ? <Text style={styles.meta}>{taka(m.stripPrice, 2)}/পাতা</Text> : null}
              </View>
            </Pressable>
          )}
        />
        {name.length >= 2 ? (
          <View style={[styles.addRow, { marginTop: 10 }]}>
            <Pressable onPress={() => onCustom(name)} style={styles.addBtn} accessibilityRole="button">
              <Ionicons name="create-outline" size={16} color={COLORS.amber} />
              <Text style={[styles.addText, { color: COLORS.amber }]} numberOfLines={1}>স্টকে নেই — হাতে দাম</Text>
            </Pressable>
            <Pressable onPress={() => onUnavailable(name)} style={styles.addBtn} accessibilityRole="button">
              <Ionicons name="close-circle-outline" size={16} color={COLORS.slate600} />
              <Text style={[styles.addText, { color: COLORS.slate600 }]}>পাওয়া যায়নি</Text>
            </Pressable>
          </View>
        ) : null}
        <PrimaryButton title="বন্ধ করুন" tone={COLORS.slate500} onPress={onClose} style={{ marginTop: 10 }} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  asked: { padding: 10, borderRadius: 14, backgroundColor: COLORS.secondarySoft, marginBottom: 6 },
  askedTitle: { fontSize: 11.5, fontWeight: '800', color: COLORS.secondary, marginBottom: 6 },
  askedRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  askedChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: COLORS.white, maxWidth: '100%' },
  askedChipDone: { backgroundColor: COLORS.primarySoft },
  askedChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.secondary },
  line: { paddingVertical: 12 },
  lineBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  lineTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tag: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  tagStock: { backgroundColor: COLORS.primarySoft },
  tagCustom: { backgroundColor: COLORS.amberSoft },
  tagNa: { backgroundColor: COLORS.slate100 },
  tagText: { fontSize: 10.5, fontWeight: '900', color: COLORS.slate700 },
  lineName: { flex: 1, fontSize: 14.5, fontWeight: '800', color: COLORS.dark },
  lineMid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 8 },
  units: { flexDirection: 'row', gap: 5 },
  unit: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, backgroundColor: COLORS.slate100 },
  unitOn: { backgroundColor: COLORS.primary },
  unitText: { fontSize: 12, fontWeight: '800', color: COLORS.slate600 },
  priceRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.slate500, marginBottom: 4 },
  input: { height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.slate200, paddingHorizontal: 10, fontSize: 14, color: COLORS.dark, backgroundColor: COLORS.white },
  lineBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  meta: { flex: 1, fontSize: 11.5, color: COLORS.slate500 },
  naToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  naText: { fontSize: 11.5, fontWeight: '700', color: COLORS.slate600 },
  total: { fontSize: 14.5, fontWeight: '900', color: COLORS.dark, minWidth: 70, textAlign: 'right' },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  addBtn: { flex: 1, height: 44, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.slate300, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  addText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  sum: { marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: COLORS.slate50, gap: 4 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLabel: { fontSize: 12.5, color: COLORS.slate500 },
  sumValue: { fontSize: 13, fontWeight: '700', color: COLORS.dark },
  sumTotalLabel: { fontSize: 14, fontWeight: '900', color: COLORS.dark },
  sumTotal: { fontSize: 19, fontWeight: '900', color: COLORS.primaryDeep },
  sheetBack: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: 16 },
  grab: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: COLORS.slate200, marginBottom: 12 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.primary, paddingHorizontal: 12, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.dark },
  none: { textAlign: 'center', color: COLORS.slate500, paddingVertical: 18, fontSize: 13 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 6, borderRadius: 12 },
  resName: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  resPrice: { fontSize: 13, fontWeight: '900', color: COLORS.primaryDeep },
});
