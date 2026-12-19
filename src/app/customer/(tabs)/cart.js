import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useDispatch, useSelector } from 'react-redux';
import { PharmacyHeader, Field, Stepper, PrimaryButton } from '../../../components/pharmacy-ui';
import { Card, SectionTitle } from '../../../components/ui';
import { MedThumb } from '../../../components/order-ui';
import { useGetDeliveryQuoteMutation, useGetShopInfoQuery, usePlaceOrderMutation, useUploadPrescriptionMutation } from '../../../store/api/customerApi';
import { DeliveryLocationPicker } from '../../../components/delivery-location-picker';
import { cartCleared, removeFromCart, selectCartLines, selectCartTotal, setCartQty } from '../../../store/slices/cartSlice';
import { isPdf } from '../../../lib/config';
import { taka } from '../../../lib/format';
import { COLORS, RADIUS, SHADOW } from '../../../constants/theme';

/** Cart + checkout: delivery or pickup, address, note, prescription, cash on delivery */
export default function CartScreen() {
  const router = useRouter();
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const lines = useSelector(selectCartLines);
  const subtotal = useSelector(selectCartTotal);
  const { data: info, isLoading: infoLoading } = useGetShopInfoQuery(undefined, { refetchOnFocus: true });
  const [placeOrder, { isLoading: placing }] = usePlaceOrderMutation();
  const [upload, { isLoading: uploading }] = useUploadPrescriptionMutation();

  const [fulfillment, setFulfillment] = useState('delivery');
  const [address, setAddress] = useState(user?.address || '');
  const [note, setNote] = useState('');
  const [rx, setRx] = useState(null); // { url, name }
  const [error, setError] = useState('');
  // delivery location on the map + the charge the server worked out for it
  const [spot, setSpot] = useState(user?.location || null); // { lat, lng }
  const [mapOpen, setMapOpen] = useState(false);
  const [quote, setQuote] = useState(null); // { deliverable, charge, distanceKm, message }
  const [getQuote, { isLoading: quoting }] = useGetDeliveryQuoteMutation();
  const pricing = info?.deliveryPricing;
  const perKm = pricing?.mode === 'per_km';

  // follow what the pharmacy offers
  useEffect(() => {
    if (!info) return;
    if (fulfillment === 'delivery' && !info.deliveryEnabled && info.pickupEnabled) setFulfillment('pickup');
    if (fulfillment === 'pickup' && !info.pickupEnabled && info.deliveryEnabled) setFulfillment('delivery');
  }, [info, fulfillment]);
  useEffect(() => {
    if (!address && user?.address) setAddress(user.address);
  }, [user?.address]); // eslint-disable-line react-hooks/exhaustive-deps

  // ask the server for the charge whenever the pin moves
  useEffect(() => {
    if (!spot || fulfillment !== 'delivery' || !info?.deliveryEnabled) return;
    let alive = true;
    getQuote(spot)
      .unwrap()
      .then((q) => alive && setQuote(q))
      .catch((e) => alive && setQuote({ deliverable: false, charge: null, message: e?.message || 'Could not get the delivery charge.' }));
    return () => {
      alive = false;
    };
  }, [spot?.lat, spot?.lng, fulfillment, info?.deliveryEnabled, pricing?.mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const quoted = quote && quote.deliverable && quote.charge !== null && quote.charge !== undefined;
  const delivery = fulfillment === 'delivery' ? (quoted ? Number(quote.charge) : perKm ? 0 : Number(info?.deliveryCharge || 0)) : 0;
  const needsPin = fulfillment === 'delivery' && Boolean(pricing?.needsLocation);
  const outOfRange = fulfillment === 'delivery' && quote && !quote.deliverable && quote.distanceKm;
  const total = subtotal + delivery;

  const sendFile = async (asset) => {
    setError('');
    try {
      const res = await upload(asset).unwrap();
      setRx({ url: res.url, name: res.name || asset.fileName || asset.name || 'Prescription' });
    } catch (e) {
      setError(e?.message || 'Could not upload the prescription.');
    }
  };
  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return setError('Allow the camera to take a photo of the prescription.');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!r.canceled && r.assets?.[0]) sendFile(r.assets[0]);
  };
  const chooseFile = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
    if (!r.canceled && r.assets?.[0]) sendFile(r.assets[0]);
  };

  const submit = async () => {
    setError('');
    if (!lines.length) return;
    if (fulfillment === 'delivery' && address.trim().length < 5) return setError('Write your full delivery address.');
    if (needsPin && !spot) return setError('Set your delivery location on the map so we can work out the delivery charge.');
    if (outOfRange) return setError(quote.message || 'Home delivery does not reach this location. Choose pickup.');
    try {
      const res = await placeOrder({
        fulfillment,
        deliveryAddress: fulfillment === 'delivery' ? address.trim() : undefined,
        deliveryLat: fulfillment === 'delivery' && spot ? spot.lat : undefined,
        deliveryLng: fulfillment === 'delivery' && spot ? spot.lng : undefined,
        note: note.trim() || undefined,
        prescriptionUrl: rx?.url,
        items: lines.map((l) => ({ medicineId: l.medicineId, unitType: l.unitType, quantity: l.quantity })),
      }).unwrap();
      dispatch(cartCleared());
      setNote('');
      setRx(null);
      router.push({ pathname: '/customer/order/[id]', params: { id: res.data.id, placed: '1' } });
    } catch (e) {
      setError(e?.message || 'Could not place the order. Please try again.');
    }
  };

  if (!lines.length) {
    return (
      <View style={styles.root}>
        <PharmacyHeader height={150} subtitle="আপনার কার্ট" title="Cart" />
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="bag-handle-outline" size={38} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>Your cart is empty</Text>
          <Text style={styles.emptyText}>Find your medicines in the shop and add them here.</Text>
          <PrimaryButton title="Go to shop" icon="storefront" onPress={() => router.navigate('/customer')} style={{ alignSelf: 'stretch', marginTop: 16 }} />
        </View>
      </View>
    );
  }

  const closed = info && !info.ordersEnabled;

  return (
    <KeyboardAwareScrollView style={styles.root} contentContainerStyle={{ paddingBottom: 140 }} bottomOffset={120} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <PharmacyHeader height={150} subtitle="আপনার কার্ট" title={`Cart · ${lines.length} item${lines.length === 1 ? '' : 's'}`} />
      <View style={styles.body}>
        <Card style={SHADOW.card}>
          {lines.map((l, i) => (
            <View key={l.key} style={[styles.line, i > 0 && styles.lineBorder]}>
              <MedThumb uri={l.imageUrl} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.lineName} numberOfLines={1}>{l.name}</Text>
                <Text style={styles.lineSub}>
                  {taka(l.unitPrice, 2)} / {String(l.unitLabel || l.unitType).toLowerCase()}
                </Text>
                <View style={styles.lineBottom}>
                  <Stepper value={l.quantity} max={l.maxQty} onChange={(q) => dispatch(setCartQty({ key: l.key, quantity: q }))} />
                  <Text style={styles.lineTotal}>{taka(l.unitPrice * l.quantity, 2)}</Text>
                </View>
              </View>
              <Pressable onPress={() => dispatch(removeFromCart(l.key))} hitSlop={10} accessibilityLabel={`Remove ${l.name}`} style={styles.remove}>
                <Ionicons name="trash-outline" size={18} color={COLORS.accent} />
              </Pressable>
            </View>
          ))}
        </Card>

        <Card style={[SHADOW.card, { marginTop: 14 }]}>
          <SectionTitle icon="bicycle" title="How do you want it?" hint="ডেলিভারি না নিজে নেবেন?" />
          {infoLoading ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : (
            <View style={styles.ways}>
              {[
                {
                  key: 'delivery',
                  icon: 'bicycle',
                  title: 'Home delivery',
                  sub: perKm
                    ? `${taka(pricing.perKmRate)} / km${pricing.baseCharge ? ` · from ${taka(Math.max(pricing.baseCharge, pricing.minCharge))}` : ''}`
                    : info?.deliveryCharge
                      ? `Charge ${taka(info.deliveryCharge)}`
                      : 'Free delivery',
                  on: info?.deliveryEnabled,
                },
                { key: 'pickup', icon: 'storefront', title: 'Pickup', sub: 'From the counter', on: info?.pickupEnabled },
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
                    <Text style={styles.waySub}>{w.on ? w.sub : 'Not available'}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
          {fulfillment === 'delivery' ? (
            <Pressable onPress={() => setMapOpen(true)} style={[styles.mapBtn, spot && styles.mapBtnOn]} accessibilityRole="button">
              <Ionicons name={spot ? 'location' : 'map-outline'} size={20} color={COLORS.primary} />
              <View style={{ flex: 1 }}>
                <Text style={styles.mapBtnTitle}>{spot ? 'Delivery location set' : 'Set location on map'}</Text>
                <Text style={styles.mapBtnSub}>
                  {quoting
                    ? 'Working out the distance…'
                    : quote?.distanceKm !== null && quote?.distanceKm !== undefined
                      ? `${Number(quote.distanceKm).toFixed(1)} km away${quoted ? ` · delivery ${taka(quote.charge)}` : ''}`
                      : spot
                        ? 'Tap to change'
                        : needsPin
                          ? 'Needed to work out the delivery charge · ম্যাপে লোকেশন দিন'
                          : 'Helps the rider find you'}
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
              label="Delivery address"
              required
              icon="location-outline"
              value={address}
              onChangeText={setAddress}
              placeholder="House, road, area, thana"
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
          <Field label="Note for the pharmacy" icon="chatbubble-ellipses-outline" value={note} onChangeText={setNote} placeholder="Optional, e.g. call before coming" style={{ marginTop: 12 }} />
        </Card>

        <Card style={[SHADOW.card, { marginTop: 14 }]}>
          <SectionTitle icon="document-text" title="Prescription" hint="Optional · প্রেসক্রিপশন থাকলে দিন" tone={COLORS.secondary} />
          {rx ? (
            <View style={styles.rx}>
              {isPdf(rx.url) ? (
                <View style={styles.rxPdf}>
                  <Text style={styles.rxPdfText}>PDF</Text>
                </View>
              ) : (
                <Image source={{ uri: rx.url }} style={styles.rxImg} />
              )}
              <Text style={styles.rxName} numberOfLines={1}>{rx.name}</Text>
              <Pressable onPress={() => setRx(null)} hitSlop={10} accessibilityLabel="Remove prescription">
                <Ionicons name="close-circle" size={22} color={COLORS.slate400} />
              </Pressable>
            </View>
          ) : uploading ? (
            <View style={styles.rxLoading}>
              <ActivityIndicator color={COLORS.primary} />
              <Text style={styles.waySub}>Uploading…</Text>
            </View>
          ) : (
            <View style={styles.rxBtns}>
              <Pressable onPress={takePhoto} style={styles.rxBtn} accessibilityRole="button">
                <Ionicons name="camera-outline" size={18} color={COLORS.secondary} />
                <Text style={styles.rxBtnText}>Take photo</Text>
              </Pressable>
              <Pressable onPress={chooseFile} style={styles.rxBtn} accessibilityRole="button">
                <Ionicons name="images-outline" size={18} color={COLORS.secondary} />
                <Text style={styles.rxBtnText}>Choose file</Text>
              </Pressable>
            </View>
          )}
        </Card>

        <Card style={[SHADOW.card, { marginTop: 14 }]}>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Medicines</Text>
            <Text style={styles.sumValue}>{taka(subtotal, 2)}</Text>
          </View>
          {fulfillment === 'delivery' ? (
            <View style={styles.sumRow}>
              <Text style={styles.sumLabel}>
                Delivery charge
                {quoted && quote.distanceKm !== null && quote.distanceKm !== undefined ? ` · ${Number(quote.distanceKm).toFixed(1)} km` : ''}
              </Text>
              <Text style={styles.sumValue}>{perKm && !quoted ? 'Set location' : delivery ? taka(delivery, 2) : 'Free'}</Text>
            </View>
          ) : null}
          <View style={[styles.sumRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{taka(total, 2)}</Text>
          </View>
          <View style={styles.cod}>
            <Ionicons name="cash-outline" size={16} color={COLORS.primaryDeep} />
            <Text style={styles.codText}>Cash on {fulfillment === 'delivery' ? 'delivery' : 'pickup'} — pay when you get your medicines</Text>
          </View>
        </Card>

        {closed ? (
          <View style={styles.error}>
            <Ionicons name="moon" size={17} color={COLORS.amber} />
            <Text style={[styles.errorText, { color: '#92400e' }]}>{info.message || 'Online ordering is closed right now.'}</Text>
          </View>
        ) : null}
        {error ? (
          <View style={styles.error} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle" size={17} color={COLORS.accent} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <PrimaryButton
          title={`Place order · ${taka(total, 2)}`}
          icon="checkmark-circle"
          onPress={submit}
          loading={placing}
          disabled={closed || uploading || quoting || Boolean(outOfRange) || (needsPin && !spot)}
          style={{ marginTop: 16 }}
        />
        <Text style={styles.small}>Prices are checked again by the pharmacy when you order.</Text>
      </View>
      <DeliveryLocationPicker
        visible={mapOpen}
        initial={spot}
        onClose={() => setMapOpen(false)}
        onPick={(p) => {
          setMapOpen(false);
          setSpot({ lat: p.lat, lng: p.lng });
          // fill the address from the map if the customer hasn't written one
          if (p.address && address.trim().length < 5) setAddress(p.address);
        }}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  body: { paddingHorizontal: 18, marginTop: -6 },
  empty: { alignItems: 'center', paddingHorizontal: 34, paddingTop: 30, gap: 6 },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: COLORS.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '900', color: COLORS.dark },
  emptyText: { fontSize: 13, color: COLORS.slate500, textAlign: 'center' },
  line: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  lineBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  lineName: { fontSize: 14.5, fontWeight: '800', color: COLORS.dark },
  lineSub: { fontSize: 11.5, color: COLORS.slate500, marginTop: 1 },
  lineBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  lineTotal: { fontSize: 14.5, fontWeight: '900', color: COLORS.dark },
  remove: { paddingTop: 2 },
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
  rx: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rxImg: { width: 56, height: 56, borderRadius: 12, backgroundColor: COLORS.slate100 },
  rxPdf: { width: 56, height: 56, borderRadius: 12, backgroundColor: COLORS.secondarySoft, alignItems: 'center', justifyContent: 'center' },
  rxPdfText: { fontWeight: '900', color: COLORS.secondary },
  rxName: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.dark },
  rxLoading: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 },
  rxBtns: { flexDirection: 'row', gap: 10 },
  rxBtn: { flex: 1, height: 46, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.secondarySoft, backgroundColor: '#F5F9FD', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  rxBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.secondary },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  sumLabel: { fontSize: 13, color: COLORS.slate500 },
  sumValue: { fontSize: 13.5, fontWeight: '700', color: COLORS.dark },
  totalRow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200, marginTop: 6, paddingTop: 10 },
  totalLabel: { fontSize: 15, fontWeight: '900', color: COLORS.dark },
  totalValue: { fontSize: 20, fontWeight: '900', color: COLORS.primaryDeep },
  cod: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: COLORS.primarySoft },
  codText: { flex: 1, fontSize: 12, color: COLORS.primaryInk, fontWeight: '600' },
  error: { flexDirection: 'row', gap: 8, marginTop: 14, padding: 12, borderRadius: RADIUS.md, backgroundColor: COLORS.accentSoft },
  errorText: { flex: 1, color: '#9f1239', fontSize: 13, fontWeight: '600', lineHeight: 18 },
  small: { fontSize: 11.5, color: COLORS.slate400, textAlign: 'center', marginTop: 10 },
});
