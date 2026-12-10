import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { Field, NoAccess, PrimaryButton } from '../../components/pharmacy-ui';
import { Card, ChipRow, SectionTitle } from '../../components/ui';
import { useAddPharmacyMedicineMutation, useGetPharmacySuppliersQuery } from '../../store/api/pharmacyApi';
import { userPermissions } from '../../lib/pharmacy';
import { taka, num } from '../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../constants/theme';

const CATEGORIES = ['Tablet', 'Capsule', 'Syrup', 'Eye Drop', 'Injection', 'Ointment', 'Other'].map((c) => ({ key: c, label: c }));
// liquids and drops are sold one bottle at a time
const SINGLE_UNIT = { Syrup: 'Bottle', 'Eye Drop': 'Bottle', Injection: 'Vial', Ointment: 'Tube' };

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addMonths = (n) => {
  const d = new Date();
  d.setMonth(d.getMonth() + n);
  return ymd(d);
};
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime());
const clean = (t) => t.replace(/[^\d.]/g, '');

export default function AddMedicine() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user);
  const allowed = userPermissions(user).includes('stock_in');
  const [save, { isLoading }] = useAddPharmacyMedicineMutation();
  const { data: suppliers = [] } = useGetPharmacySuppliersQuery(undefined, { skip: !allowed });

  const [f, setF] = useState({
    name: '',
    generic: '',
    category: 'Tablet',
    boxQty: '1',
    perBox: '10',
    perStrip: '10',
    buyPerBox: '',
    sellPiece: '',
    sellStrip: '',
    expiryDate: '',
    batchNo: '',
    rack: '',
    maxDiscount: '',
    supplierId: '',
    paid: '',
  });
  const set = (k) => (v) => setF((o) => ({ ...o, [k]: v }));
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  const single = SINGLE_UNIT[f.category];
  const perStrip = single ? 1 : Math.max(1, num(f.perStrip));
  const perBox = Math.max(1, num(f.perBox));
  const boxes = Math.max(0, num(f.boxQty));
  const totalPieces = boxes * perBox * perStrip;
  const stripPrice = f.sellStrip !== '' ? num(f.sellStrip) : num(f.sellPiece) * perStrip;
  const bill = boxes * num(f.buyPerBox);
  const profitPerPiece = num(f.sellPiece) - (perBox * perStrip > 0 ? num(f.buyPerBox) / (perBox * perStrip) : 0);

  const supplierOptions = useMemo(
    () => [{ key: '', label: 'No supplier' }, ...suppliers.map((s) => ({ key: s.id, label: s.companyName }))],
    [suppliers]
  );

  const submit = async () => {
    setError('');
    if (!f.name.trim()) return setError('Write the medicine name.');
    if (!f.generic.trim()) return setError('Write the generic name.');
    if (!(num(f.sellPiece) > 0)) return setError('Write the selling price per piece.');
    if (!isDate(f.expiryDate)) return setError('Choose the expiry date (YYYY-MM-DD).');
    if (boxes <= 0) return setError('How many boxes did you get?');
    try {
      const res = await save({
        name: f.name.trim(),
        generic: f.generic.trim(),
        category: f.category,
        boxQty: boxes,
        quantityPerBox: perBox,
        quantityPerStrip: perStrip,
        mainPackaging: 'Box',
        subPackaging: single || 'Strip',
        smallestUnit: single || f.category,
        totalPieces,
        unitSellingPrice: num(f.sellPiece).toFixed(2),
        stripSellingPrice: stripPrice.toFixed(2),
        purchasePricePerBox: num(f.buyPerBox).toFixed(2),
        totalPurchaseAmount: bill.toFixed(2),
        expiryDate: f.expiryDate,
        batchNo: f.batchNo.trim() || undefined,
        rackLocation: f.rack.trim() || undefined,
        maxDiscountPercent: f.maxDiscount === '' ? undefined : num(f.maxDiscount),
        supplierId: f.supplierId || undefined,
        paidAmount: f.supplierId ? num(f.paid) : undefined,
        paymentMethod: 'Cash',
        purchaseDate: ymd(new Date()),
      }).unwrap();
      setSaved(res.data);
    } catch (e) {
      setError(e?.message || 'Could not save the medicine.');
    }
  };

  if (!allowed) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <TopBar onBack={() => router.back()} />
        <NoAccess page="Add medicine" />
      </View>
    );
  }

  if (saved) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <View style={[styles.doneCard, SHADOW.float]}>
          <View style={styles.doneIcon}>
            <Ionicons name="checkmark" size={32} color={COLORS.white} />
          </View>
          <Text style={styles.doneTitle}>{saved.name} added</Text>
          <Text style={styles.doneSub}>
            {num(saved.totalPieces)} pcs in stock · sells at {taka(saved.unitSellingPrice, 2)} / piece
          </Text>
          <PrimaryButton
            title="Add another"
            icon="add"
            onPress={() => {
              setSaved(null);
              setF((o) => ({ ...o, name: '', generic: '', batchNo: '', sellPiece: '', sellStrip: '', buyPerBox: '', paid: '' }));
            }}
            style={{ alignSelf: 'stretch', marginTop: 18 }}
          />
          <Pressable onPress={() => router.back()} style={styles.doneLink}>
            <Text style={styles.doneLinkText}>Back to stock</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={{ paddingTop: insets.top + 10 }}>
        <TopBar onBack={() => router.back()} />
      </View>
      <KeyboardAwareScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" bottomOffset={90} showsVerticalScrollIndicator={false}>
        <Card>
          <SectionTitle icon="medkit-outline" title="Medicine" />
          <Field label="Medicine name" required placeholder="e.g. Napa Extra" value={f.name} onChangeText={set('name')} />
          <Field label="Generic name" required placeholder="e.g. Paracetamol 500mg" value={f.generic} onChangeText={set('generic')} style={styles.gap} />
          <Text style={[styles.label, styles.gap]}>Type</Text>
          <ChipRow options={CATEGORIES} value={f.category} onChange={set('category')} />
        </Card>

        <Card style={styles.cardGap}>
          <SectionTitle icon="cube-outline" title="How much did you get?" tone={COLORS.secondary} />
          <View style={styles.row}>
            <Field label="Boxes" required keyboardType="number-pad" value={f.boxQty} onChangeText={(t) => set('boxQty')(t.replace(/\D/g, ''))} style={styles.flex} />
            <Field
              label={single ? `${single}s per box` : 'Strips per box'}
              keyboardType="number-pad"
              value={f.perBox}
              onChangeText={(t) => set('perBox')(t.replace(/\D/g, ''))}
              style={styles.flex}
            />
            {!single && <Field label="Pcs per strip" keyboardType="number-pad" value={f.perStrip} onChangeText={(t) => set('perStrip')(t.replace(/\D/g, ''))} style={styles.flex} />}
          </View>
          <View style={styles.sumLine}>
            <Ionicons name="layers-outline" size={15} color={COLORS.primary} />
            <Text style={styles.sumText}>
              Stock: <Text style={styles.sumStrong}>{totalPieces.toLocaleString()} {single ? `${single.toLowerCase()}s` : 'pieces'}</Text>
            </Text>
          </View>
        </Card>

        <Card style={styles.cardGap}>
          <SectionTitle icon="pricetag-outline" title="Price" tone={COLORS.amber} />
          <Field label="Buying price per box" placeholder="0.00" keyboardType="decimal-pad" value={f.buyPerBox} onChangeText={(t) => set('buyPerBox')(clean(t))} />
          <View style={[styles.row, styles.gap]}>
            <Field
              label={single ? `Selling price per ${single.toLowerCase()}` : 'Selling price per piece'}
              required
              placeholder="0.00"
              keyboardType="decimal-pad"
              value={f.sellPiece}
              onChangeText={(t) => set('sellPiece')(clean(t))}
              style={styles.flex}
            />
            {!single && (
              <Field
                label="Per strip"
                placeholder={(num(f.sellPiece) * perStrip).toFixed(2)}
                keyboardType="decimal-pad"
                value={f.sellStrip}
                onChangeText={(t) => set('sellStrip')(clean(t))}
                style={styles.flex}
              />
            )}
          </View>
          <Field label="Max discount % (optional)" placeholder="No limit" keyboardType="decimal-pad" value={f.maxDiscount} onChangeText={(t) => set('maxDiscount')(clean(t))} style={styles.gap} />
          {num(f.buyPerBox) > 0 && num(f.sellPiece) > 0 && (
            <View style={[styles.sumLine, profitPerPiece < 0 && { backgroundColor: COLORS.accentSoft }]}>
              <Ionicons name={profitPerPiece < 0 ? 'trending-down' : 'trending-up'} size={15} color={profitPerPiece < 0 ? COLORS.accent : COLORS.primary} />
              <Text style={styles.sumText}>
                Bill {taka(bill, 2)} · {profitPerPiece < 0 ? 'loss' : 'profit'} <Text style={styles.sumStrong}>{taka(Math.abs(profitPerPiece), 2)}</Text> per piece
              </Text>
            </View>
          )}
        </Card>

        <Card style={styles.cardGap}>
          <SectionTitle icon="calendar-outline" title="Expiry & batch" tone={COLORS.accent} />
          <Text style={styles.label}>
            Expiry date<Text style={{ color: COLORS.accent }}> *</Text>
          </Text>
          <ChipRow
            options={[
              { key: addMonths(6), label: '+6 months' },
              { key: addMonths(12), label: '+1 year' },
              { key: addMonths(24), label: '+2 years' },
              { key: addMonths(36), label: '+3 years' },
            ]}
            value={f.expiryDate}
            onChange={set('expiryDate')}
            tone={COLORS.accent}
          />
          <Field placeholder="YYYY-MM-DD" value={f.expiryDate} onChangeText={(t) => set('expiryDate')(t.replace(/[^\d-]/g, '').slice(0, 10))} keyboardType="numbers-and-punctuation" style={{ marginTop: 8 }} icon="calendar-outline" error={f.expiryDate.length === 10 && !isDate(f.expiryDate)} />
          <View style={[styles.row, styles.gap]}>
            <Field label="Batch no." placeholder="Auto" value={f.batchNo} onChangeText={set('batchNo')} style={styles.flex} />
            <Field label="Rack" placeholder="e.g. A-1" value={f.rack} onChangeText={set('rack')} style={styles.flex} />
          </View>
        </Card>

        {suppliers.length > 0 && (
          <Card style={styles.cardGap}>
            <SectionTitle icon="business-outline" title="Supplier (optional)" hint="Adds this purchase to the supplier's account" tone={COLORS.secondary} />
            <ChipRow options={supplierOptions} value={f.supplierId} onChange={set('supplierId')} tone={COLORS.secondary} />
            {f.supplierId ? (
              <Field
                label={`Paid to supplier now (bill ${taka(bill, 2)})`}
                placeholder="0.00"
                keyboardType="decimal-pad"
                value={f.paid}
                onChangeText={(t) => set('paid')(clean(t))}
                style={styles.gap}
                hint="The rest is kept as due to the supplier."
              />
            ) : null}
          </Card>
        )}

        {error ? (
          <View style={styles.error}>
            <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <PrimaryButton title="Save medicine" icon="checkmark-circle" onPress={submit} loading={isLoading} style={{ marginTop: 18 }} />
      </KeyboardAwareScrollView>
    </View>
  );
}

