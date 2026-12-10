import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { PharmacyHeader, NoAccess, Stepper, Field, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, SectionTitle, ChipRow } from '../../../components/ui';
import {
  useSearchPharmacyMedicinesQuery,
  useFindPharmacyPatientsQuery,
  useAddPharmacyPatientMutation,
  useCreatePharmacySaleMutation,
} from '../../../store/api/pharmacyApi';
import { userPermissions, phoneDigits, samePhone, expiryInfo } from '../../../lib/pharmacy';
import { taka, num } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const PAY_METHODS = [
  { key: 'Cash', label: 'Cash' },
  { key: 'bKash / MFS', label: 'bKash' },
  { key: 'Nagad', label: 'Nagad' },
  { key: 'Card', label: 'Card' },
];

const money = (v) => Math.round(num(v) * 100) / 100;

/** Debounce a fast-changing value (search boxes) */
function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function PharmacyPOS() {
  const user = useSelector((s) => s.auth.user);
  const allowed = userPermissions(user).includes('pos');

  // ---- medicine search
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const { data: found = [], isFetching: searching } = useSearchPharmacyMedicinesQuery(term, { skip: !allowed || term.length < 2 });

  // ---- cart
  const [cart, setCart] = useState([]);
  const [notice, setNotice] = useState('');

  const addToCart = (m) => {
    const stock = num(m.totalPieces);
    if (stock <= 0) {
      setNotice(`${m.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const i = prev.findIndex((c) => c.medicineId === m.id);
      if (i > -1) {
        const next = [...prev];
        const c = next[i];
        const pieces = (c.quantity + 1) * (c.unitType === 'strip' ? c.piecePerPacket : 1);
        if (pieces > c.available) {
          setNotice(`Only ${c.available} pcs of ${c.name} in stock.`);
          return prev;
        }
        next[i] = { ...c, quantity: c.quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          medicineId: m.id,
          name: m.name,
          generic: m.generic,
          category: m.category,
          batchNo: m.batchNo,
          piecePerPacket: num(m.piecePerPacket) || 10,
          available: stock,
          piecePrice: num(m.unitSellingPrice),
          stripPrice: num(m.stripSellingPrice) || num(m.unitSellingPrice) * (num(m.piecePerPacket) || 10),
          unitType: 'piece',
          quantity: 1,
        },
      ];
    });
    setSearch('');
    setNotice('');
  };

  const updateLine = (id, patch) =>
    setCart((prev) =>
      prev.map((c) => {
        if (c.medicineId !== id) return c;
        const next = { ...c, ...patch };
        const per = next.unitType === 'strip' ? next.piecePerPacket : 1;
        const maxQty = Math.max(1, Math.floor(next.available / per));
        if (next.quantity > maxQty) {
          setNotice(`Only ${next.available} pcs of ${next.name} in stock.`);
          next.quantity = maxQty;
        }
        return next;
      })
    );
  const removeLine = (id) => setCart((prev) => prev.filter((c) => c.medicineId !== id));

  const lines = cart.map((c) => {
    const rate = c.unitType === 'strip' ? c.stripPrice : c.piecePrice;
    return { ...c, rate, total: money(rate * c.quantity) };
  });
  const subtotal = money(lines.reduce((a, l) => a + l.total, 0));

  // ---- patient (optional): phone finds an existing patient, otherwise add name
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [patient, setPatient] = useState(null);
  const digits = phoneDigits(phone);
  const { data: matches = [], isFetching: findingPatient } = useFindPharmacyPatientsQuery(digits.slice(-10), {
    skip: !allowed || patient || digits.length < 10,
  });
  useEffect(() => {
    if (patient || digits.length < 10) return;
    const m = matches.find((p) => samePhone(p.phone, digits));
    if (m) setPatient(m);
  }, [matches, digits, patient]);

  // ---- discount, payment
  const [discType, setDiscType] = useState('amount');
  const [discVal, setDiscVal] = useState('');
  const [discNote, setDiscNote] = useState('');
  const discount = money(Math.min(subtotal, discType === 'percent' ? (subtotal * num(discVal)) / 100 : num(discVal)));
  const total = money(Math.max(0, subtotal - discount));

  const [method, setMethod] = useState('Cash');
  const [paidText, setPaidText] = useState('');
  const paid = paidText === '' ? total : money(Math.min(total, Math.max(0, num(paidText))));
  const due = money(total - paid);
  const [cashText, setCashText] = useState('');
  const cash = cashText === '' ? null : money(num(cashText));
  const change = cash === null ? 0 : money(cash - paid);
  const cashShort = cash !== null && change < 0;
  const cashNotes = useMemo(() => {
    if (paid <= 0) return [];
    const out = new Set([Math.ceil(paid)]);
    [100, 500, 1000].forEach((s) => {
      const v = Math.ceil(paid / s) * s;
      if (v > paid) out.add(v);
    });
    return [...out].sort((a, b) => a - b).slice(0, 4);
  }, [paid]);

  // ---- complete
  const [addPatient] = useAddPharmacyPatientMutation();
  const [createSale, { isLoading: saving }] = useCreatePharmacySaleMutation();
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');

  const reset = () => {
    setCart([]);
    setPhone('');
    setName('');
    setPatient(null);
    setDiscVal('');
    setDiscNote('');
    setPaidText('');
    setCashText('');
    setMethod('Cash');
    setError('');
    setNotice('');
  };

  const complete = async () => {
    setError('');
    if (!lines.length) return setError('Add at least one medicine.');
    if (cashShort) return setError(`Cash given is ${taka(-change, 2)} less than the amount paid.`);
    const newPatient = !patient && digits.length >= 10;
    if (newPatient && !name.trim()) return setError("Write the patient's name (new phone number).");
    if (due > 0 && !patient && !newPatient) return setError('To keep a due (বাকি), add the patient phone and name.');

    try {
      let p = patient;
      if (newPatient) {
        // gives back the saved patient if this number already exists
        const res = await addPatient({ name: name.trim(), phone: digits }).unwrap();
        p = res.data;
      }
      const res = await createSale({
        customerName: p?.name || 'Walk-in Patient',
        phone: p?.phone || '01700000000',
        customerId: p?.id,
        memberId: p?.customerCode,
        isMember: Boolean(p),
        subtotal: subtotal.toFixed(2),
        discountAmount: discount.toFixed(2),
        discountPercentage: (subtotal > 0 ? (discount / subtotal) * 100 : 0).toFixed(1),
        discountNote: discount > 0 && discNote.trim() ? discNote.trim() : undefined,
        grandTotal: total.toFixed(2),
        paidAmount: paid.toFixed(2),
        dueAmount: due.toFixed(2),
        cashReceived: cash !== null ? cash.toFixed(2) : undefined,
        paymentMethod: method,
        items: lines.map((l) => ({
          medicineId: l.medicineId,
          name: l.name,
          generic: l.generic,
          category: l.category,
          unitType: l.unitType,
          quantity: l.quantity,
          unitPrice: l.rate,
          totalPrice: l.total,
          piecePerPacket: l.piecePerPacket,
          piecesDeducted: l.unitType === 'strip' ? l.quantity * l.piecePerPacket : l.quantity,
        })),
      }).unwrap();
      setDone(res.data);
    } catch (e) {
      setError(e?.message || 'Could not save the sale.');
    }
  };

  if (!allowed) {
    return (
      <View style={styles.root}>
        <PharmacyHeader title="Sell" subtitle="POS billing" height={150} />
        <NoAccess page="POS billing" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <KeyboardAwareScrollView
        contentContainerStyle={{ paddingBottom: 210 }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={120}
        showsVerticalScrollIndicator={false}
      >
        <PharmacyHeader title="New sale" subtitle="POS billing" height={196}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={COLORS.slate400} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search medicine to add…"
              placeholderTextColor={COLORS.slate400}
              style={styles.searchInput}
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => found[0] && addToCart(found[0])}
              accessibilityLabel="Search medicine"
            />
            {searching ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
            {search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={18} color={COLORS.slate400} />
              </Pressable>
            ) : null}
          </View>
        </PharmacyHeader>

        <View style={styles.body}>
          {/* search results */}
          {term.length >= 2 && (
            <View style={[styles.results, SHADOW.float]}>
              {found.length === 0 && !searching ? (
                <Text style={styles.empty}>No medicine found for “{term}”.</Text>
              ) : (
                found.slice(0, 8).map((m, i) => {
                  const out = num(m.totalPieces) <= 0;
                  const exp = expiryInfo(m.expiryDate);
                  const inCart = cart.find((c) => c.medicineId === m.id);
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => addToCart(m)}
                      disabled={out}
                      style={({ pressed }) => [styles.result, i > 0 && styles.divider, out && { opacity: 0.45 }, pressed && { backgroundColor: COLORS.slate50 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.resultName} numberOfLines={1}>
                          {m.name}
                        </Text>
                        <Text style={styles.resultMeta} numberOfLines={1}>
                          {m.generic} · {out ? 'Out of stock' : `${num(m.totalPieces)} pcs`}
                          {exp.tone === 'expired' || exp.tone === 'soon' ? ` · ${exp.label}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.resultPrice}>{taka(m.unitSellingPrice, 2)}/pc</Text>
                      <View style={[styles.addBtn, inCart && { backgroundColor: COLORS.primaryDeep }]}>
                        <Ionicons name="add" size={16} color={COLORS.white} />
                        {inCart ? <Text style={styles.addCount}>{inCart.quantity}</Text> : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          )}

          {notice ? (
            <View style={styles.notice}>
              <Ionicons name="information-circle" size={16} color={COLORS.amber} />
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          {/* cart */}
          <Card>
            <SectionTitle
              icon="bag-handle-outline"
              title="Medicines"
              hint={lines.length ? `${lines.length} item${lines.length > 1 ? 's' : ''}` : 'Search above and tap to add'}
              right={
                lines.length ? (
                  <Pressable onPress={() => setCart([])} hitSlop={8}>
                    <Text style={styles.clear}>Clear</Text>
                  </Pressable>
                ) : null
              }
            />
            {lines.length === 0 ? (
              <View style={styles.cartEmpty}>
                <Ionicons name="medkit-outline" size={30} color={COLORS.slate300} />
                <Text style={styles.cartEmptyText}>No medicine added yet</Text>
              </View>
            ) : (
              lines.map((l, i) => (
                <View key={l.medicineId} style={[styles.line, i > 0 && styles.divider]}>
                  <View style={styles.lineTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.lineName} numberOfLines={1}>
                        {l.name}
                      </Text>
                      <Text style={styles.lineMeta} numberOfLines={1}>
                        {taka(l.rate, 2)} / {l.unitType === 'strip' ? `strip (${l.piecePerPacket} pcs)` : 'piece'}
                      </Text>
                    </View>
                    <Text style={styles.lineTotal}>{taka(l.total, 2)}</Text>
                    <Pressable onPress={() => removeLine(l.medicineId)} hitSlop={8} accessibilityLabel={`Remove ${l.name}`}>
                      <Ionicons name="trash-outline" size={18} color={COLORS.slate400} />
                    </Pressable>
                  </View>
                  <View style={styles.lineBottom}>
                    <View style={styles.unitSwitch}>
                      {['piece', 'strip'].map((u) => (
                        <Pressable key={u} onPress={() => updateLine(l.medicineId, { unitType: u })} style={[styles.unitBtn, l.unitType === u && styles.unitOn]}>
                          <Text style={[styles.unitText, l.unitType === u && styles.unitTextOn]}>{u === 'piece' ? 'Piece' : 'Strip'}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <Stepper
                      value={l.quantity}
                      onChange={(q) => updateLine(l.medicineId, { quantity: q })}
                      max={Math.max(1, Math.floor(l.available / (l.unitType === 'strip' ? l.piecePerPacket : 1)))}
                    />
                  </View>
                </View>
              ))
            )}
          </Card>

          {/* patient */}
          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="person-outline" title="Patient" hint="Optional for a fully paid sale" tone={COLORS.secondary} />
            {patient ? (
              <View style={styles.patient}>
                <View style={styles.patientAvatar}>
                  <Ionicons name="person" size={18} color={COLORS.secondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.patientName}>{patient.name}</Text>
                  <Text style={styles.patientMeta}>
                    {patient.phone}
                    {patient.customerCode ? ` · ${patient.customerCode}` : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    setPatient(null);
                    setPhone('');
                    setName('');
                  }}
                  hitSlop={8}
                >
                  <Text style={styles.change}>Change</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <Field icon="call-outline" placeholder="Phone number (017…)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                {digits.length >= 10 && findingPatient ? <Text style={styles.small}>Looking for this number…</Text> : null}
                {digits.length >= 10 && !findingPatient && (
                  <>
                    <Text style={styles.small}>New number — write the patient's name:</Text>
                    <Field icon="person-outline" placeholder="Patient name" value={name} onChangeText={setName} style={{ marginTop: 6 }} />
                  </>
                )}
              </>
            )}
            {patient && phone ? <Text style={[styles.small, { color: COLORS.primary }]}>This number is already saved, so this patient was selected.</Text> : null}
          </Card>

          {/* bill */}
          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="calculator-outline" title="Bill" tone={COLORS.amber} />
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Subtotal</Text>
              <Text style={styles.billValue}>{taka(subtotal, 2)}</Text>
            </View>
            <View style={[styles.billRow, { gap: 10 }]}>
              <Text style={styles.billLabel}>Discount</Text>
              <View style={styles.discBox}>
                <TextInput
                  value={discVal}
                  onChangeText={(t) => setDiscVal(t.replace(/[^\d.]/g, ''))}
                  placeholder="0"
                  placeholderTextColor={COLORS.slate400}
                  keyboardType="decimal-pad"
                  style={styles.discInput}
                  accessibilityLabel="Discount"
                />
                <Pressable onPress={() => setDiscType((t) => (t === 'amount' ? 'percent' : 'amount'))} style={styles.discType}>
                  <Text style={styles.discTypeText}>{discType === 'amount' ? '৳' : '%'}</Text>
                </Pressable>
              </View>
            </View>
            {discount > 0 && (
              <Field
                icon="create-outline"
                placeholder="Why the discount? (e.g. regular patient)"
                value={discNote}
                onChangeText={setDiscNote}
                maxLength={300}
                style={{ marginTop: 8 }}
              />
            )}
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Net payable</Text>
              <Text style={styles.totalValue}>{taka(total, 2)}</Text>
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Pay by</Text>
            <ChipRow options={PAY_METHODS} value={method} onChange={setMethod} />

            <View style={[styles.row2, { marginTop: 12 }]}>
              <Field
                label="Paid now"
                placeholder={total.toFixed(2)}
                value={paidText}
                onChangeText={(t) => setPaidText(t.replace(/[^\d.]/g, ''))}
                keyboardType="decimal-pad"
                style={{ flex: 1 }}
              />
              <Field
                label="Cash given"
                placeholder="Patient gave"
                value={cashText}
                onChangeText={(t) => setCashText(t.replace(/[^\d.]/g, ''))}
                keyboardType="decimal-pad"
                style={{ flex: 1 }}
                error={cashShort}
              />
            </View>
            <View style={styles.quickRow}>
              <Pressable onPress={() => setPaidText('')} style={[styles.quick, paidText === '' && styles.quickOn]}>
                <Text style={[styles.quickText, paidText === '' && styles.quickTextOn]}>Full</Text>
              </Pressable>
              <Pressable onPress={() => setPaidText('0')} style={[styles.quick, paidText === '0' && { backgroundColor: COLORS.accent, borderColor: COLORS.accent }]}>
                <Text style={[styles.quickText, paidText === '0' && styles.quickTextOn]}>All due</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              {cashNotes.map((v) => (
                <Pressable key={v} onPress={() => setCashText(String(v))} style={[styles.quick, cash === v && styles.quickDark]}>
                  <Text style={[styles.quickText, cash === v && styles.quickTextOn]}>৳{v}</Text>
                </Pressable>
              ))}
            </View>

            {cash !== null && (
              <View style={[styles.changeBox, cashShort ? styles.changeShort : change > 0 ? styles.changeGive : null]}>
                <Ionicons name="swap-horizontal" size={18} color={cashShort ? COLORS.accent : change > 0 ? COLORS.white : COLORS.slate500} />
                <Text style={[styles.changeLabel, change > 0 && !cashShort && { color: COLORS.white }, cashShort && { color: COLORS.accent }]}>
                  {cashShort ? 'Cash is short by' : 'Give back (change)'}
                </Text>
                <Text style={[styles.changeValue, change > 0 && !cashShort && { color: COLORS.white }, cashShort && { color: COLORS.accent }]}>
                  {taka(Math.abs(change), 2)}
                </Text>
              </View>
            )}
            {due > 0 && (
              <View style={styles.dueLine}>
                <Ionicons name="alert-circle" size={15} color={COLORS.accent} />
                <Text style={styles.dueText}>Due (বাকি): {taka(due, 2)}</Text>
              </View>
            )}
          </Card>

          {error ? (
            <View style={styles.error}>
              <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      {/* sticky checkout bar above the tabs */}
      <View style={[styles.checkout, SHADOW.float]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.checkoutLabel}>{lines.length ? `${lines.length} item${lines.length > 1 ? 's' : ''}` : 'Total'}</Text>
          <Text style={styles.checkoutTotal}>{taka(total, 2)}</Text>
        </View>
        <PrimaryButton title="Complete sale" icon="checkmark-circle" onPress={complete} loading={saving} disabled={!lines.length} style={{ flex: 1.3, height: 50 }} />
      </View>

      {/* success */}
      <Modal visible={Boolean(done)} transparent animationType="fade" onRequestClose={() => setDone(null)}>
        <View style={styles.modalBg}>
          <View style={[styles.modal, SHADOW.float]}>
            <View style={styles.doneIcon}>
              <Ionicons name="checkmark" size={34} color={COLORS.white} />
            </View>
            <Text style={styles.doneTitle}>Sale saved</Text>
            <Text style={styles.doneSub}>
              {done?.invoiceNo} · {done?.customerName}
            </Text>
            <View style={styles.doneRow}>
              <Text style={styles.doneLabel}>Total</Text>
              <Text style={styles.doneValue}>{taka(done?.grandTotal, 2)}</Text>
            </View>
            <View style={styles.doneRow}>
              <Text style={styles.doneLabel}>Paid</Text>
              <Text style={styles.doneValue}>{taka(done?.paidAmount, 2)}</Text>
            </View>
            {num(done?.dueAmount) > 0 && (
              <View style={styles.doneRow}>
                <Text style={[styles.doneLabel, { color: COLORS.accent }]}>Due</Text>
                <Text style={[styles.doneValue, { color: COLORS.accent }]}>{taka(done?.dueAmount, 2)}</Text>
              </View>
            )}
            {num(done?.changeAmount) > 0 && (
              <View style={styles.doneChange}>
                <Text style={styles.doneChangeLabel}>Give back</Text>
                <Text style={styles.doneChangeValue}>{taka(done?.changeAmount, 2)}</Text>
              </View>
            )}
            <PrimaryButton
              title="New sale"
              icon="add"
              onPress={() => {
                setDone(null);
                reset();
              }}
              style={{ alignSelf: 'stretch', marginTop: 18 }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  searchBox: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 16,
    backgroundColor: COLORS.white,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.dark, height: '100%' },
  body: { paddingHorizontal: 16, marginTop: -4 },
  results: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, marginBottom: 14, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  resultName: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  resultMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  resultPrice: { fontSize: 12.5, fontWeight: '800', color: COLORS.primaryDeep },
  addBtn: { minWidth: 30, height: 30, borderRadius: 15, paddingHorizontal: 6, backgroundColor: COLORS.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  addCount: { color: COLORS.white, fontSize: 11.5, fontWeight: '800' },
  empty: { padding: 16, textAlign: 'center', color: COLORS.slate500, fontSize: 13 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  notice: { flexDirection: 'row', gap: 6, alignItems: 'center', padding: 10, borderRadius: 12, backgroundColor: COLORS.amberSoft, marginBottom: 12 },
  noticeText: { flex: 1, fontSize: 12.5, color: '#92400e', fontWeight: '600' },
  clear: { fontSize: 12.5, fontWeight: '700', color: COLORS.accent },
  cartEmpty: { alignItems: 'center', paddingVertical: 18, gap: 6 },
  cartEmptyText: { fontSize: 13, color: COLORS.slate400, fontWeight: '600' },
  line: { paddingVertical: 11, gap: 9 },
  lineTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lineName: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  lineMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 2 },
  lineTotal: { fontSize: 14.5, fontWeight: '800', color: COLORS.primaryDeep },
  lineBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  unitSwitch: { flexDirection: 'row', backgroundColor: COLORS.slate100, borderRadius: 12, padding: 3 },
  unitBtn: { paddingHorizontal: 12, height: 30, borderRadius: 10, justifyContent: 'center' },
  unitOn: { backgroundColor: COLORS.white, ...SHADOW.card },
  unitText: { fontSize: 12, fontWeight: '700', color: COLORS.slate500 },
  unitTextOn: { color: COLORS.primaryDeep },
  patient: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: COLORS.secondarySoft },
  patientAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  patientName: { fontSize: 14.5, fontWeight: '800', color: COLORS.dark },
  patientMeta: { fontSize: 12, color: COLORS.slate600, marginTop: 1 },
  change: { fontSize: 12.5, fontWeight: '800', color: COLORS.secondary },
  small: { fontSize: 12, color: COLORS.slate500, marginTop: 8 },
  billRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  billLabel: { fontSize: 13.5, color: COLORS.slate600, fontWeight: '600' },
  billValue: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  discBox: { flexDirection: 'row', alignItems: 'center', width: 150, height: 42, borderRadius: 13, borderWidth: 1.5, borderColor: COLORS.slate200, overflow: 'hidden' },
  discInput: { flex: 1, textAlign: 'right', paddingHorizontal: 10, fontSize: 14.5, fontWeight: '700', color: COLORS.dark, height: '100%' },
  discType: { width: 42, height: '100%', backgroundColor: COLORS.slate100, alignItems: 'center', justifyContent: 'center' },
  discTypeText: { fontSize: 14, fontWeight: '800', color: COLORS.slate700 },
  totalBox: { marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: COLORS.primaryInk, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { color: '#6ee7a8', fontSize: 12, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  totalValue: { color: COLORS.white, fontSize: 24, fontWeight: '800' },
  fieldLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700, marginBottom: 6 },
  row2: { flexDirection: 'row', gap: 10 },
  quickRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  quick: { paddingHorizontal: 10, height: 30, borderRadius: 10, borderWidth: 1, borderColor: COLORS.slate200, backgroundColor: COLORS.white, justifyContent: 'center' },
  quickOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  quickDark: { backgroundColor: COLORS.dark, borderColor: COLORS.dark },
  quickText: { fontSize: 12, fontWeight: '800', color: COLORS.slate600 },
  quickTextOn: { color: COLORS.white },
  changeBox: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: COLORS.slate100 },
  changeGive: { backgroundColor: COLORS.primary },
  changeShort: { backgroundColor: COLORS.accentSoft },
  changeLabel: { flex: 1, fontSize: 13.5, fontWeight: '700', color: COLORS.slate600 },
  changeValue: { fontSize: 18, fontWeight: '800', color: COLORS.dark },
  dueLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  dueText: { fontSize: 13, fontWeight: '800', color: COLORS.accent },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: COLORS.accentSoft },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  checkout: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    paddingLeft: 18,
    borderRadius: 28,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: 'rgba(0,138,61,0.1)',
  },
  checkoutLabel: { fontSize: 11.5, color: COLORS.slate500, fontWeight: '700' },
  checkoutTotal: { fontSize: 19, fontWeight: '800', color: COLORS.dark },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,30,15,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', maxWidth: 380, backgroundColor: COLORS.white, borderRadius: 28, padding: 22, alignItems: 'center' },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginTop: -50, borderWidth: 5, borderColor: COLORS.white },
  doneTitle: { fontSize: 20, fontWeight: '800', color: COLORS.dark, marginTop: 10 },
  doneSub: { fontSize: 12.5, color: COLORS.slate500, marginTop: 3, marginBottom: 12 },
  doneRow: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  doneLabel: { fontSize: 14, color: COLORS.slate600, fontWeight: '600' },
  doneValue: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  doneChange: { alignSelf: 'stretch', marginTop: 10, padding: 14, borderRadius: 18, backgroundColor: COLORS.primarySoft, alignItems: 'center' },
  doneChangeLabel: { fontSize: 12.5, fontWeight: '800', color: COLORS.primaryDeep, textTransform: 'uppercase', letterSpacing: 0.5 },
  doneChangeValue: { fontSize: 30, fontWeight: '800', color: COLORS.primaryDeep, marginTop: 2 },
});
