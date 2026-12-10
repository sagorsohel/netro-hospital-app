import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { Field, NoAccess, PrimaryButton } from '../../components/pharmacy-ui';
import { PickerField } from '../../components/picker-sheet';
import { ChipRow } from '../../components/ui';
import {
  useAddPharmacyMedicineMutation,
  useGetPharmacySuppliersQuery,
  useGetPackingSystemsQuery,
  useGetCatalogListQuery,
  useAddCatalogItemMutation,
  useGetNextSkuQuery,
  useUploadPharmacyFileMutation,
} from '../../store/api/pharmacyApi';
import { userPermissions } from '../../lib/pharmacy';
import { ean13Svg, isValidEan13 } from '../../lib/ean13';
import { COLORS, RADIUS, SHADOW } from '../../constants/theme';

// ---------- helpers (same rules as the pharmacy website) ----------
const localYmd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => localYmd(new Date());
const inMonths = (m) => {
  const d = new Date();
  d.setMonth(d.getMonth() + m);
  return localYmd(d);
};
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime());
const daysUntil = (ymd) => Math.ceil((new Date(`${ymd}T00:00:00`).getTime() - new Date(`${today()}T00:00:00`).getTime()) / 86400000);
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};
const int = (v, min = 0) => Math.max(min, parseInt(String(v).replace(/\D/g, ''), 10) || 0);
const tk = (n) => `৳${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const decimal = (t) => t.replace(/[^\d.]/g, '');
const CUSTOM = '__custom__';
const NONE = '__none__';
const PAY = ['Cash', 'bKash', 'Nagad', 'Bank Transfer', 'Cheque'].map((m) => ({ key: m, label: m }));

/** file picked on phone or web -> what FormData needs */
const toUploadFile = (a, fallbackName, fallbackType) =>
  a.file || { uri: a.uri, name: a.fileName || a.name || fallbackName, type: a.mimeType || fallbackType };

export default function AddMedicine() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const user = useSelector((s) => s.auth.user);
  const allowed = userPermissions(user).includes('stock_in');

  // Everything below comes from Product Settings / Suppliers
  const skip = { skip: !allowed };
  const { data: presets = [] } = useGetPackingSystemsQuery(undefined, skip);
  const { data: suppliers = [] } = useGetPharmacySuppliersQuery(undefined, skip);
  const { data: categories = [] } = useGetCatalogListQuery({ kind: 'categories', limit: 100 }, skip);
  const { data: generics = [] } = useGetCatalogListQuery({ kind: 'generics', limit: 300 }, skip);
  const { data: racks = [] } = useGetCatalogListQuery({ kind: 'racks', limit: 100 }, skip);
  const { data: dosageRules = [] } = useGetCatalogListQuery({ kind: 'dosage-rules', limit: 100 }, skip);
  const { data: autoSku = '', refetch: refetchSku, isFetching: skuLoading } = useGetNextSkuQuery(undefined, skip);
  const [addCatalog] = useAddCatalogItemMutation();
  const [createMedicine, { isLoading: saving }] = useAddPharmacyMedicineMutation();
  const [upload] = useUploadPharmacyFileMutation();

  // 1. Medicine
  const [name, setName] = useState('');
  const [generic, setGeneric] = useState('');
  const [category, setCategory] = useState('');
  const [rackLocation, setRackLocation] = useState('');
  const [skuMode, setSkuMode] = useState('auto');
  const [scannedSku, setScannedSku] = useState('');

  // 2. Packaging & quantity
  const [presetId, setPresetId] = useState('');
  const [cartonUnit, setCartonUnit] = useState('Carton');
  const [mainPackaging, setMainPackaging] = useState('Box');
  const [subPackaging, setSubPackaging] = useState('Strip');
  const [smallestUnit, setSmallestUnit] = useState('Tablet');
  const [boxesPerCarton, setBoxesPerCarton] = useState('1');
  const [perBoxT, setPerBoxT] = useState('10');
  const [perStripT, setPerStripT] = useState('10');
  const [cartonsT, setCartonsT] = useState('0');
  const [looseT, setLooseT] = useState('1');

  // 3. Prices
  const [buyPerBox, setBuyPerBox] = useState('');
  const [sellUnit, setSellUnit] = useState('');
  const [sellStrip, setSellStrip] = useState('');
  const [sellBox, setSellBox] = useState('');
  const [batchNo, setBatchNo] = useState(`B-${Date.now().toString().slice(-6)}`);
  const [expiryDate, setExpiryDate] = useState('');
  const [minAlert, setMinAlert] = useState('100');
  const [maxDiscount, setMaxDiscount] = useState('');

  // 4. Dosage rule
  const [dosageRuleId, setDosageRuleId] = useState('');
  const [dosageNote, setDosageNote] = useState('');

  // 5. Supplier & payment
  const [supplierId, setSupplierId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today());
  const [totalBill, setTotalBill] = useState('');
  const [totalTouched, setTotalTouched] = useState(false);
  const [paid, setPaid] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [purchaseNote, setPurchaseNote] = useState('');

  // 6. Photo & documents
  const [imageUrl, setImageUrl] = useState('');
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(0);
  const [fileError, setFileError] = useState('');

  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  // ---------- derived ----------
  const bpc = int(boxesPerCarton, 1);
  const perBox = int(perBoxT, 1);
  const perStrip = int(perStripT, 1);
  const cartons = int(cartonsT);
  const looseBoxes = int(looseT);
  const totalBoxes = cartons * bpc + looseBoxes;
  const unitsPerBox = perBox * perStrip;
  const totalUnits = totalBoxes * unitsPerBox;
  const hasStripLevel = perStrip > 1;
  const unitLabel = smallestUnit || 'Unit';

  const buyBox = num(buyPerBox);
  const buyUnit = unitsPerBox > 0 ? buyBox / unitsPerBox : 0;
  const sellBoxNum = num(sellBox);
  const marginBox = sellBoxNum - buyBox;
  const marginPct = buyBox > 0 ? (marginBox / buyBox) * 100 : 0;
  const maxDiscNum = maxDiscount === '' ? null : num(maxDiscount);
  const lowestBoxPrice = maxDiscNum === null ? null : sellBoxNum * (1 - maxDiscNum / 100);
  const discountBelowCost = lowestBoxPrice !== null && buyBox > 0 && sellBoxNum > 0 && lowestBoxPrice < buyBox;

  const autoTotal = Number((totalBoxes * buyBox).toFixed(2));
  const bill = totalTouched ? num(totalBill) : autoTotal;
  const paidNum = Math.min(bill, Math.max(0, num(paid)));
  const due = Math.max(0, Number((bill - paidNum).toFixed(2)));

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);
  const selectedRule = dosageRules.find((r) => r.id === dosageRuleId);
  const skuForPreview = skuMode === 'auto' ? autoSku : scannedSku.trim();
  const scannedValid = isValidEan13(scannedSku.trim());
  const barcodeSvg = useMemo(() => {
    try {
      return skuForPreview && isValidEan13(skuForPreview) ? ean13Svg(skuForPreview, { moduleWidth: 2, height: 52, color: '#0f172a' }) : '';
    } catch {
      return '';
    }
  }, [skuForPreview]);

  // ---------- packing systems ----------
  const applyPreset = (p) => {
    setPresetId(p.id);
    setCartonUnit(p.cartonUnit || 'Carton');
    setMainPackaging(p.mainPackaging || 'Box');
    setSubPackaging(p.subPackaging || 'Strip');
    setSmallestUnit(p.smallestUnit || 'Tablet');
    setBoxesPerCarton(String(Math.max(1, Number(p.boxesPerCarton) || 1)));
    setPerBoxT(String(Math.max(1, Number(p.quantityPerBox) || 1)));
    setPerStripT(String(Math.max(1, Number(p.quantityPerStrip) || 1)));
  };
  useEffect(() => {
    if (!presetId && presets.length) applyPreset(presets.find((p) => p.isDefault) || presets[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presets.length]);
  useEffect(() => {
    if (!category && categories.length) setCategory(categories[0].name);
  }, [categories, category]);
  const chooseCategory = (c) => {
    setCategory(c);
    const match = presets.find((p) => (p.packingType || '').toLowerCase() === String(c).toLowerCase());
    if (match) applyPreset(match);
  };

  // keep the three selling prices in step (unit -> strip -> box)
  const fromUnit = (v) => {
    setSellUnit(v);
    const u = parseFloat(v);
    if (Number.isFinite(u)) {
      setSellStrip((u * perStrip).toFixed(2));
      setSellBox((u * unitsPerBox).toFixed(2));
    }
  };
  const fromStrip = (v) => {
    setSellStrip(v);
    const s = parseFloat(v);
    if (Number.isFinite(s) && perStrip > 0) {
      setSellUnit((s / perStrip).toFixed(2));
      setSellBox((s * perBox).toFixed(2));
    }
  };
  const fromBox = (v) => {
    setSellBox(v);
    const b = parseFloat(v);
    if (Number.isFinite(b) && unitsPerBox > 0) {
      setSellUnit((b / unitsPerBox).toFixed(2));
      setSellStrip((b / perBox).toFixed(2));
    }
  };
  useEffect(() => {
    if (sellUnit) fromUnit(sellUnit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perBox, perStrip]);

  // ---------- quick add to Product Settings ----------
  const addTo = (kind, extra = {}) => async (newName) => {
    const res = await addCatalog({ kind, body: { name: newName, ...extra } }).unwrap();
    return res?.data;
  };

  // ---------- photo & documents ----------
  const pickPhoto = async () => {
    setFileError('');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: true, aspect: [1, 1] });
    if (r.canceled || !r.assets?.length) return;
    setUploading((n) => n + 1);
    try {
      const res = await upload({ file: toUploadFile(r.assets[0], 'medicine.jpg', 'image/jpeg'), kind: 'image' }).unwrap();
      setImageUrl(res.data.url);
    } catch (e) {
      setFileError(e?.message || 'Photo upload failed.');
    } finally {
      setUploading((n) => n - 1);
    }
  };
  const pickDocs = async () => {
    setFileError('');
    const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    for (const a of r.assets) {
      setUploading((n) => n + 1);
      try {
        const res = await upload({ file: toUploadFile(a, 'document', 'application/octet-stream'), kind: 'document' }).unwrap();
        setDocuments((d) => [...d, res.data]);
      } catch (e) {
        setFileError(e?.message || `Could not upload ${a.name}.`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  // ---------- submit ----------
  const fail = (m) => {
    setError(m);
    scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };
  const submit = async () => {
    setError('');
    if (uploading > 0) return fail('Please wait — files are still uploading.');
    if (!name.trim()) return fail('Medicine (brand) name is required.');
    if (!generic.trim()) return fail('Generic name is required.');
    if (!category) return fail('Choose a category.');
    if (skuMode === 'scan' && !scannedValid) return fail('The box barcode must be a valid 13-digit EAN-13 code.');
    if (totalBoxes <= 0) return fail(`Enter how many ${mainPackaging.toLowerCase()}es you bought.`);
    if (num(sellUnit) <= 0) return fail('Enter the selling price.');
    if (!isDate(expiryDate)) return fail('Enter the expiry date (মেয়াদ শেষের তারিখ) printed on the box.');
    if (expiryDate < today()) return fail('This expiry date has already passed — check the date on the box.');
    if (buyBox <= 0 && bill <= 0) return fail('Enter the buying price (কেনা দাম) — without it profit cannot be worked out.');
    if (!supplierId) return fail('Choose the supplier you bought from (needed for the due ledger).');
    if (!isDate(purchaseDate)) return fail('Purchase date must be YYYY-MM-DD.');
    if (num(paid) > bill + 0.001) return fail('Paid amount cannot be more than the total bill.');
    if (maxDiscNum !== null && (maxDiscNum < 0 || maxDiscNum > 100)) return fail('Max discount must be between 0 and 100 %.');

    try {
      const res = await createMedicine({
        name: name.trim(),
        generic: generic.trim(),
        category,
        rackLocation: rackLocation || undefined,
        sku: skuMode === 'scan' ? scannedSku.trim() : undefined,
        packingSystemId: presetId || undefined,
        packingType: category,
        mainPackaging,
        subPackaging,
        smallestUnit,
        boxesPerCarton: bpc,
        quantityPerBox: perBox,
        quantityPerStrip: perStrip,
        cartonQty: totalBoxes,
        packetPerCarton: perBox,
        piecePerPacket: perStrip,
        totalPieces: totalUnits,
        purchasePricePerBox: (buyBox > 0 ? buyBox : totalBoxes > 0 ? bill / totalBoxes : 0).toFixed(2),
        unitSellingPrice: num(sellUnit).toFixed(2),
        stripSellingPrice: num(sellStrip).toFixed(2),
        boxSellingPrice: sellBoxNum.toFixed(2),
        batchNo: batchNo.trim(),
        expiryDate,
        minThresholdPieces: int(minAlert),
        maxDiscountPercent: maxDiscNum,
        imageUrl: imageUrl || null,
        documents,
        dosageRuleId: selectedRule?.id,
        dosageRule: selectedRule?.name,
        dosageInstruction: selectedRule?.instruction || undefined,
        dosageNote: dosageNote.trim() || undefined,
        supplierId,
        supplier: selectedSupplier?.companyName,
        totalPurchaseAmount: bill,
        paidAmount: paidNum,
        paymentMethod,
        purchaseDate,
        purchaseNotes: purchaseNote.trim() || undefined,
      }).unwrap();
      setSaved(res.data);
    } catch (e) {
      refetchSku();
      fail(e?.message || 'Could not save the medicine.');
    }
  };

  const resetForAnother = () => {
    setSaved(null);
    setName('');
    setGeneric('');
    setScannedSku('');
    setSkuMode('auto');
    setBuyPerBox('');
    setSellUnit('');
    setSellStrip('');
    setSellBox('');
    setExpiryDate('');
    setBatchNo(`B-${Date.now().toString().slice(-6)}`);
    setTotalBill('');
    setTotalTouched(false);
    setPaid('');
    setPurchaseNote('');
    setDosageRuleId('');
    setDosageNote('');
    setImageUrl('');
    setDocuments([]);
    refetchSku();
  };

  // ---------- screens ----------
  if (!allowed) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 10 }]}>
        <TopBar onBack={() => router.back()} />
        <NoAccess page="Add medicine" />
      </View>
    );
  }

  if (saved) {
    const sku = saved.sku;
    let svg = '';
    try {
      svg = sku && isValidEan13(sku) ? ean13Svg(sku, { moduleWidth: 2, height: 52 }) : '';
    } catch {
      svg = '';
    }
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <View style={[styles.doneCard, SHADOW.float]}>
          <View style={styles.doneIcon}>
            <Ionicons name="checkmark" size={32} color={COLORS.white} />
          </View>
          <Text style={styles.doneTitle}>{saved.name} added</Text>
          <Text style={styles.doneSub}>
            {Number(saved.totalPieces || 0).toLocaleString()} {unitLabel} in stock · sells at {tk(num(saved.unitSellingPrice))} / {unitLabel}
          </Text>
          {svg ? (
            <View style={styles.doneBarcode}>
              <SvgXml xml={svg} width="100%" height={70} />
            </View>
          ) : null}
          <PrimaryButton title="Add another" icon="add" onPress={resetForAnother} style={{ alignSelf: 'stretch', marginTop: 18 }} />
          <Pressable onPress={() => router.back()} style={styles.doneLink}>
            <Text style={styles.linkText}>Back to stock</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const presetOptions = [
    ...presets.map((p) => ({ key: p.id, label: `${p.name}${p.isDefault ? ' (default)' : ''}`, sub: `${p.boxesPerCarton || 1}×${p.quantityPerBox}×${p.quantityPerStrip}` })),
    { key: CUSTOM, label: 'Custom — type sizes myself' },
  ];

  return (
    <View style={styles.root}>
      <View style={{ paddingTop: insets.top + 10 }}>
        <TopBar onBack={() => router.back()} />
      </View>
      <KeyboardAwareScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" bottomOffset={90} showsVerticalScrollIndicator={false}>
        {error ? (
          <View style={styles.error}>
            <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* 1. Medicine */}
        <Section n={1} icon="medkit-outline" title="Medicine" subtitle="Name, generic, category and shelf">
          <Field label="Brand name" required placeholder="e.g. Napa Extra" value={name} onChangeText={setName} />
          <PickerField
            label="Generic name"
            required
            placeholder="Type or pick, e.g. Paracetamol 500mg"
            value={generic}
            onChange={setGeneric}
            options={generics.map((g) => ({ key: g.name, label: g.name, sub: g.therapeuticClass || undefined }))}
            onAdd={async (n) => (await addTo('generics')(n))?.name || n}
            addLabel="Add generic"
            allowFreeText
            style={styles.gap}
          />
          <PickerField
            label="Category"
            required
            placeholder={categories.length ? 'Choose category' : 'No categories — add one'}
            value={category}
            onChange={chooseCategory}
            options={categories.map((c) => ({ key: c.name, label: c.name }))}
            onAdd={async (n) => (await addTo('categories')(n))?.name || n}
            addLabel="Add category"
            style={styles.gap}
          />
          <PickerField
            label="Rack / shelf"
            placeholder="Not set"
            value={rackLocation || NONE}
            onChange={(v) => setRackLocation(v === NONE ? '' : v)}
            options={[{ key: NONE, label: 'Not set' }, ...racks.map((r) => ({ key: r.name, label: r.name, sub: r.zone || undefined }))]}
            onAdd={async (n) => (await addTo('racks')(n))?.name || n}
            addLabel="Add rack"
            style={styles.gap}
          />

          <View style={styles.skuBox}>
            <View style={styles.skuHead}>
              <View style={styles.rowCenter}>
                <Ionicons name="barcode-outline" size={16} color={COLORS.primary} />
                <Text style={styles.skuLabel}>SKU / Barcode (13 digits)</Text>
              </View>
            </View>
            <View style={styles.seg}>
              {[
                ['auto', 'Auto-generate'],
                ['scan', 'Use box barcode'],
              ].map(([k, l]) => (
                <Pressable key={k} onPress={() => setSkuMode(k)} style={[styles.segBtn, skuMode === k && styles.segOn]}>
                  <Text style={[styles.segText, skuMode === k && styles.segTextOn]}>{l}</Text>
                </Pressable>
              ))}
            </View>
            {skuMode === 'auto' ? (
              <View style={[styles.rowCenter, { marginTop: 10, flexWrap: 'wrap' }]}>
                <Text style={styles.skuCode}>{autoSku || '— — —'}</Text>
                <Pressable onPress={refetchSku} hitSlop={8} accessibilityLabel="New code">
                  {skuLoading ? <ActivityIndicator size="small" color={COLORS.primary} /> : <Ionicons name="refresh" size={17} color={COLORS.slate400} />}
                </Pressable>
                <Text style={styles.muted}>Unique code is locked in when you save.</Text>
              </View>
            ) : (
              <>
                <Field
                  icon="scan-outline"
                  placeholder="Type the 13-digit barcode on the box"
                  value={scannedSku}
                  onChangeText={(t) => setScannedSku(t.replace(/\D/g, '').slice(0, 13))}
                  keyboardType="number-pad"
                  style={{ marginTop: 10 }}
                  inputStyle={{ fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), letterSpacing: 2 }}
                />
                {scannedSku ? (
                  <Text style={[styles.check, { color: scannedValid ? COLORS.primary : COLORS.accent }]}>
                    {scannedValid ? '✓ Valid barcode' : scannedSku.length < 13 ? `${13 - scannedSku.length} digits left` : 'Check digit is wrong'}
                  </Text>
                ) : null}
              </>
            )}
          </View>
        </Section>

        {/* 2. Packaging */}
        <Section n={2} icon="cube-outline" title="Packaging & quantity bought" subtitle="Pick a packing system from Product Settings">
          <PickerField
            label="Packing system"
            value={presetId || CUSTOM}
            onChange={(v) => {
              const p = presets.find((x) => x.id === v);
              if (p) applyPreset(p);
              else setPresetId('');
            }}
            options={presetOptions}
            hint={presets.length ? 'Fills the pack sizes below — you can still change them.' : 'No packing systems yet — add one on the pharmacy website.'}
          />
          <View style={styles.greyBox}>
            <View style={styles.row3}>
              <Field label={`${mainPackaging}es per ${cartonUnit}`} keyboardType="number-pad" value={boxesPerCarton} onChangeText={(t) => (setBoxesPerCarton(t.replace(/\D/g, '')), setPresetId(''))} style={styles.flex} />
              <Field label={`${subPackaging}s per ${mainPackaging}`} keyboardType="number-pad" value={perBoxT} onChangeText={(t) => (setPerBoxT(t.replace(/\D/g, '')), setPresetId(''))} style={styles.flex} />
              <Field label={`${unitLabel}s per ${subPackaging}`} keyboardType="number-pad" value={perStripT} onChangeText={(t) => (setPerStripT(t.replace(/\D/g, '')), setPresetId(''))} style={styles.flex} />
            </View>
            <Text style={styles.explain}>
              1 {cartonUnit} = {bpc} {mainPackaging} · 1 {mainPackaging} = {perBox} {subPackaging}
              {hasStripLevel ? ` · 1 ${subPackaging} = ${perStrip} ${unitLabel}` : ''} → <Text style={styles.strong}>{unitsPerBox} {unitLabel} per {mainPackaging}</Text>
            </Text>
          </View>
          <View style={[styles.row3, { marginTop: 12 }]}>
            <Field label={`${cartonUnit}s bought`} keyboardType="number-pad" value={cartonsT} onChangeText={(t) => setCartonsT(t.replace(/\D/g, ''))} style={styles.flex} />
            <Field label={`+ loose ${mainPackaging}es`} keyboardType="number-pad" value={looseT} onChangeText={(t) => setLooseT(t.replace(/\D/g, ''))} style={styles.flex} />
          </View>
          <View style={styles.totalPill}>
            <Text style={styles.totalPillText}>
              {totalBoxes} {mainPackaging} = {totalUnits.toLocaleString()} {unitLabel}
            </Text>
          </View>
        </Section>

        {/* 3. Prices */}
        <Section n={3} icon="pricetag-outline" title="Buying & selling price" subtitle="Change any selling price — the others follow">
          <View style={styles.amberBox}>
            <Field label={`Buying price per ${mainPackaging} (কেনা দাম)`} placeholder="0.00" keyboardType="decimal-pad" value={buyPerBox} onChangeText={(t) => setBuyPerBox(decimal(t))} />
            <Text style={styles.amberNote}>
              = {tk(buyUnit)} per {unitLabel}
              {hasStripLevel ? ` · ${tk(buyUnit * perStrip)} per ${subPackaging}` : ''}
            </Text>
          </View>
          <View style={styles.greenBox}>
            <Text style={styles.boxTitle}>Selling price (বিক্রয় দাম)</Text>
            <View style={styles.row3}>
              <Field label={`per ${unitLabel}`} required placeholder="0.00" keyboardType="decimal-pad" value={sellUnit} onChangeText={(t) => fromUnit(decimal(t))} style={styles.flex} />
              {hasStripLevel ? <Field label={`per ${subPackaging}`} placeholder="0.00" keyboardType="decimal-pad" value={sellStrip} onChangeText={(t) => fromStrip(decimal(t))} style={styles.flex} /> : null}
              <Field label={`per ${mainPackaging}`} placeholder="0.00" keyboardType="decimal-pad" value={sellBox} onChangeText={(t) => fromBox(decimal(t))} style={styles.flex} />
            </View>
            {buyBox > 0 && sellBoxNum > 0 ? (
              <Text style={[styles.margin, { color: marginBox >= 0 ? COLORS.primaryDeep : COLORS.accent }]}>
                {marginBox >= 0 ? 'Profit' : 'Loss'} {tk(Math.abs(marginBox))} per {mainPackaging} ({marginPct.toFixed(1)}%)
              </Text>
            ) : null}
          </View>

          <View style={styles.plainBox}>
            <Field label="Max discount at sale (%)" placeholder="No limit" keyboardType="decimal-pad" value={maxDiscount} onChangeText={(t) => setMaxDiscount(decimal(t))} hint="Empty = no limit · 0 = no discount" />
            <View style={{ marginTop: 8 }}>
              <ChipRow options={['', '0', '5', '10', '15', '20'].map((v) => ({ key: v, label: v === '' ? 'No limit' : `${v}%` }))} value={maxDiscount} onChange={setMaxDiscount} />
            </View>
            {lowestBoxPrice !== null && sellBoxNum > 0 ? (
              <Text style={[styles.muted, { marginTop: 8, fontWeight: '700', color: discountBelowCost ? COLORS.accent : COLORS.slate500 }]}>
                POS can go down to {tk(lowestBoxPrice)} per {mainPackaging} ({tk(num(sellUnit) * (1 - (maxDiscNum || 0) / 100))} per {unitLabel})
                {discountBelowCost ? ' — below your buying price!' : ''}
              </Text>
            ) : null}
          </View>

          <View style={styles.amberBox}>
            <Field
              label="Expiry date (মেয়াদ শেষ)"
              required
              icon="calendar-outline"
              placeholder="YYYY-MM-DD"
              value={expiryDate}
              onChangeText={(t) => setExpiryDate(t.replace(/[^\d-]/g, '').slice(0, 10))}
              keyboardType="numbers-and-punctuation"
              hint="Copy the EXP date printed on the box"
              error={expiryDate.length === 10 && !isDate(expiryDate)}
            />
            <View style={{ marginTop: 8 }}>
              <ChipRow
                options={[
                  { key: inMonths(6), label: '+6 months' },
                  { key: inMonths(12), label: '+1 year' },
                  { key: inMonths(24), label: '+2 years' },
                  { key: inMonths(36), label: '+3 years' },
                ]}
                value={expiryDate}
                onChange={setExpiryDate}
                tone={COLORS.amber}
              />
            </View>
            {isDate(expiryDate) ? (
              <Text style={[styles.margin, { color: daysUntil(expiryDate) <= 90 ? COLORS.accent : COLORS.primaryDeep }]}>
                {daysUntil(expiryDate) < 0
                  ? 'Already expired!'
                  : daysUntil(expiryDate) <= 90
                  ? `Expires in ${daysUntil(expiryDate)} days — it will be highlighted in Medicine Stock.`
                  : `Good for ${daysUntil(expiryDate)} days (${Math.floor(daysUntil(expiryDate) / 30)} months).`}
              </Text>
            ) : null}
          </View>
          <View style={[styles.row3, { marginTop: 12 }]}>
            <Field label="Batch no." value={batchNo} onChangeText={setBatchNo} style={styles.flex} />
            <Field label={`Low-stock alert (${unitLabel}s)`} keyboardType="number-pad" value={minAlert} onChangeText={(t) => setMinAlert(t.replace(/\D/g, ''))} style={styles.flex} />
          </View>
        </Section>

        {/* 4. Dosage */}
        <Section n={4} icon="restaurant-outline" title="How to take (খাওয়ার নিয়ম)" subtitle="Optional — printed for the patient">
          <View style={styles.ruleWrap}>
            <Pressable onPress={() => setDosageRuleId('')} style={[styles.rule, !dosageRuleId && styles.ruleNone]}>
              <Text style={[styles.ruleName, !dosageRuleId && { color: COLORS.white }]}>None</Text>
            </Pressable>
            {dosageRules.map((r) => {
              const on = dosageRuleId === r.id;
              return (
                <Pressable key={r.id} onPress={() => setDosageRuleId(r.id)} style={[styles.rule, on && styles.ruleOn]}>
                  <Text style={[styles.ruleName, on && { color: COLORS.white }]}>{r.name}</Text>
                  {r.instruction ? <Text style={[styles.ruleSub, on && { color: 'rgba(255,255,255,0.85)' }]}>{r.instruction}</Text> : null}
                </Pressable>
              );
            })}
          </View>
          {dosageRules.length === 0 ? <Text style={[styles.muted, { marginTop: 8 }]}>No dosage rules yet — add them in Product Settings on the pharmacy website.</Text> : null}
          <Field label="Extra note (optional)" placeholder="e.g. ভরা পেটে খাবেন / Do not take with milk" value={dosageNote} onChangeText={setDosageNote} maxLength={500} style={styles.gap} />
        </Section>

        {/* 5. Supplier & payment */}
        <Section n={5} icon="car-outline" title="Supplier & payment" subtitle="Due is added to the supplier ledger automatically">
          <PickerField
            label="Supplier"
            required
            placeholder={suppliers.length ? 'Choose supplier…' : 'No suppliers — add one first'}
            value={supplierId}
            onChange={setSupplierId}
            options={suppliers.map((s) => ({ key: s.id, label: s.companyName, sub: Number(s.totalDue || 0) > 0 ? `Due ${tk(Number(s.totalDue))}` : s.phone || undefined }))}
          />
          <Field
            label="Purchase date"
            icon="calendar-outline"
            placeholder="YYYY-MM-DD"
            value={purchaseDate}
            onChangeText={(t) => setPurchaseDate(t.replace(/[^\d-]/g, '').slice(0, 10))}
            keyboardType="numbers-and-punctuation"
            style={styles.gap}
            hint={purchaseDate !== today() ? 'Tip: today is ' + today() : 'Today'}
          />
          <View style={[styles.row3, styles.gap]}>
            <View style={styles.flex}>
              <Field
                label="Total bill (৳)"
                placeholder="0.00"
                keyboardType="decimal-pad"
                value={totalTouched ? totalBill : autoTotal ? autoTotal.toFixed(2) : ''}
                onChangeText={(t) => {
                  setTotalTouched(true);
                  setTotalBill(decimal(t));
                }}
              />
              {totalTouched ? (
                <Pressable
                  onPress={() => {
                    setTotalTouched(false);
                    setTotalBill('');
                  }}
                >
                  <Text style={styles.linkSmall}>Use calculated {tk(autoTotal)}</Text>
                </Pressable>
              ) : (
                <Text style={styles.hint}>
                  {totalBoxes} {mainPackaging} × {tk(buyBox)}
                </Text>
              )}
            </View>
            <View style={styles.flex}>
              <Field label="Paid now (৳)" placeholder="0.00" keyboardType="decimal-pad" value={paid} onChangeText={(t) => setPaid(decimal(t))} />
              <View style={[styles.rowCenter, { gap: 12 }]}>
                <Pressable onPress={() => setPaid(bill.toFixed(2))}>
                  <Text style={styles.linkSmall}>Paid in full</Text>
                </Pressable>
                <Pressable onPress={() => setPaid('0')}>
                  <Text style={[styles.linkSmall, { color: COLORS.slate500 }]}>Nothing paid</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <Text style={[styles.fieldLabel, styles.gap]}>Payment method</Text>
          <ChipRow options={PAY} value={paymentMethod} onChange={setPaymentMethod} />
          <Field label="Voucher note (optional)" placeholder="Supplier invoice no., remarks…" value={purchaseNote} onChangeText={setPurchaseNote} style={styles.gap} />
          <View style={[styles.dueBox, due > 0 ? styles.dueBad : styles.dueOk]}>
            <Text style={styles.dueLabel} numberOfLines={1}>
              Due to {selectedSupplier?.companyName || 'supplier'} (বাকি)
            </Text>
            <Text style={[styles.dueValue, { color: due > 0 ? COLORS.accent : COLORS.primaryDeep }]}>{tk(due)}</Text>
          </View>
        </Section>

        {/* 6. Photo & documents */}
        <Section n={6} icon="attach-outline" title="Photo & documents" subtitle="Optional — product photo and any number of files">
          <View style={styles.rowCenter}>
            <Pressable onPress={pickPhoto} style={styles.photoBox} accessibilityLabel="Choose product photo">
              {imageUrl ? <Image source={{ uri: imageUrl }} style={styles.photo} /> : <Ionicons name="camera-outline" size={26} color={COLORS.slate400} />}
            </Pressable>
            <View style={{ flex: 1, gap: 6 }}>
              <Pressable onPress={pickPhoto} style={styles.fileBtn}>
                <Ionicons name="image-outline" size={16} color={COLORS.primaryDeep} />
                <Text style={styles.fileBtnText}>{imageUrl ? 'Change photo' : 'Add product photo'}</Text>
              </Pressable>
              {imageUrl ? (
                <Pressable onPress={() => setImageUrl('')}>
                  <Text style={[styles.linkSmall, { color: COLORS.accent }]}>Remove photo</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
          <Pressable onPress={pickDocs} style={[styles.fileBtn, { marginTop: 14, alignSelf: 'flex-start' }]}>
            <Ionicons name="document-attach-outline" size={16} color={COLORS.primaryDeep} />
            <Text style={styles.fileBtnText}>Add documents</Text>
          </Pressable>
          {documents.map((d, i) => (
            <View key={`${d.url}-${i}`} style={styles.docRow}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.secondary} />
              <Text style={styles.docName} numberOfLines={1}>
                {d.name}
              </Text>
              <Pressable onPress={() => setDocuments((list) => list.filter((_, j) => j !== i))} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={COLORS.slate400} />
              </Pressable>
            </View>
          ))}
          {uploading > 0 ? (
            <View style={[styles.rowCenter, { marginTop: 10 }]}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.muted}>Uploading…</Text>
            </View>
          ) : null}
          {fileError ? <Text style={[styles.check, { color: COLORS.accent }]}>{fileError}</Text> : null}
        </Section>

        {/* Summary */}
        <View style={[styles.summary, SHADOW.card]}>
          <View style={styles.rowCenter}>
            {imageUrl ? (
              <Image source={{ uri: imageUrl }} style={styles.sumIcon} />
            ) : (
              <View style={[styles.sumIcon, { backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name="clipboard-outline" size={20} color={COLORS.primary} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.sumName} numberOfLines={1}>
                {name || 'New medicine'}
              </Text>
              <Text style={styles.sumSub} numberOfLines={1}>
                {generic || 'Generic name'} · {category || 'Category'}
              </Text>
            </View>
          </View>
          <View style={styles.barcodeBox}>
            {barcodeSvg ? <SvgXml xml={barcodeSvg} width="100%" height={72} /> : <Text style={styles.muted}>{skuMode === 'scan' ? 'Type the box barcode' : 'Loading SKU…'}</Text>}
          </View>
          {[
            ['Stock in', `${totalBoxes} ${mainPackaging} · ${totalUnits.toLocaleString()} ${unitLabel}`],
            ['Buying cost', tk(bill)],
            ['Selling value', tk(sellBoxNum * totalBoxes)],
            ['Expected profit', tk(sellBoxNum * totalBoxes - bill)],
            ['Paid', tk(paidNum)],
          ].map(([k, v]) => (
            <View key={k} style={styles.sumRow}>
              <Text style={styles.sumKey}>{k}</Text>
              <Text style={styles.sumVal}>{v}</Text>
            </View>
          ))}
          <View style={[styles.sumRow, styles.sumDivider]}>
            <Text style={[styles.sumKey, { color: COLORS.dark, fontWeight: '800' }]}>Due</Text>
            <Text style={[styles.sumVal, { color: due > 0 ? COLORS.accent : COLORS.primaryDeep, fontWeight: '900' }]}>{tk(due)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={styles.sumKey}>Max discount</Text>
            <Text style={styles.sumValPlain}>{maxDiscNum === null ? 'No limit' : `${maxDiscNum}%`}</Text>
          </View>
          {selectedRule ? (
            <View style={styles.sumRow}>
              <Text style={styles.sumKey}>Dose</Text>
              <Text style={styles.sumValPlain}>{selectedRule.name}</Text>
            </View>
          ) : null}
          <PrimaryButton title={uploading > 0 ? 'Uploading files…' : 'Save medicine'} icon="save-outline" onPress={submit} loading={saving} disabled={uploading > 0} style={{ marginTop: 18 }} />
          <View style={[styles.rowCenter, { justifyContent: 'center', marginTop: 8 }]}>
            <Ionicons name="checkmark" size={13} color={COLORS.slate400} />
            <Text style={styles.muted}>Stock, SKU and supplier due are saved together</Text>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

function TopBar({ onBack }) {
  return (
    <View style={styles.top}>
      <Pressable onPress={onBack} style={styles.back} hitSlop={8} accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={20} color={COLORS.slate600} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={styles.topTitle}>Add Medicine</Text>
        <Text style={styles.topSub} numberOfLines={1}>
          নতুন ওষুধ যোগ করুন — lists come from Product Settings
        </Text>
      </View>
    </View>
  );
}

function Section({ n, icon, title, subtitle, children }) {
  return (
    <View style={[styles.section, SHADOW.card]}>
      <View style={styles.secHead}>
        <View style={styles.secIcon}>
          <Ionicons name={icon} size={19} color={COLORS.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.secTitle}>
            <Text style={{ color: COLORS.primary }}>{n}. </Text>
            {title}
          </Text>
          {subtitle ? <Text style={styles.secSub}>{subtitle}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 6 },
  back: { width: 44, height: 44, borderRadius: 16, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', ...SHADOW.card },
  topTitle: { fontSize: 21, fontWeight: '900', color: COLORS.dark },
  topSub: { fontSize: 12, color: COLORS.slate500 },
  section: { backgroundColor: COLORS.white, borderRadius: 26, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: COLORS.slate100 },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  secIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  secTitle: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  secSub: { fontSize: 11.5, color: COLORS.slate400, marginTop: 1 },
  gap: { marginTop: 14 },
  flex: { flex: 1 },
  row3: { flexDirection: 'row', gap: 10 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700, marginBottom: 6 },
  hint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 5 },
  muted: { fontSize: 11.5, color: COLORS.slate400 },
  strong: { fontWeight: '800', color: COLORS.dark },
  linkText: { fontSize: 14, fontWeight: '800', color: COLORS.primary },
  linkSmall: { fontSize: 12, fontWeight: '800', color: COLORS.primary, marginTop: 5 },
  skuBox: { marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: COLORS.slate200, padding: 14 },
  skuHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  skuLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate600 },
  seg: { flexDirection: 'row', backgroundColor: COLORS.slate100, borderRadius: 13, padding: 3 },
  segBtn: { flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: COLORS.white, ...SHADOW.card },
  segText: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate500 },
  segTextOn: { color: COLORS.primary },
  skuCode: { fontFamily: mono, fontSize: 16, fontWeight: '800', letterSpacing: 2, color: COLORS.dark },
  check: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  greyBox: { marginTop: 14, borderRadius: 18, backgroundColor: COLORS.slate50, borderWidth: 1, borderColor: COLORS.slate100, padding: 12 },
  explain: { fontSize: 11.5, color: COLORS.slate500, marginTop: 10, lineHeight: 17 },
  totalPill: { marginTop: 12, height: 44, borderRadius: 14, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center' },
  totalPillText: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  amberBox: { marginTop: 14, borderRadius: 18, borderWidth: 1, borderColor: '#fde68a', backgroundColor: '#fffbeb', padding: 12 },
  amberNote: { fontSize: 11.5, color: '#92400e', marginTop: 6 },
  greenBox: { marginTop: 12, borderRadius: 18, borderWidth: 1, borderColor: '#a7f3d0', backgroundColor: '#f0fdf4', padding: 12 },
  boxTitle: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate600, marginBottom: 8 },
  margin: { fontSize: 12, fontWeight: '700', marginTop: 8 },
  plainBox: { marginTop: 12, borderRadius: 18, borderWidth: 1, borderColor: COLORS.slate200, padding: 12 },
  ruleWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rule: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 13, borderWidth: 1, borderColor: COLORS.slate200, backgroundColor: COLORS.white, maxWidth: '100%' },
  ruleNone: { backgroundColor: COLORS.slate700, borderColor: COLORS.slate700 },
  ruleOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  ruleName: { fontSize: 12.5, fontWeight: '800', color: COLORS.dark, fontFamily: mono },
  ruleSub: { fontSize: 10.5, color: COLORS.slate400, marginTop: 1 },
  dueBox: { marginTop: 14, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderWidth: 1 },
  dueBad: { backgroundColor: '#fff1f2', borderColor: '#ffe4e6' },
  dueOk: { backgroundColor: '#ecfdf5', borderColor: '#d1fae5' },
  dueLabel: { flex: 1, fontSize: 12.5, fontWeight: '700', color: COLORS.slate600 },
  dueValue: { fontSize: 20, fontWeight: '900', fontFamily: mono },
  photoBox: { width: 84, height: 84, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.slate300, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: COLORS.slate50 },
  photo: { width: '100%', height: '100%' },
  fileBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 13, backgroundColor: COLORS.primarySoft, alignSelf: 'flex-start' },
  fileBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.primaryDeep },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: COLORS.slate50 },
  docName: { flex: 1, fontSize: 13, color: COLORS.dark, fontWeight: '600' },
  summary: { backgroundColor: COLORS.white, borderRadius: 26, padding: 18, borderWidth: 1, borderColor: COLORS.slate100 },
  sumIcon: { width: 44, height: 44, borderRadius: 16 },
  sumName: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  sumSub: { fontSize: 12, color: COLORS.slate400 },
  barcodeBox: { marginTop: 14, marginBottom: 8, minHeight: 96, borderRadius: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.slate200, alignItems: 'center', justifyContent: 'center', padding: 10 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5, gap: 10 },
  sumDivider: { borderTopWidth: 1, borderTopColor: COLORS.slate100, marginTop: 4, paddingTop: 9 },
  sumKey: { fontSize: 13, color: COLORS.slate500 },
  sumVal: { fontSize: 13, fontWeight: '700', color: COLORS.dark, fontFamily: mono, textAlign: 'right', flexShrink: 1 },
  sumValPlain: { fontSize: 13, fontWeight: '700', color: COLORS.dark },
  error: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginBottom: 14, padding: 12, borderRadius: 16, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: '#fecdd3' },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  doneCard: { width: '100%', maxWidth: 400, backgroundColor: COLORS.white, borderRadius: RADIUS.xl, padding: 24, alignItems: 'center' },
  doneIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 19, fontWeight: '800', color: COLORS.dark, marginTop: 12, textAlign: 'center' },
  doneSub: { fontSize: 13, color: COLORS.slate500, marginTop: 4, textAlign: 'center' },
  doneBarcode: { alignSelf: 'stretch', marginTop: 14, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.slate200, padding: 8 },
  doneLink: { marginTop: 12, padding: 6 },
});