function TopBar({ onBack }) {
  return (
    <View style={styles.top}>
      <Pressable onPress={onBack} style={styles.back} hitSlop={8} accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={22} color={COLORS.dark} />
      </Pressable>
      <View>
        <Text style={styles.topTitle}>Add medicine</Text>
        <Text style={styles.topSub}>New stock for your pharmacy</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 6 },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  topTitle: { fontSize: 20, fontWeight: '800', color: COLORS.dark },
  topSub: { fontSize: 12.5, color: COLORS.slate500 },
  cardGap: { marginTop: 14 },
  gap: { marginTop: 12 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700, marginBottom: 6 },
  sumLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: COLORS.primarySoft },
  sumText: { flex: 1, fontSize: 12.5, color: COLORS.slate700 },
  sumStrong: { fontWeight: '800', color: COLORS.dark },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: COLORS.accentSoft },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  doneCard: { width: '100%', maxWidth: 380, backgroundColor: COLORS.white, borderRadius: RADIUS.xl, padding: 24, alignItems: 'center' },
  doneIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 19, fontWeight: '800', color: COLORS.dark, marginTop: 12, textAlign: 'center' },
  doneSub: { fontSize: 13, color: COLORS.slate500, marginTop: 4, textAlign: 'center' },
  doneLink: { marginTop: 12, padding: 6 },
  doneLinkText: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
});
