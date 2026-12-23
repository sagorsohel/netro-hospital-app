import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { skipToken } from '@reduxjs/toolkit/query';
import { MemberBill } from '../../../components/member-staff';
import { PharmacyHeader, NoAccess, Stepper, Field, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, SectionTitle, ChipRow, Segmented } from '../../../components/ui';
import {
  useSearchPharmacyMedicinesQuery,
  useFindPharmacyPatientsQuery,
  useAddPharmacyPatientMutation,
  useCreatePharmacySaleMutation,
  useQuoteMembershipQuery,
  useGetPharmacySellersQuery,
} from '../../../store/api/pharmacyApi';
import { userPermissions, phoneDigits, samePhone, expiryInfo, roleLabel } from '../../../lib/pharmacy';
import { getAutoPrint, getReceiptPaper, printReceipt, setAutoPrint, setReceiptPaper, shareReceipt } from '../../../lib/receipt';
import { taka, num, prettyDate } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const PAY_METHODS = [
  { key: 'Cash', label: 'Cash' },
  { key: 'bKash / MFS', label: 'bKash' },
  { key: 'Nagad', label: 'Nagad' },
  { key: 'Card', label: 'Card' },
  { key: 'Bank Wire', label: 'Bank transfer' },
];

const round2 = (v) => Math.round(num(v) * 100) / 100;
const maxPct = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** line total after its own discount; keeps the discount inside the medicine's limit */
const priceLine = (c) => {
  const rate = c.unitType === 'strip' ? c.stripPrice : c.piecePrice;
  const gross = round2(rate * c.quantity);
  let disc = c.discType === 'percent' ? (gross * num(c.discVal)) / 100 : num(c.discVal);
  let capped = false;
  if (c.maxDiscount !== null) {
    const cap = (gross * c.maxDiscount) / 100;
    if (disc > cap + 0.0001) {
      disc = cap;
      capped = true;
    }
  }
  disc = round2(Math.min(disc, gross));
  return { ...c, rate, gross, disc, total: round2(gross - disc), capped };
};

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function PharmacyPOS() {
  const router = useRouter();
  const navigation = useNavigation();
  const { user, pharmacy } = useSelector((s) => s.auth);
  const allowed = userPermissions(user).includes('pos');

  // ---------- toolbar: full screen, receipt paper, print after sale
  const [full, setFull] = useState(false);
  useEffect(() => {
    navigation.setOptions({ hideTabBar: full });
  }, [full, navigation]);
  const [paper, setPaper] = useState('80');
  const [autoPrint, setAuto] = useState(true);
  useEffect(() => {
    getReceiptPaper().then(setPaper);
    getAutoPrint().then(setAuto);
  }, []);
  const switchPaper = () => {
    const next = paper === '80' ? '58' : '80';
    setPaper(next);
    setReceiptPaper(next);
  };
  const toggleAuto = () => {
    const next = !autoPrint;
    setAuto(next);
    setAutoPrint(next);
  };

  // ---------- patient: existing (search) or new (phone, name, address)
  const [mode, setMode] = useState('existing');
  const [patient, setPatient] = useState(null);
  const [autoPicked, setAutoPicked] = useState(false);
  const [patientSearch, setPatientSearch] = useState('');
  const pTerm = useDebounced(patientSearch.trim());
  const { data: patientHits = [], isFetching: findingPatients } = useFindPharmacyPatientsQuery(pTerm, {
    skip: !allowed || Boolean(patient) || mode !== 'existing' || pTerm.length < 2,
  });
  const [newPhone, setNewPhone] = useState('');
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const digits = phoneDigits(newPhone);
  const { data: phoneHits = [] } = useFindPharmacyPatientsQuery(digits.slice(-10), {
    skip: !allowed || Boolean(patient) || mode !== 'new' || digits.length < 10,
  });
  // New Patient with a number that is already saved: select that patient instead of making a second one
  useEffect(() => {
    if (patient || mode !== 'new' || digits.length < 10) return;
    const m = phoneHits.find((p) => samePhone(p.phone, digits));
    if (m) {
      setPatient(m);
      setAutoPicked(true);
      setMode('existing');
    }
  }, [phoneHits, digits, patient, mode]);
  const clearPatient = () => {
    setPatient(null);
    setAutoPicked(false);
    setPatientSearch('');
    setNewPhone('');
    setNewName('');
    setNewAddress('');
  };

  // ---------- medicines
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const { data: found = [], isFetching: searching } = useSearchPharmacyMedicinesQuery(term, { skip: !allowed || term.length < 2 });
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
        const c = prev[i];
        if ((c.quantity + 1) * (c.unitType === 'strip' ? c.piecePerPacket : 1) > c.available) {
          setNotice(`Only ${c.available} pcs of ${c.name} in stock.`);
          return prev;
        }
        const next = [...prev];
        next[i] = { ...c, quantity: c.quantity + 1 };
        return next;
      }
      const per = num(m.piecePerPacket) || 10;
      return [
        ...prev,
        {
          medicineId: m.id,
          name: m.name,
          generic: m.generic,
          category: m.category,
          batchNo: m.batchNo,
          expiryDate: m.expiryDate,
          piecePerPacket: per,
          available: stock,
          piecePrice: num(m.unitSellingPrice),
          stripPrice: num(m.stripSellingPrice) || num(m.unitSellingPrice) * per,
          unitType: 'piece',
          quantity: 1,
          discType: 'amount',
          discVal: '',
          maxDiscount: maxPct(m.maxDiscountPercent),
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

  const lines = cart.map(priceLine);
  const cappedLine = lines.find((l) => l.capped);
  const totalQty = lines.reduce((a, l) => a + l.quantity, 0);
  const gross = round2(lines.reduce((a, l) => a + l.gross, 0));
  const lineDisc = round2(lines.reduce((a, l) => a + l.disc, 0));
  const afterLine = round2(gross - lineDisc);

  // ---------- bill discount (only what is left of each medicine's limit)
  const [discType, setDiscType] = useState('amount');
  const [discVal, setDiscVal] = useState('');
  const [discNote, setDiscNote] = useState('');
  const hasLimit = lines.some((l) => l.maxDiscount !== null);
  const maxBillDisc = Math.max(0, round2(lines.reduce((a, l) => a + (l.maxDiscount === null ? l.gross : (l.gross * l.maxDiscount) / 100), 0) - lineDisc));
  const askedDisc = discType === 'percent' ? (afterLine * num(discVal)) / 100 : num(discVal);
  const billDisc = round2(Math.min(askedDisc, maxBillDisc, afterLine));
  const billDiscCut = askedDisc > maxBillDisc + 0.001;
  // the staff's own discount (lines + bill). A member's discount does not add to it: the bigger one counts.
  const manualDisc = round2(lineDisc + billDisc);

  // ---------- member discount + points: the server works them out for the picked patient, or the new phone typed
  const [redeemPoints, setRedeemPoints] = useState(0);
  const newMemberPhone = !patient && mode === 'new' && digits.length >= 10 ? digits : '';
  const quoteKey =
    lines.length && (patient || newMemberPhone)
      ? JSON.stringify({
          ...(patient ? { customerId: patient.id } : { phone: newMemberPhone }),
          items: lines.map((l) => ({
            medicineId: l.medicineId,
            quantity: l.quantity,
            unitPrice: l.rate,
            unitType: l.unitType,
            piecePerPacket: l.piecePerPacket,
            piecesDeducted: l.unitType === 'strip' ? l.quantity * l.piecePerPacket : l.quantity,
          })),
          manualDiscount: manualDisc,
          redeemPoints,
        })
      : '';
  const sentKey = useDebounced(quoteKey);
  const quoteArgs = useMemo(() => (sentKey ? JSON.parse(sentKey) : skipToken), [sentKey]);
  const { currentData: quoteData, isFetching: quoteFetching, error: quoteError, refetch: refetchQuote } = useQuoteMembershipQuery(quoteArgs);
  const quoteWaiting = quoteKey !== '' && (quoteKey !== sentKey || quoteFetching);
  const quote = quoteKey !== '' && !quoteWaiting && !quoteError ? quoteData : null;
  const member = quote?.isMember ? quote : null;
  // points no longer fit the bill (a line was removed, or they were spent elsewhere): start again from 0
  useEffect(() => {
    if (quoteError?.status === 400 && redeemPoints > 0) setRedeemPoints(0);
  }, [quoteError, redeemPoints]);
  useEffect(() => setRedeemPoints(0), [patient?.id, newMemberPhone]);

  const totalDisc = member ? round2(member.discount + member.pointsDiscount) : manualDisc;
  const total = member ? member.total : round2(Math.max(0, gross - manualDisc));

  // ---------- payment
  const [method, setMethod] = useState('Cash');
  const { data: sellers = [] } = useGetPharmacySellersQuery(undefined, { skip: !allowed });
  const [sellerId, setSellerId] = useState('');
  useEffect(() => {
    if (sellerId || !sellers.length) return;
    setSellerId(String((sellers.find((s) => String(s.id) === String(user?.id)) || sellers[0]).id));
  }, [sellers, sellerId, user?.id]);

  const [paidText, setPaidText] = useState('');
  const paid = paidText === '' ? total : round2(Math.min(total, Math.max(0, num(paidText))));
  const due = round2(total - paid);
  const [cashText, setCashText] = useState('');
  const cash = cashText === '' ? null : round2(num(cashText));
  const change = cash === null ? 0 : round2(cash - paid);
  const cashShort = cash !== null && change < 0;
  const cashNotes = useMemo(() => {
    if (paid <= 0) return [];
    const out = new Set([Math.ceil(paid)]);
    [50, 100, 500, 1000].forEach((s) => {
      const v = Math.ceil(paid / s) * s;
      if (v > paid) out.add(v);
    });
    return [...out].sort((a, b) => a - b).slice(0, 4);
  }, [paid]);

  // ---------- complete
  const [addPatient] = useAddPharmacyPatientMutation();
  const [createSale, { isLoading: saving }] = useCreatePharmacySaleMutation();
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');
  const [printing, setPrinting] = useState(false);

  const doPrint = async (inv, share) => {
    setPrinting(true);
    try {
      if (share) await shareReceipt(inv, pharmacy, paper);
      else await printReceipt(inv, pharmacy, paper);
    } catch (e) {
      if (!/cancel/i.test(String(e?.message))) setError(e?.message || 'Could not open the printer.');
    } finally {
      setPrinting(false);
    }
  };

  const reset = () => {
    setCart([]);
    clearPatient();
    setMode('existing');
    setDiscVal('');
    setDiscNote('');
    setRedeemPoints(0);
    setPaidText('');
    setCashText('');
    setMethod('Cash');
    setError('');
    setNotice('');
  };

  const complete = async () => {
    setError('');
    if (!lines.length) return setError('Add at least one medicine.');
    if (sellers.length && !sellerId) return setError('Choose who is selling (Seller).');
    if (quoteWaiting) return setError('Checking the member discount. Press again in a moment.');
    if (quoteKey && quoteError) return setError('Could not check the member discount. Press "Try again" in the member box, or remove the patient to sell without it.');
    if (cashShort) return setError(`Cash given is ${taka(-change, 2)} less than the amount paid.`);
    const isNew = !patient && mode === 'new' && digits.length >= 10;
    if (mode === 'new' && !patient && (newPhone || newName)) {
      if (digits.length < 10) return setError('Write a full phone number for the new patient.');
      if (!newName.trim()) return setError("Write the new patient's name.");
    }
    if (due > 0 && !patient && !isNew) return setError('To keep a due (বাকি), pick the patient or add a new patient.');

    try {
      let p = patient;
      if (isNew) {
        const res = await addPatient({ name: newName.trim(), phone: digits, address: newAddress.trim() || undefined }).unwrap();
        p = res.data; // the saved patient if this number already existed
      }
      const res = await createSale({
        customerName: p?.name || 'Walk-in Patient',
        phone: p?.phone || '01700000000',
        customerId: p?.id,
        memberId: p?.customerCode,
        isMember: Boolean(member),
        ...(member ? { applyMembership: true, redeemPoints: member.pointsUsed } : {}),
        subtotal: gross.toFixed(2),
        // for a member the server adds the member discount and points itself
        discountAmount: manualDisc.toFixed(2),
        discountPercentage: (gross > 0 ? (manualDisc / gross) * 100 : 0).toFixed(1),
        discountNote: manualDisc > 0 && discNote.trim() ? discNote.trim() : undefined,
        grandTotal: total.toFixed(2),
        paidAmount: paid.toFixed(2),
        dueAmount: due.toFixed(2),
        cashReceived: cash !== null ? cash.toFixed(2) : undefined,
        paymentMethod: method,
        sellerId: sellerId || undefined,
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
      if (autoPrint) doPrint(res.data, false);
    } catch (e) {
      // the rules or the points changed meanwhile: get the new total
      if (quoteKey && (e?.status === 409 || e?.status === 400)) refetchQuote();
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
      <StatusBar hidden={full} style="light" />
      <KeyboardAwareScrollView contentContainerStyle={{ paddingBottom: full ? 120 : 200 }} keyboardShouldPersistTaps="handled" bottomOffset={120} showsVerticalScrollIndicator={false}>
        <PharmacyHeader title="Pharmacy POS" subtitle={pharmacy?.name} height={full ? 200 : 214}>
          <View style={styles.tools}>
            <ToolBtn icon="receipt-outline" label="Invoices" onPress={() => router.push('/pharmacy/sales')} />
            <ToolBtn icon="print-outline" label={`${paper}mm`} onPress={switchPaper} />
            <ToolBtn icon={full ? 'contract-outline' : 'expand-outline'} label={full ? 'Exit full screen' : 'Full screen'} onPress={() => setFull((v) => !v)} on={full} />
          </View>
          <View style={{ marginTop: 12 }}>
            <Segmented
              value={mode}
              onChange={(k) => {
                setMode(k);
                if (k === 'new') clearPatient();
              }}
              options={[
                { key: 'existing', label: 'Existing Patient', icon: 'search' },
                { key: 'new', label: 'New Patient', icon: 'person-add-outline' },
              ]}
            />
          </View>
        </PharmacyHeader>

        <View style={styles.body}>
          {/* ---------- patient */}
          <Card>
            {patient ? (
              <>
                <View style={styles.patient}>
                  <View style={styles.patientAvatar}>
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.patientName}>{patient.name}</Text>
                    <Text style={styles.patientMeta}>
                      {patient.phone}
                      {patient.customerCode ? ` · ${patient.customerCode}` : ''}
                    </Text>
                    {patient.address ? (
                      <Text style={styles.patientMeta} numberOfLines={1}>
                        {patient.address}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable onPress={clearPatient} hitSlop={8}>
                    <Text style={styles.link}>Change</Text>
                  </Pressable>
                </View>
                {autoPicked ? <Text style={styles.autoNote}>This number is already saved, so this patient was selected.</Text> : null}
              </>
            ) : mode === 'existing' ? (
              <>
                <Field icon="call-outline" placeholder="Find patient by phone, patient ID or name…" value={patientSearch} onChangeText={setPatientSearch} autoCorrect={false} />
                {pTerm.length >= 2 && (
                  <View style={styles.hits}>
                    {findingPatients ? (
                      <Text style={[styles.small, { padding: 12, marginTop: 0 }]}>Searching…</Text>
                    ) : patientHits.length === 0 ? (
                      <View style={styles.noHit}>
                        <Text style={styles.small}>No patient found for “{pTerm}”.</Text>
                        <Pressable
                          onPress={() => {
                            setMode('new');
                            if (/\d{6,}/.test(pTerm)) setNewPhone(pTerm);
                            else setNewName(pTerm);
                            setPatientSearch('');
                          }}
                        >
                          <Text style={styles.link}>+ Add as new patient</Text>
                        </Pressable>
                      </View>
                    ) : (
                      patientHits.map((p, i) => (
                        <Pressable key={p.id} onPress={() => setPatient(p)} style={({ pressed }) => [styles.hit, i > 0 && styles.divider, pressed && { backgroundColor: COLORS.slate50 }]}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.hitName}>{p.name}</Text>
                            <Text style={styles.hitMeta} numberOfLines={1}>
                              {p.phone} · #{p.customerCode || 'N/A'}
                              {p.address ? ` · ${p.address}` : ''}
                            </Text>
                          </View>
                          <Text style={styles.selectChip}>Select</Text>
                        </Pressable>
                      ))
                    )}
                  </View>
                )}
                <Text style={styles.small}>Leave empty for a walk-in patient.</Text>
              </>
            ) : (
              <>
                <Field icon="call-outline" placeholder="Phone number * (017…)" value={newPhone} onChangeText={setNewPhone} keyboardType="phone-pad" />
                <Field icon="person-outline" placeholder="Patient name *" value={newName} onChangeText={setNewName} style={{ marginTop: 8 }} />
                <Field icon="location-outline" placeholder="Address (optional)" value={newAddress} onChangeText={setNewAddress} style={{ marginTop: 8 }} />
              </>
            )}
          </Card>

          {/* ---------- medicines */}
          <Card style={{ marginTop: 14 }}>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={17} color={COLORS.slate400} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search medicine by name, generic or batch…"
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
            <View style={styles.countRow}>
              <View style={styles.countPill}>
                <Text style={styles.countText}>
                  {lines.length} item{lines.length === 1 ? '' : 's'} · {totalQty} qty
                </Text>
              </View>
              <View style={{ flex: 1 }} />
              {lines.length > 0 && (
                <Pressable onPress={() => setCart([])} hitSlop={8} style={styles.clearBtn}>
                  <Ionicons name="refresh" size={13} color={COLORS.accent} />
                  <Text style={styles.clearText}>Clear</Text>
                </Pressable>
              )}
            </View>

            {term.length >= 2 && (
              <View style={styles.results}>
                {found.length === 0 && !searching ? (
                  <Text style={styles.empty}>No medicines match “{term}”.</Text>
                ) : (
                  found.slice(0, 8).map((m, i) => {
                    const out = num(m.totalPieces) <= 0;
                    const inCart = cart.find((c) => c.medicineId === m.id);
                    const low = !out && num(m.totalPieces) < 50;
                    return (
                      <Pressable key={m.id} onPress={() => addToCart(m)} disabled={out} style={({ pressed }) => [styles.result, i > 0 && styles.divider, out && { opacity: 0.45 }, pressed && { backgroundColor: COLORS.slate50 }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.resultName} numberOfLines={1}>
                            {m.name}
                          </Text>
                          <Text style={styles.resultMeta} numberOfLines={1}>
                            {m.generic} · {m.category} · Batch {m.batchNo} · Exp {m.expiryDate}
                          </Text>
                          <View style={styles.resultTags}>
                            <Text style={[styles.stockTag, out ? styles.stockOut : low ? styles.stockLow : styles.stockOk]}>{out ? 'Out of stock' : `${num(m.totalPieces)} pcs`}</Text>
                            <Text style={styles.resultPrice}>{taka(m.unitSellingPrice, 1)}/pc</Text>
                          </View>
                        </View>
                        <View style={styles.addBtn}>
                          <Text style={styles.addText}>{inCart ? `+ More (${inCart.quantity})` : '+ Add'}</Text>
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
            {cappedLine ? (
              <View style={styles.notice}>
                <Ionicons name="alert-circle" size={16} color={COLORS.amber} />
                <Text style={styles.noticeText}>
                  {cappedLine.name}: maximum discount is {cappedLine.maxDiscount}%.
                </Text>
              </View>
            ) : null}

            {lines.length === 0 ? (
              <View style={styles.cartEmpty}>
                <Ionicons name="medkit-outline" size={30} color={COLORS.slate300} />
                <Text style={styles.cartEmptyTitle}>No medicine added yet</Text>
                <Text style={styles.small}>Search a medicine above and tap to add it.</Text>
              </View>
            ) : (
              lines.map((l, i) => {
                const exp = expiryInfo(l.expiryDate);
                return (
                  <View key={l.medicineId} style={[styles.line, i > 0 && styles.divider]}>
                    <View style={styles.lineTop}>
                      <View style={styles.sl}>
                        <Text style={styles.slText}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lineName} numberOfLines={1}>
                          {l.name}
                        </Text>
                        <Text style={styles.lineMeta} numberOfLines={1}>
                          {l.generic} · Batch {l.batchNo} ·{' '}
                          <Text style={{ color: exp.tone === 'expired' ? COLORS.accent : exp.tone === 'soon' ? COLORS.amber : COLORS.primary, fontWeight: '700' }}>Exp {prettyDate(l.expiryDate)}</Text>
                        </Text>
                      </View>
                      <Pressable onPress={() => setCart((prev) => prev.filter((c) => c.medicineId !== l.medicineId))} hitSlop={8} accessibilityLabel={`Remove ${l.name}`}>
                        <Ionicons name="trash-outline" size={18} color={COLORS.slate400} />
                      </Pressable>
                    </View>

                    <View style={styles.lineRow}>
                      <View style={styles.unitSwitch}>
                        {['piece', 'strip'].map((u) => (
                          <Pressable key={u} onPress={() => updateLine(l.medicineId, { unitType: u })} style={[styles.unitBtn, l.unitType === u && styles.unitOn]}>
                            <Text style={[styles.unitText, l.unitType === u && styles.unitTextOn]}>{u === 'piece' ? 'Piece' : `Strip (${l.piecePerPacket}p)`}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <Text style={styles.rate}>Rate {taka(l.rate, 1)}</Text>
                    </View>

                    <View style={styles.lineRow}>
                      <Stepper value={l.quantity} onChange={(q) => updateLine(l.medicineId, { quantity: q })} max={Math.max(1, Math.floor(l.available / (l.unitType === 'strip' ? l.piecePerPacket : 1)))} />
                      <View style={{ alignItems: 'flex-end' }}>
                        <View style={styles.lineDisc}>
                          <TextInput
                            value={String(l.discVal)}
                            onChangeText={(t) => updateLine(l.medicineId, { discVal: t.replace(/[^\d.]/g, '') })}
                            placeholder="Disc 0"
                            placeholderTextColor={COLORS.slate400}
                            keyboardType="decimal-pad"
                            style={styles.lineDiscInput}
                            accessibilityLabel={`Line discount for ${l.name}`}
                          />
                          <Pressable onPress={() => updateLine(l.medicineId, { discType: l.discType === 'amount' ? 'percent' : 'amount' })} style={styles.lineDiscType}>
                            <Text style={styles.lineDiscTypeText}>{l.discType === 'amount' ? '৳' : '%'}</Text>
                          </Pressable>
                        </View>
                        {l.maxDiscount !== null ? <Text style={styles.maxText}>max {l.maxDiscount}%</Text> : null}
                      </View>
                    </View>

                    <View style={styles.netRow}>
                      {l.disc > 0 ? <Text style={styles.netDisc}>− {taka(l.disc, 2)} discount</Text> : <View />}
                      <Text style={styles.netTotal}>Net {taka(l.total, 2)}</Text>
                    </View>
                  </View>
                );
              })
            )}
          </Card>

          {/* ---------- payment */}
          <Card style={{ marginTop: 14 }}>
            <SectionTitle icon="wallet-outline" title="Payment" tone={COLORS.amber} />

            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Discount</Text>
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
            {hasLimit ? (
              <Text style={[styles.limit, billDiscCut && { color: COLORS.accent }]}>
                {billDiscCut ? `Limited to ${taka(maxBillDisc, 2)} (medicine discount limits)` : `Max bill discount ${taka(maxBillDisc, 2)}`}
              </Text>
            ) : null}
            {(manualDisc > 0 || num(discVal) > 0) && (
              <Field icon="create-outline" placeholder="Note for discount (e.g. regular patient)" value={discNote} onChangeText={setDiscNote} maxLength={300} style={{ marginTop: 10 }} />
            )}

            {quoteKey ? <MemberBill quote={member} waiting={quoteWaiting} failed={Boolean(quoteError)} onRetry={refetchQuote} points={redeemPoints} onPoints={setRedeemPoints} /> : null}

            <Text style={[styles.formLabel, { marginTop: 14, marginBottom: 6 }]}>Pay by</Text>
            <ChipRow options={PAY_METHODS} value={method} onChange={setMethod} />

            {sellers.length > 0 && (
              <>
                <Text style={[styles.formLabel, { marginTop: 14, marginBottom: 6 }]}>Seller</Text>
                <ChipRow
                  options={sellers.map((s) => ({ key: String(s.id), label: `${s.name}${String(s.id) === String(user?.id) ? ' (you)' : ''} · ${roleLabel(s.role)}` }))}
                  value={sellerId}
                  onChange={setSellerId}
                  tone={COLORS.secondary}
                />
              </>
            )}

            {/* summary */}
            <View style={styles.summary}>
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel}>Subtotal</Text>
                <Text style={styles.sumValue}>{taka(gross, 2)}</Text>
              </View>
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel}>{member?.memberApplied ? 'Member discount' : 'Discount'}</Text>
                <Text style={[styles.sumValue, totalDisc > 0 && { color: '#fcd34d' }]}>− {taka(member ? member.discount : manualDisc, 2)}</Text>
              </View>
              {member?.pointsDiscount > 0 && (
                <View style={styles.sumRow}>
                  <Text style={styles.sumLabel}>Points ({member.pointsUsed})</Text>
                  <Text style={[styles.sumValue, { color: '#fcd34d' }]}>− {taka(member.pointsDiscount, 2)}</Text>
                </View>
              )}
              {due > 0 && (
                <View style={styles.sumRow}>
                  <Text style={[styles.sumLabel, { color: '#fda4af' }]}>Due (বাকি)</Text>
                  <Text style={[styles.sumValue, { color: '#fda4af' }]}>{taka(due, 2)}</Text>
                </View>
              )}
              <View style={styles.sumTotalRow}>
                <Text style={styles.sumTotalLabel}>Net payable</Text>
                <Text style={styles.sumTotal}>{taka(total, 2)}</Text>
              </View>
            </View>

            <View style={[styles.row2, { marginTop: 14 }]}>
              <Field label="Paid now" placeholder={total.toFixed(2)} value={paidText} onChangeText={(t) => setPaidText(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" style={{ flex: 1 }} />
              <Field label="Cash given" placeholder="Patient gave" value={cashText} onChangeText={(t) => setCashText(t.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" style={{ flex: 1 }} error={cashShort} />
            </View>
            <View style={styles.quickRow}>
              <Pressable onPress={() => setPaidText('')} style={[styles.quick, paidText === '' && styles.quickOn]}>
                <Text style={[styles.quickText, paidText === '' && styles.quickTextOn]}>Full</Text>
              </Pressable>
              <Pressable onPress={() => setPaidText('0')} style={[styles.quick, paidText === '0' && styles.quickDue]}>
                <Text style={[styles.quickText, paidText === '0' && styles.quickTextOn]}>All due</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              {cashNotes.map((v) => (
                <Pressable key={v} onPress={() => setCashText(String(v))} style={[styles.quick, cash === v && styles.quickDark]}>
                  <Text style={[styles.quickText, cash === v && styles.quickTextOn]}>৳{v}</Text>
                </Pressable>
              ))}
            </View>
            <View style={[styles.changeBox, cashShort ? styles.changeShort : cash !== null && change > 0 ? styles.changeGive : null]}>
              <Ionicons name="swap-horizontal" size={18} color={cashShort ? COLORS.accent : cash !== null && change > 0 ? COLORS.white : COLORS.slate500} />
              <Text style={[styles.changeLabel, cash !== null && change > 0 && !cashShort && { color: COLORS.white }, cashShort && { color: COLORS.accent }]}>{cashShort ? 'Cash is short by' : 'Change to give back'}</Text>
              <Text style={[styles.changeValue, cash !== null && change > 0 && !cashShort && { color: COLORS.white }, cashShort && { color: COLORS.accent }]}>{taka(Math.abs(cash === null ? 0 : change), 2)}</Text>
            </View>

            <Pressable onPress={toggleAuto} style={styles.autoRow} accessibilityRole="switch" accessibilityState={{ checked: autoPrint }}>
              <Ionicons name={autoPrint ? 'checkbox' : 'square-outline'} size={20} color={autoPrint ? COLORS.primary : COLORS.slate400} />
              <Text style={styles.autoText}>Print receipt after sale ({paper}mm POS printer)</Text>
            </Pressable>
          </Card>

          {error ? (
            <View style={styles.error}>
              <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
        </View>
      </KeyboardAwareScrollView>

      {/* sticky checkout */}
      <View style={[styles.checkout, SHADOW.float, { bottom: full ? 18 : 96 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.checkoutLabel}>Net payable</Text>
          <Text style={styles.checkoutTotal}>{taka(total, 2)}</Text>
        </View>
        <PrimaryButton title={autoPrint ? 'Complete & Print' : 'Complete sale'} icon={autoPrint ? 'print' : 'checkmark-circle'} onPress={complete} loading={saving} disabled={!lines.length} style={{ flex: 1.5, height: 50 }} />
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
              #{done?.invoiceNo} · {done?.customerName}
            </Text>
            <View style={styles.doneRow}>
              <Text style={styles.doneLabel}>Total</Text>
              <Text style={styles.doneValue}>{taka(done?.grandTotal, 2)}</Text>
            </View>
            <View style={styles.doneRow}>
              <Text style={styles.doneLabel}>Paid ({done?.paymentMethod || 'Cash'})</Text>
              <Text style={styles.doneValue}>{taka(done?.paidAmount, 2)}</Text>
            </View>
            {num(done?.dueAmount) > 0 && (
              <View style={styles.doneRow}>
                <Text style={[styles.doneLabel, { color: COLORS.accent }]}>Due</Text>
                <Text style={[styles.doneValue, { color: COLORS.accent }]}>{taka(done?.dueAmount, 2)}</Text>
              </View>
            )}
            {num(done?.pointsEarned) > 0 && (
              <View style={styles.doneRow}>
                <Text style={styles.doneLabel}>Points earned</Text>
                <Text style={styles.doneValue}>+{done.pointsEarned}</Text>
              </View>
            )}
            {num(done?.changeAmount) > 0 && (
              <View style={styles.doneChange}>
                <Text style={styles.doneChangeLabel}>Give back</Text>
                <Text style={styles.doneChangeValue}>{taka(done?.changeAmount, 2)}</Text>
              </View>
            )}
            <View style={styles.doneBtns}>
              <Pressable onPress={() => doPrint(done, false)} disabled={printing} style={[styles.doneBtn, printing && { opacity: 0.5 }]}>
                <Ionicons name="print-outline" size={18} color={COLORS.primaryDeep} />
                <Text style={styles.doneBtnText}>Print receipt</Text>
              </Pressable>
              <Pressable onPress={() => doPrint(done, true)} disabled={printing} style={[styles.doneBtn, printing && { opacity: 0.5 }]}>
                <Ionicons name="share-social-outline" size={18} color={COLORS.primaryDeep} />
                <Text style={styles.doneBtnText}>Share PDF</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => {
                const id = done?.id;
                setDone(null);
                reset();
                if (id) router.push(`/pharmacy/sale/${id}`);
              }}
              style={styles.doneLink}
            >
              <Text style={styles.link}>View memo</Text>
            </Pressable>
            <PrimaryButton
              title="New sale"
              icon="add"
              onPress={() => {
                setDone(null);
                reset();
              }}
              style={{ alignSelf: 'stretch', marginTop: 6 }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ToolBtn({ icon, label, onPress, on }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.tool, on && styles.toolOn, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={15} color={on ? COLORS.primaryDeep : COLORS.white} />
      <Text style={[styles.toolText, on && { color: COLORS.primaryDeep }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  tools: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 32, paddingHorizontal: 11, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  toolOn: { backgroundColor: COLORS.cream, borderColor: COLORS.cream },
  toolText: { color: COLORS.white, fontSize: 12, fontWeight: '800' },
  body: { paddingHorizontal: 16, marginTop: -4 },
  patient: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 16, backgroundColor: COLORS.primarySoft },
  patientAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  patientName: { fontSize: 14.5, fontWeight: '800', color: COLORS.primaryInk },
  patientMeta: { fontSize: 12, color: COLORS.slate600, marginTop: 1 },
  autoNote: { fontSize: 11.5, color: COLORS.amber, fontWeight: '700', marginTop: 8 },
  link: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  hits: { marginTop: 8, borderRadius: 14, borderWidth: 1, borderColor: COLORS.slate200, overflow: 'hidden' },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  hitName: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  hitMeta: { fontSize: 11.5, color: COLORS.slate500, marginTop: 1 },
  selectChip: { fontSize: 11.5, fontWeight: '800', color: COLORS.primaryDeep, backgroundColor: COLORS.primarySoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  noHit: { padding: 12, gap: 6, alignItems: 'flex-start' },
  small: { fontSize: 12, color: COLORS.slate500, marginTop: 6 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 15, paddingHorizontal: 14, backgroundColor: COLORS.slate50, borderWidth: 1.5, borderColor: COLORS.slate200 },
  searchInput: { flex: 1, fontSize: 14.5, color: COLORS.dark, height: '100%' },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  countPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9, backgroundColor: COLORS.primarySoft },
  countText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDeep },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  clearText: { fontSize: 12.5, fontWeight: '800', color: COLORS.accent },
  results: { marginTop: 10, borderRadius: 16, borderWidth: 1, borderColor: COLORS.slate200, overflow: 'hidden', backgroundColor: COLORS.white },
  result: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  resultName: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  resultMeta: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  resultTags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  stockTag: { fontSize: 10.5, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  stockOk: { backgroundColor: COLORS.primarySoft, color: COLORS.primaryDeep },
  stockLow: { backgroundColor: COLORS.amberSoft, color: COLORS.amber },
  stockOut: { backgroundColor: COLORS.accentSoft, color: COLORS.accent },
  resultPrice: { fontSize: 12, fontWeight: '800', color: COLORS.primaryDeep },
  addBtn: { paddingHorizontal: 10, height: 30, borderRadius: 10, backgroundColor: COLORS.primary, justifyContent: 'center' },
  addText: { color: COLORS.white, fontSize: 11.5, fontWeight: '800' },
  empty: { padding: 14, textAlign: 'center', color: COLORS.slate500, fontSize: 13 },
  notice: { flexDirection: 'row', gap: 6, alignItems: 'center', padding: 10, borderRadius: 12, backgroundColor: COLORS.amberSoft, marginTop: 10 },
  noticeText: { flex: 1, fontSize: 12.5, color: '#92400e', fontWeight: '600' },
  cartEmpty: { alignItems: 'center', paddingVertical: 24, gap: 2 },
  cartEmptyTitle: { fontSize: 13.5, color: COLORS.slate700, fontWeight: '800', marginTop: 6 },
  line: { paddingVertical: 12, gap: 9, marginTop: 4 },
  lineTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sl: { width: 24, height: 24, borderRadius: 7, backgroundColor: COLORS.slate100, alignItems: 'center', justifyContent: 'center' },
  slText: { fontSize: 11.5, fontWeight: '800', color: COLORS.slate700 },
  lineName: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  lineMeta: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  lineRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  unitSwitch: { flexDirection: 'row', backgroundColor: COLORS.slate100, borderRadius: 11, padding: 3 },
  unitBtn: { paddingHorizontal: 11, height: 28, borderRadius: 9, justifyContent: 'center' },
  unitOn: { backgroundColor: COLORS.primary },
  unitText: { fontSize: 11.5, fontWeight: '800', color: COLORS.slate600 },
  unitTextOn: { color: COLORS.white },
  rate: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700 },
  lineDisc: { flexDirection: 'row', alignItems: 'center', width: 124, height: 36, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.slate200, overflow: 'hidden' },
  lineDiscInput: { flex: 1, textAlign: 'right', paddingHorizontal: 8, fontSize: 13.5, fontWeight: '700', color: COLORS.dark, height: '100%' },
  lineDiscType: { width: 32, height: '100%', backgroundColor: COLORS.slate100, alignItems: 'center', justifyContent: 'center' },
  lineDiscTypeText: { fontSize: 13, fontWeight: '800', color: COLORS.slate700 },
  maxText: { fontSize: 10.5, color: COLORS.amber, fontWeight: '800', marginTop: 2 },
  netRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  netDisc: { fontSize: 11.5, color: COLORS.primary, fontWeight: '700' },
  netTotal: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  formRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  formLabel: { fontSize: 13, fontWeight: '700', color: COLORS.slate700 },
  discBox: { flexDirection: 'row', alignItems: 'center', width: 170, height: 44, borderRadius: 13, borderWidth: 1.5, borderColor: COLORS.slate200, overflow: 'hidden' },
  discInput: { flex: 1, textAlign: 'right', paddingHorizontal: 10, fontSize: 15, fontWeight: '700', color: COLORS.dark, height: '100%' },
  discType: { width: 44, height: '100%', backgroundColor: COLORS.slate100, alignItems: 'center', justifyContent: 'center' },
  discTypeText: { fontSize: 14, fontWeight: '800', color: COLORS.slate700 },
  limit: { fontSize: 11.5, color: COLORS.amber, fontWeight: '700', marginTop: 6, textAlign: 'right' },
  summary: { marginTop: 16, padding: 14, borderRadius: 18, backgroundColor: '#020617', gap: 4 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumLabel: { color: '#94a3b8', fontSize: 12.5 },
  sumValue: { color: '#cbd5e1', fontSize: 13, fontWeight: '700' },
  sumTotalRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  sumTotalLabel: { color: '#34d399', fontSize: 11.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  sumTotal: { color: '#6ee7b7', fontSize: 26, fontWeight: '800' },
  row2: { flexDirection: 'row', gap: 10 },
  quickRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  quick: { paddingHorizontal: 10, height: 30, borderRadius: 10, borderWidth: 1, borderColor: COLORS.slate200, backgroundColor: COLORS.white, justifyContent: 'center' },
  quickOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  quickDue: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  quickDark: { backgroundColor: COLORS.dark, borderColor: COLORS.dark },
  quickText: { fontSize: 12, fontWeight: '800', color: COLORS.slate600 },
  quickTextOn: { color: COLORS.white },
  changeBox: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: COLORS.slate100 },
  changeGive: { backgroundColor: COLORS.primary },
  changeShort: { backgroundColor: COLORS.accentSoft },
  changeLabel: { flex: 1, fontSize: 13.5, fontWeight: '700', color: COLORS.slate600 },
  changeValue: { fontSize: 18, fontWeight: '800', color: COLORS.dark },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  autoText: { fontSize: 12.5, color: COLORS.slate700, fontWeight: '600' },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: COLORS.accentSoft },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  checkout: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingLeft: 18, borderRadius: 28, backgroundColor: COLORS.white, borderWidth: 1, borderColor: 'rgba(0,138,61,0.1)' },
  checkoutLabel: { fontSize: 11.5, color: COLORS.slate500, fontWeight: '700' },
  checkoutTotal: { fontSize: 19, fontWeight: '800', color: COLORS.dark },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,30,15,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  modal: { width: '100%', maxWidth: 380, backgroundColor: COLORS.white, borderRadius: RADIUS.xl, padding: 22, alignItems: 'center' },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', marginTop: -50, borderWidth: 5, borderColor: COLORS.white },
  doneTitle: { fontSize: 20, fontWeight: '800', color: COLORS.dark, marginTop: 10 },
  doneSub: { fontSize: 12.5, color: COLORS.slate500, marginTop: 3, marginBottom: 12 },
  doneRow: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  doneLabel: { fontSize: 14, color: COLORS.slate600, fontWeight: '600' },
  doneValue: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  doneChange: { alignSelf: 'stretch', marginTop: 10, padding: 14, borderRadius: 18, backgroundColor: COLORS.primarySoft, alignItems: 'center' },
  doneChangeLabel: { fontSize: 12.5, fontWeight: '800', color: COLORS.primaryDeep, textTransform: 'uppercase', letterSpacing: 0.5 },
  doneChangeValue: { fontSize: 30, fontWeight: '800', color: COLORS.primaryDeep, marginTop: 2 },
  doneBtns: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 16 },
  doneBtn: { flex: 1, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: COLORS.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  doneBtnText: { fontSize: 13.5, fontWeight: '800', color: COLORS.primaryDeep },
  doneLink: { padding: 8, marginTop: 4 },
});
