import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSelector } from 'react-redux';
import { PharmacyHeader, Field, Stepper, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, SectionTitle } from '../../../components/ui';
import { useGetDeliveryQuoteMutation, useGetShopInfoQuery, usePlaceOrderMutation } from '../../../store/api/customerApi';
import { DeliveryLocationPicker } from '../../../components/delivery-location-picker';
import { preparePrescriptionFile, uploadPrescriptionFile } from '../../../lib/prescription-upload';
import { RX_UNITS } from '../../../lib/pharmacy';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

const MAX_PHOTOS = 5;
const MAX_ROWS = 30;
const draftKey = (id) => `netro_order_draft_${id || 'guest'}`;
let seq = 0;
const newKey = () => `${Date.now()}_${++seq}`;
const emptyRow = () => ({ key: newKey(), name: '', quantity: 1, unit: 'strip' });

/**
 * অর্ডার করুন: prescription photos (camera / gallery / PDF) and/or medicine names typed by hand.
 * The pharmacy checks it and sets the price; the customer agrees in the app or on the phone.
 * The form is kept as a draft on the phone until the order is sent.
 */
export default function NewOrderScreen() {
  const router = useRouter();
  const user = useSelector((s) => s.auth.user);
  const token = useSelector((s) => s.auth.token);
  const { data: info, isLoading: infoLoading } = useGetShopInfoQuery(undefined, { refetchOnFocus: true });
  const [placeOrder, { isLoading: placing }] = usePlaceOrderMutation();

  const [files, setFiles] = useState([]); // { key, localUri, kind, status: uploading|done|error, progress, publicId, error }
  const [rows, setRows] = useState([emptyRow()]);
  const [fulfillment, setFulfillment] = useState('delivery');
  const [address, setAddress] = useState(user?.address || '');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [spot, setSpot] = useState(user?.location || null);
  const [mapOpen, setMapOpen] = useState(false);
  const [quote, setQuote] = useState(null);
  const [getQuote, { isLoading: quoting }] = useGetDeliveryQuoteMutation();
  const [loaded, setLoaded] = useState(false);
  const uploads = useRef({}); // key -> abort
  const pricing = info?.deliveryPricing;
  const perKm = pricing?.mode === 'per_km';

  // ---- draft: load once, then save as the customer types
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(draftKey(user?.id))
      .then((raw) => {
        if (!alive || !raw) return;
        const d = JSON.parse(raw);
        if (Array.isArray(d.files)) setFiles(d.files.map((f) => (f.status === 'done' ? f : { ...f, status: 'error', error: 'আপলোড শেষ হয়নি' })));
        if (Array.isArray(d.rows) && d.rows.length) setRows(d.rows.map((r) => ({ ...emptyRow(), ...r, key: newKey() })));
        if (d.fulfillment) setFulfillment(d.fulfillment);
        if (d.address) setAddress(d.address);
        if (d.note) setNote(d.note);
        if (d.spot) setSpot(d.spot);
      })
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [user?.id]);
  useEffect(() => {
    if (!loaded) return undefined;
    const t = setTimeout(() => {
      const draft = { files: files.map(({ key, localUri, kind, status, publicId }) => ({ key, localUri, kind, status, publicId })), rows, fulfillment, address, note, spot };
      AsyncStorage.setItem(draftKey(user?.id), JSON.stringify(draft)).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [loaded, files, rows, fulfillment, address, note, spot, user?.id]);
  // "আবার অর্ডার" on a medicine that is running out: put it on the list ({ add, qty, at } - at makes every tap new)
  const { add, qty, at } = useLocalSearchParams();
  const added = useRef(null);
  useEffect(() => {
    if (!loaded || !add || added.current === at) return;
    added.current = at;
    const name = String(add).slice(0, 120);
    setRows((list) => {
      const kept = list.filter((r) => r.name.trim());
      if (kept.length >= MAX_ROWS || kept.some((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase())) return list;
      return [...kept, { ...emptyRow(), name, quantity: Math.max(1, Math.min(1000, Math.round(Number(qty)) || 1)), unit: 'piece' }];
    });
  }, [loaded, add, qty, at]);
  useEffect(() => () => Object.values(uploads.current).forEach((abort) => abort?.()), []);

  // ---- follow what the pharmacy offers
  useEffect(() => {
    if (!info) return;
    if (fulfillment === 'delivery' && !info.deliveryEnabled && info.pickupEnabled) setFulfillment('pickup');
    if (fulfillment === 'pickup' && !info.pickupEnabled && info.deliveryEnabled) setFulfillment('delivery');
  }, [info, fulfillment]);
  useEffect(() => {
    if (!address && user?.address) setAddress(user.address);
  }, [user?.address]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!spot || fulfillment !== 'delivery' || !info?.deliveryEnabled) return undefined;
    let alive = true;
    getQuote(spot)
      .unwrap()
      .then((q) => alive && setQuote(q))
      .catch((e) => alive && setQuote({ deliverable: false, charge: null, message: e?.message || 'ডেলিভারি চার্জ জানা যায়নি।' }));
    return () => {
      alive = false;
    };
  }, [spot?.lat, spot?.lng, fulfillment, info?.deliveryEnabled, pricing?.mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- photos
  const patchFile = useCallback((key, patch) => setFiles((list) => list.map((f) => (f.key === key ? { ...f, ...patch } : f))), []);
  const startUpload = useCallback(
    async (key, asset) => {
      patchFile(key, { status: 'uploading', progress: 0, error: null });
      try {
        const file = await preparePrescriptionFile(asset);
        patchFile(key, { localUri: file.uri, kind: file.kind });
        const job = uploadPrescriptionFile(file, token, (p) => patchFile(key, { progress: p }));
        uploads.current[key] = job.abort;
        const res = await job.promise;
        patchFile(key, { status: 'done', progress: 1, publicId: res.publicId, kind: res.kind || file.kind });
      } catch (e) {
        if (e?.message === 'aborted') return;
        patchFile(key, { status: 'error', error: e?.message || 'আপলোড হয়নি' });
      } finally {
        delete uploads.current[key];
      }
    },
    [patchFile, token]
  );
  const addAssets = (assets) => {
    setError('');
    const room = MAX_PHOTOS - files.length;
    if (room <= 0) return setError(`সর্বোচ্চ ${MAX_PHOTOS}টি ছবি দেওয়া যায়।`);
    const take = assets.slice(0, room);
    if (assets.length > room) setError(`সর্বোচ্চ ${MAX_PHOTOS}টি ছবি — বাকিগুলো নেওয়া হয়নি।`);
    const added = take.map((a) => ({
      key: newKey(),
      asset: a,
      localUri: a.uri,
      kind: a.mimeType === 'application/pdf' || /\.pdf$/i.test(a.name || '') ? 'pdf' : 'image',
      status: 'uploading',
      progress: 0,
    }));
    setFiles((list) => [...list, ...added]);
    added.forEach((f) => startUpload(f.key, f.asset));
  };
  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setError('প্রেসক্রিপশনের ছবি তুলতে ক্যামেরার অনুমতি দিন।');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    if (!r.canceled && r.assets?.length) addAssets(r.assets);
  };
  const fromGallery = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, MAX_PHOTOS - files.length),
      quality: 1,
    });
    if (!r.canceled && r.assets?.length) addAssets(r.assets);
  };
  const choosePdf = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf'], copyToCacheDirectory: true });
    if (!r.canceled && r.assets?.[0]) addAssets(r.assets);
  };
  const retry = (f) => startUpload(f.key, { uri: f.localUri, mimeType: f.kind === 'pdf' ? 'application/pdf' : 'image/jpeg', name: f.kind === 'pdf' ? 'prescription.pdf' : undefined });
  const removeFile = (key) => {
    uploads.current[key]?.();
    setFiles((list) => list.filter((f) => f.key !== key));
  };

  // ---- medicine rows
  const setRow = (key, patch) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows((list) => (list.length >= MAX_ROWS ? list : [...list, emptyRow()]));
  const removeRow = (key) => setRows((list) => (list.length <= 1 ? [emptyRow()] : list.filter((r) => r.key !== key)));

  const named = useMemo(() => rows.filter((r) => r.name.trim()), [rows]);
  const doneFiles = files.filter((f) => f.status === 'done');
  const busy = files.some((f) => f.status === 'uploading');
  const failed = files.some((f) => f.status === 'error');

  const quoted = quote && quote.deliverable && quote.charge !== null && quote.charge !== undefined;
  const delivery = fulfillment === 'delivery' ? (quoted ? Number(quote.charge) : perKm ? 0 : Number(info?.deliveryCharge || 0)) : 0;
  const needsPin = fulfillment === 'delivery' && Boolean(pricing?.needsLocation);
  const outOfRange = fulfillment === 'delivery' && quote && !quote.deliverable && quote.distanceKm;
  const closed = info && !info.ordersEnabled;
  const empty = !doneFiles.length && !named.length;

  const submit = async () => {
    setError('');
    if (empty) return setError('প্রেসক্রিপশনের ছবি দিন অথবা অন্তত একটি ওষুধের নাম লিখুন।');
    if (named.some((r) => r.name.trim().length < 2)) return setError('ওষুধের নাম ঠিকমতো লিখুন।');
    if (fulfillment === 'delivery' && address.trim().length < 5) return setError('পুরো ডেলিভারি ঠিকানা লিখুন।');
    if (needsPin && !spot) return setError('ডেলিভারি চার্জ জানতে ম্যাপে আপনার লোকেশন দিন।');
    if (outOfRange) return setError(quote.message || 'এই জায়গায় হোম ডেলিভারি যায় না। পিকআপ বেছে নিন।');
    try {
      const res = await placeOrder({
        prescriptionFiles: doneFiles.map((f) => f.publicId),
        requestedItems: named.map((r) => ({ name: r.name.trim(), quantity: r.quantity, unit: r.unit })),
        fulfillment,
        deliveryAddress: fulfillment === 'delivery' ? address.trim() : undefined,
        lat: fulfillment === 'delivery' && spot ? spot.lat : undefined,
        lng: fulfillment === 'delivery' && spot ? spot.lng : undefined,
        note: note.trim() || undefined,
      }).unwrap();
      await AsyncStorage.removeItem(draftKey(user?.id)).catch(() => {});
      setFiles([]);
      setRows([emptyRow()]);
      setNote('');
      router.push({ pathname: '/customer/order/[id]', params: { id: res.data.id, placed: '1' } });
    } catch (e) {
      setError(e?.code === 'APP_UPDATE_REQUIRED' ? 'অর্ডার করতে অ্যাপটি আপডেট করুন (Play Store থেকে)।' : e?.message || 'অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।');
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 140 }} bottomOffset={120} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <PharmacyHeader height={170} subtitle={info?.pharmacy?.name || 'Pharmacy'} logoUrl={info?.pharmacy?.logoUrl} title="অর্ডার করুন">
        <Text style={styles.headHint}>প্রেসক্রিপশনের ছবি দিন বা ওষুধের নাম লিখুন — ফার্মেসি দাম জানিয়ে দেবে</Text>
      </PharmacyHeader>
      <View style={styles.body}>
        {closed ? (
          <View style={[styles.error, { marginTop: 0, marginBottom: 14 }]}>
            <Ionicons name="moon" size={17} color={COLORS.amber} />
            <Text style={[styles.errorText, { color: '#92400e' }]}>{info.message || 'এখন অনলাইন অর্ডার বন্ধ আছে।'}</Text>
          </View>
        ) : null}

        {/* ---- prescription photos */}
        <Card style={SHADOW.card}>
          <SectionTitle icon="document-text" title="প্রেসক্রিপশন" hint={`ছবি বা PDF · সর্বোচ্চ ${MAX_PHOTOS}টি`} tone={COLORS.secondary} />
          {files.length ? (
            <View style={styles.photos}>
              {files.map((f) => (
                <View key={f.key} style={styles.photo}>
                  {f.kind === 'pdf' ? (
                    <View style={[StyleSheet.absoluteFill, styles.pdf]}>
                      <Ionicons name="document-text" size={26} color={COLORS.secondary} />
                      <Text style={styles.pdfText}>PDF</Text>
                    </View>
                  ) : f.localUri ? (
                    <Image source={{ uri: f.localUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  ) : null}
                  {f.status === 'uploading' ? (
                    <View style={styles.photoCover}>
                      <ActivityIndicator color={COLORS.white} />
                      <Text style={styles.photoPct}>{Math.round((f.progress || 0) * 100)}%</Text>
                      <View style={styles.bar}>
                        <View style={[styles.barFill, { width: `${Math.round((f.progress || 0) * 100)}%` }]} />
                      </View>
                    </View>
                  ) : f.status === 'error' ? (
                    <Pressable onPress={() => retry(f)} style={[styles.photoCover, { backgroundColor: 'rgba(159,18,57,0.72)' }]} accessibilityRole="button" accessibilityLabel="আবার আপলোড করুন">
                      <Ionicons name="refresh" size={22} color={COLORS.white} />
                      <Text style={styles.photoPct}>আবার চেষ্টা</Text>
                    </Pressable>
                  ) : (
                    <View style={styles.okTick}>
                      <Ionicons name="checkmark" size={12} color={COLORS.white} />
                    </View>
                  )}
                  <Pressable onPress={() => removeFile(f.key)} hitSlop={8} style={styles.photoX} accessibilityLabel="ছবি সরান">
                    <Ionicons name="close" size={14} color={COLORS.white} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
          {files.length < MAX_PHOTOS ? (
            <View style={styles.rxBtns}>
              <Pressable onPress={takePhoto} style={styles.rxBtn} accessibilityRole="button">
                <Ionicons name="camera-outline" size={18} color={COLORS.secondary} />
                <Text style={styles.rxBtnText}>ছবি তুলুন</Text>
              </Pressable>
              <Pressable onPress={fromGallery} style={styles.rxBtn} accessibilityRole="button">
                <Ionicons name="images-outline" size={18} color={COLORS.secondary} />
                <Text style={styles.rxBtnText}>গ্যালারি</Text>
              </Pressable>
              <Pressable onPress={choosePdf} style={[styles.rxBtn, { flex: 0.7 }]} accessibilityRole="button">
                <Ionicons name="document-outline" size={18} color={COLORS.secondary} />
                <Text style={styles.rxBtnText}>PDF</Text>
              </Pressable>
            </View>
          ) : null}
          <Text style={styles.small}>ছবি শুধু আপনি ও ফার্মেসি দেখতে পারবে।</Text>
        </Card>

        {/* ---- medicine names */}
        <Card style={[SHADOW.card, { marginTop: 14 }]}>
          <SectionTitle icon="medkit" title="ওষুধের নাম লিখুন" hint="প্রেসক্রিপশন না থাকলে বা আরও কিছু লাগলে" />
          {rows.map((r, i) => (
            <View key={r.key} style={[styles.row, i > 0 && styles.rowBorder]}>
              <View style={styles.rowTop}>
                <Text style={styles.rowNo}>{i + 1}</Text>
                <TextInput
                  value={r.name}
                  onChangeText={(t) => setRow(r.key, { name: t.slice(0, 120) })}
                  placeholder="ওষুধের নাম, যেমন Napa 500"
                  placeholderTextColor={COLORS.slate400}
                  style={styles.rowInput}
                  returnKeyType="next"
                  onSubmitEditing={i === rows.length - 1 && r.name.trim() ? addRow : undefined}
                  accessibilityLabel={`ওষুধ ${i + 1}`}
                />
                <Pressable onPress={() => removeRow(r.key)} hitSlop={10} accessibilityLabel="এই ওষুধ সরান">
                  <Ionicons name="trash-outline" size={18} color={COLORS.accent} />
                </Pressable>
              </View>
              <View style={styles.rowBottom}>
                <Stepper value={r.quantity} min={1} max={1000} onChange={(q) => setRow(r.key, { quantity: q })} />
                <View style={styles.units}>
                  {RX_UNITS.map((u) => {
                    const on = r.unit === u.key;
                    return (
                      <Pressable key={u.key} onPress={() => setRow(r.key, { unit: u.key })} style={[styles.unit, on && styles.unitOn]} accessibilityRole="radio" accessibilityState={{ selected: on }}>
                        <Text style={[styles.unitText, on && styles.unitTextOn]}>{u.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          ))}
          {rows.length < MAX_ROWS ? (
            <Pressable onPress={addRow} style={styles.addRow} accessibilityRole="button">
              <Ionicons name="add-circle" size={18} color={COLORS.primary} />
              <Text style={styles.addRowText}>আরেকটি ওষুধ যোগ করুন</Text>
            </Pressable>
          ) : null}
        </Card>

        {/* ---- delivery / pickup */}
        <Card style={[SHADOW.card, { marginTop: 14 }]}>
          <SectionTitle icon="bicycle" title="কীভাবে নেবেন?" hint="ডেলিভারি না নিজে নেবেন" />
          {infoLoading ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : (
            <View style={styles.ways}>
              {[
                {
                  key: 'delivery',
                  icon: 'bicycle',
                  title: 'হোম ডেলিভারি',
                  sub: perKm
                    ? `${taka(pricing.perKmRate)} / km${pricing.baseCharge ? ` · ${taka(Math.max(pricing.baseCharge, pricing.minCharge))} থেকে` : ''}`
                    : info?.deliveryCharge
                      ? `চার্জ ${taka(info.deliveryCharge)}`
                      : 'ফ্রি ডেলিভারি',
                  on: info?.deliveryEnabled,
                },
                { key: 'pickup', icon: 'storefront', title: 'নিজে নেব', sub: 'ফার্মেসির কাউন্টার থেকে', on: info?.pickupEnabled },
              ].map((w) => {
                const sel = fulfillment === w.key;
                return (
                  <Pressable
                    key={w.key}
                    disabled={!w.on}
                    onPress={() => setFulfillment(w.key)}
                    style={[styles.way, sel && styles.wayOn, !w.on && { opacity: 0.4 }]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: sel, disabled: !w.on }}
                  >
                    <Ionicons name={w.icon} size={22} color={sel ? COLORS.primary : COLORS.slate400} />
                    <Text style={styles.wayTitle}>{w.title}</Text>
                    <Text style={styles.waySub}>{w.on ? w.sub : 'এখন নেই'}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {fulfillment === 'delivery' ? (
            <Pressable onPress={() => setMapOpen(true)} style={[styles.mapBtn, spot && styles.mapBtnOn]} accessibilityRole="button">
              <Ionicons name={spot ? 'location' : 'map-outline'} size={20} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.mapBtnTitle}>{spot ? 'ডেলিভারি লোকেশন দেওয়া হয়েছে' : 'ম্যাপে লোকেশন দিন'}</Text>
                <Text style={styles.mapBtnSub}>
                  {quoting
                    ? 'দূরত্ব হিসাব হচ্ছে…'
                    : quote?.distanceKm !== null && quote?.distanceKm !== undefined
                      ? `${Number(quote.distanceKm).toFixed(1)} km দূরে${quoted ? ` · ডেলিভারি ${taka(quote.charge)}` : ''}`
                      : spot
                        ? 'বদলাতে চাপুন'
                        : needsPin
                          ? 'ডেলিভারি চার্জ জানতে লাগবে'
                          : 'রাইডার সহজে খুঁজে পাবে'}
                </Text>
              </View>
              {quoting ? <ActivityIndicator size="small" color={COLORS.primary} /> : <Ionicons name="chevron-forward" size={18} color={COLORS.slate400} />}
            </Pressable>
          ) : null}
          {outOfRange ? (
            <View style={[styles.error, { marginTop: 10 }]}>
              <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
              <Text style={styles.errorText}>{quote.message}</Text>
            </View>
          ) : null}
          {fulfillment === 'delivery' ? (
            <Field
              label="ডেলিভারি ঠিকানা"
              required
              icon="location-outline"
              value={address}
              onChangeText={setAddress}
              placeholder="বাসা, রোড, এলাকা, থানা"
              multiline
              style={{ marginTop: 14 }}
              inputStyle={{ paddingVertical: 10 }}
            />
          ) : info?.pharmacy ? (
            <View style={styles.pickupBox}>
              <Ionicons name="location" size={16} color={COLORS.primary} />
              <Text style={styles.pickupText}>
                {info.pharmacy.name}
                {info.pharmacy.address ? `\n${info.pharmacy.address}` : ''}
              </Text>
            </View>
          ) : null}
          <Field label="ফার্মেসির জন্য নোট" icon="chatbubble-ellipses-outline" value={note} onChangeText={(t) => setNote(t.slice(0, 500))} placeholder="ঐচ্ছিক, যেমন আসার আগে ফোন দিন" style={{ marginTop: 12 }} />
        </Card>

        <View style={styles.how}>
          <Ionicons name="information-circle" size={18} color={COLORS.primaryDeep} />
          <Text style={styles.howText}>
            ফার্মেসি দেখে দাম জানাবে{fulfillment === 'delivery' && delivery ? ` (ডেলিভারি চার্জ ${taka(delivery)} সহ)` : ''}। আপনি অ্যাপে "দাম ঠিক আছে" চাপলে বা ফোনে রাজি হলে
            অর্ডার কনফার্ম হবে। টাকা দেবেন ওষুধ হাতে পেয়ে।
          </Text>
        </View>

        {error ? (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <PrimaryButton
          title={busy ? 'ছবি আপলোড হচ্ছে…' : 'অর্ডার পাঠান'}
          icon="paper-plane"
          onPress={submit}
          loading={placing}
          disabled={closed || busy || failed || empty || quoting || Boolean(outOfRange) || (needsPin && !spot)}
          style={{ marginTop: 16 }}
        />
        {failed ? <Text style={styles.small}>যে ছবি আপলোড হয়নি সেটি আবার চেষ্টা করুন বা সরিয়ে দিন।</Text> : null}
        {empty && !busy ? <Text style={styles.small}>ছবি দিন অথবা অন্তত একটি ওষুধের নাম লিখুন।</Text> : null}
      </View>
      <DeliveryLocationPicker
        visible={mapOpen}
        initial={spot}
        onClose={() => setMapOpen(false)}
        onPick={(p) => {
          setMapOpen(false);
          setSpot({ lat: p.lat, lng: p.lng });
          if (p.address && address.trim().length < 5) setAddress(p.address);
        }}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  body: { paddingHorizontal: 18, marginTop: -6 },
  headHint: { color: 'rgba(255,255,255,0.88)', fontSize: 12.5, marginTop: 6, lineHeight: 18, fontWeight: '600' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  photo: { width: 92, height: 92, borderRadius: 14, overflow: 'hidden', backgroundColor: COLORS.slate100 },
  pdf: { alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.secondarySoft, gap: 2 },
  pdfText: { fontWeight: '900', color: COLORS.secondary, fontSize: 12 },
  photoCover: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,61,28,0.55)', alignItems: 'center', justifyContent: 'center', gap: 4 },
  photoPct: { color: COLORS.white, fontSize: 11.5, fontWeight: '800' },
  bar: { width: 64, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { height: 4, backgroundColor: COLORS.white },
  okTick: { position: 'absolute', left: 6, bottom: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  photoX: { position: 'absolute', top: 5, right: 5, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(17,24,39,0.65)', alignItems: 'center', justifyContent: 'center' },
  rxBtns: { flexDirection: 'row', gap: 8 },
  rxBtn: { flex: 1, height: 46, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.secondarySoft, backgroundColor: '#F5F9FD', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  rxBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.secondary },
  row: { paddingVertical: 10 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowNo: { width: 24, height: 24, borderRadius: 12, textAlign: 'center', lineHeight: 24, fontSize: 11.5, fontWeight: '900', color: COLORS.primaryDeep, backgroundColor: COLORS.primarySoft, overflow: 'hidden' },
  rowInput: { flex: 1, height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: COLORS.slate200, paddingHorizontal: 12, fontSize: 14.5, color: COLORS.dark, backgroundColor: COLORS.white },
  rowBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingLeft: 34, gap: 8 },
  units: { flexDirection: 'row', gap: 5 },
  unit: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: COLORS.slate100 },
  unitOn: { backgroundColor: COLORS.primary },
  unitText: { fontSize: 12.5, fontWeight: '800', color: COLORS.slate600 },
  unitTextOn: { color: COLORS.white },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 8, height: 44, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.primary },
  addRowText: { fontSize: 13.5, fontWeight: '800', color: COLORS.primary },
  ways: { flexDirection: 'row', gap: 10 },
  way: { flex: 1, padding: 12, borderRadius: 18, borderWidth: 1.5, borderColor: COLORS.slate200, gap: 3 },
  wayOn: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  wayTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark, marginTop: 4 },
  waySub: { fontSize: 11.5, color: COLORS.slate500 },
  mapBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.slate200, borderStyle: 'dashed' },
  mapBtnOn: { borderStyle: 'solid', borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  mapBtnTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark },
  mapBtnSub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 1 },
  pickupBox: { flexDirection: 'row', gap: 8, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: COLORS.slate50 },
  pickupText: { flex: 1, fontSize: 12.5, color: COLORS.slate700, lineHeight: 18, fontWeight: '600' },
  how: { flexDirection: 'row', gap: 8, marginTop: 14, padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.primarySoft },
  howText: { flex: 1, fontSize: 12.5, color: COLORS.primaryInk, lineHeight: 19, fontWeight: '600' },
  error: { flexDirection: 'row', gap: 8, marginTop: 14, padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.accentSoft },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, fontWeight: '600', lineHeight: 18 },
  small: { fontSize: 11.5, color: COLORS.slate400, textAlign: 'center', marginTop: 10 },
});
