import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { CurvedHeader } from '../../components/curves';
import { DocThumb, ImageViewer } from '../../components/image-viewer';
import { fileUrl } from '../../lib/config';
import { Card, EmptyLine, ErrorState, InfoRow, LoadingState, ProgressBar, SectionTitle, StatusChip } from '../../components/ui';
import { useChangePasswordMutation, useGetMyShareholderQuery } from '../../store/api/shareholderApi';
import { logout } from '../../store/session';
import { addressLine, initials, num, percent, prettyDate, taka, titleCase } from '../../lib/format';

const ADDRESS_ROWS = [
  { k: 'house', label: 'House address', icon: 'home-outline' },
  { k: 'area', label: 'Area', icon: 'map-outline' },
  { k: 'postalCode', label: 'Postal code', icon: 'mail-open-outline' },
  { k: 'zilla', label: 'Zilla', icon: 'business-outline' },
  { k: 'division', label: 'Division', icon: 'flag-outline' },
];

/** One address block with every field on its own row */
function AddressCard({ title, icon, tone, value }) {
  const a = value && typeof value === 'object' ? value : {};
  return (
    <Card style={styles.block}>
      <SectionTitle icon={icon} title={title} tone={tone} />
      {ADDRESS_ROWS.map((r, i) => (
        <InfoRow key={r.k} icon={r.icon} label={r.label} value={a[r.k]} last={i === ADDRESS_ROWS.length - 1} />
      ))}
    </Card>
  );
}

/** One share certificate as a card: every column of the web table */
function ShareCard({ p, index }) {
  const ratio = num(p.totalAmount) > 0 ? num(p.paidAmount) / num(p.totalAmount) : 0;
  return (
    <View style={[styles.shareCard, index > 0 && { marginTop: 12 }]}>
      <View style={styles.shareHead}>
        <View style={styles.shareSl}>
          <Text style={styles.shareSlText}>{index + 1}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.shareLabel}>Share no</Text>
          <Text style={styles.shareNo} selectable>
            {p.shareNumber}
          </Text>
        </View>
        <StatusChip status={p.paymentStatus} />
      </View>
      <View style={styles.shareGrid}>
        {[
          { l: 'Package', v: p.planNameSnapshot || '—' },
          { l: 'Payment', v: titleCase(p.paymentType || '') || '—' },
          { l: 'Purchased', v: prettyDate(p.purchaseDate) },
          { l: 'Reference', v: p.referenceName || '—' },
          ...(num(p.quantity) > 1 ? [{ l: 'Quantity', v: String(p.quantity) }] : []),
          ...(p.transactionReference ? [{ l: 'Transaction', v: p.transactionReference }] : []),
        ].map((f) => (
          <View key={f.l} style={styles.shareField}>
            <Text style={styles.shareLabel}>{f.l}</Text>
            <Text style={styles.shareValue} numberOfLines={2}>
              {f.v}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.moneyRow}>
        <View style={styles.money}>
          <Text style={styles.shareLabel}>Total</Text>
          <Text style={styles.moneyValue}>{taka(p.totalAmount)}</Text>
        </View>
        <View style={[styles.money, { backgroundColor: COLORS.primarySoft }]}>
          <Text style={styles.shareLabel}>Paid</Text>
          <Text style={[styles.moneyValue, { color: COLORS.primaryDeep }]}>{taka(p.paidAmount)}</Text>
        </View>
        <View style={[styles.money, { backgroundColor: num(p.dueAmount) > 0 ? COLORS.amberSoft : COLORS.slate50 }]}>
          <Text style={styles.shareLabel}>Due</Text>
          <Text style={[styles.moneyValue, { color: num(p.dueAmount) > 0 ? COLORS.amber : COLORS.slate500 }]}>{taka(p.dueAmount)}</Text>
        </View>
      </View>
      <ProgressBar value={ratio} color={num(p.dueAmount) > 0 ? COLORS.amber : COLORS.primary} height={6} />
    </View>
  );
}
import { COLORS, SHADOW } from '../../constants/theme';

function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState(null);
  const [changePassword, { isLoading }] = useChangePasswordMutation();

  const save = async () => {
    setMsg(null);
    if (!current || !next) return setMsg({ ok: false, text: 'Fill in all the fields.' });
    if (next.length < 6) return setMsg({ ok: false, text: 'New password must be at least 6 characters.' });
    if (next !== confirm) return setMsg({ ok: false, text: 'The two new passwords do not match.' });
    try {
      await changePassword({ currentPassword: current, newPassword: next }).unwrap();
      setCurrent('');
      setNext('');
      setConfirm('');
      setMsg({ ok: true, text: 'Password changed. Use the new one next time you sign in.' });
    } catch (e) {
      setMsg({ ok: false, text: e?.message || 'Could not change the password.' });
    }
  };

  return (
    <Card style={styles.block}>
      <Pressable onPress={() => setOpen((v) => !v)} style={styles.collapseHead} accessibilityRole="button">
        <View style={[styles.sectionIcon, { backgroundColor: COLORS.secondarySoft }]}>
          <Ionicons name="key-outline" size={16} color={COLORS.secondary} />
        </View>
        <Text style={styles.collapseTitle}>Change password</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.slate400} />
      </Pressable>
      {open && (
        <View style={{ marginTop: 12, gap: 10 }}>
          {[
            { v: current, set: setCurrent, ph: 'Current password' },
            { v: next, set: setNext, ph: 'New password (min 6)' },
            { v: confirm, set: setConfirm, ph: 'Type new password again' },
          ].map((f) => (
            <TextInput
              key={f.ph}
              value={f.v}
              onChangeText={f.set}
              placeholder={f.ph}
              placeholderTextColor={COLORS.slate400}
              secureTextEntry
              style={styles.pwInput}
              accessibilityLabel={f.ph}
            />
          ))}
          {msg ? <Text style={[styles.pwMsg, { color: msg.ok ? COLORS.primaryDeep : COLORS.accent }]}>{msg.text}</Text> : null}
          <Pressable onPress={save} disabled={isLoading} style={({ pressed }) => [styles.pwButton, (pressed || isLoading) && { opacity: 0.85 }]}>
            {isLoading ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.pwButtonText}>Save new password</Text>}
          </Pressable>
        </View>
      )}
    </Card>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const me = useGetMyShareholderQuery();
  const [refreshing, setRefreshing] = useState(false);
  const [viewer, setViewer] = useState(null);
  const openImage = (uri, title) => setViewer({ uri, title });
  const sh = me.data;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await me.refetch();
    setRefreshing(false);
  }, [me]);

  const askLogout = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (globalThis.confirm?.('Sign out of Netro?')) dispatch(logout());
      return;
    }
    Alert.alert('Sign out', 'Do you want to sign out of Netro?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => dispatch(logout()) },
    ]);
  };

  const name = sh?.name || user?.name || 'Shareholder';
  const nominees = sh?.nominees || [];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.white} colors={[COLORS.primary]} />}
      showsVerticalScrollIndicator={false}
    >
      <CurvedHeader height={210 + insets.top} variant="arc">
        <View style={[styles.headTop, { paddingTop: insets.top + 16 }]}>
          <Text style={styles.headTitle}>My profile</Text>
          <Pressable onPress={askLogout} hitSlop={10} style={styles.headBtn} accessibilityLabel="Sign out">
            <Ionicons name="log-out-outline" size={20} color={COLORS.white} />
          </Pressable>
        </View>
      </CurvedHeader>

      <View style={styles.body}>
        {/* identity card */}
        <View style={[styles.idCard, SHADOW.float]}>
          <View style={styles.photoRing}>
            {fileUrl(sh?.photo) ? (
              <Pressable onPress={() => openImage(fileUrl(sh.photo), name)} accessibilityLabel="View profile photo">
                <Image source={{ uri: fileUrl(sh.photo) }} style={styles.photo} />
              </Pressable>
            ) : (
              <View style={[styles.photo, styles.photoFallback]}>
                <Text style={styles.photoText}>{initials(name)}</Text>
              </View>
            )}
          </View>
          <Text style={styles.idName}>{name}</Text>
          <View style={styles.idMeta}>
            {sh?.shareholderCode ? <Text style={styles.idCode}>{sh.shareholderCode}</Text> : null}
            {sh?.status ? <StatusChip status={sh.status} /> : null}
          </View>
          {sh ? (
            <View style={styles.idStats}>
              <View style={styles.idStat}>
                <Text style={styles.idStatValue}>{percent(sh.ownershipPercentage)}</Text>
                <Text style={styles.idStatLabel}>Ownership</Text>
              </View>
              <View style={styles.idSep} />
              <View style={styles.idStat}>
                <Text style={styles.idStatValue} numberOfLines={1} adjustsFontSizeToFit>
                  {taka(sh.investmentAmount)}
                </Text>
                <Text style={styles.idStatLabel}>Investment</Text>
              </View>
              <View style={styles.idSep} />
              <View style={styles.idStat}>
                <Text style={styles.idStatValue}>{sh.purchaseSummary?.purchaseCount ?? 0}</Text>
                <Text style={styles.idStatLabel}>Shares</Text>
              </View>
            </View>
          ) : null}
        </View>

        {me.isLoading ? (
          <Card style={styles.block}>
            <LoadingState label="Loading your profile…" />
          </Card>
        ) : me.isError ? (
          <View style={styles.block}>
            <ErrorState message={me.error?.message} onRetry={me.refetch} />
          </View>
        ) : (
          <>
            <Card style={styles.block}>
              <SectionTitle icon="call-outline" title="Contact" />
              <InfoRow icon="call-outline" label="Phone" value={sh?.phone} />
              <InfoRow icon="mail-outline" label="Email" value={sh?.email || user?.email} />
              <InfoRow icon="calendar-outline" label="Joined" value={sh?.joinedDate ? prettyDate(sh.joinedDate) : null} last />
            </Card>

            <Card style={styles.block}>
              <SectionTitle icon="person-outline" title="Personal details" tone={COLORS.secondary} />
              <InfoRow label="Gender" value={sh?.gender ? titleCase(sh.gender) : null} />
              <InfoRow label="Date of birth" value={sh?.dateOfBirth ? prettyDate(sh.dateOfBirth) : null} />
              <InfoRow label="Religion" value={sh?.religion} />
              <InfoRow label="Marital status" value={sh?.maritalStatus ? titleCase(sh.maritalStatus) : null} />
              <InfoRow label="Father's name" value={sh?.fatherName} />
              <InfoRow label="Mother's name" value={sh?.motherName} />
              <InfoRow label="Spouse's name" value={sh?.spouseName} last />
            </Card>

            <Card style={styles.block}>
              <SectionTitle icon="card-outline" title="Identity" hint="Numbers are partly hidden for your safety" tone={COLORS.amber} />
              <InfoRow label="Document" value={sh?.identityType ? titleCase(sh.identityType) : null} />
              <InfoRow label="Number" value={sh?.nid} mono />
              <InfoRow label="TIN" value={sh?.tinNumber} mono last />
              <Text style={styles.docHead}>Document photos · tap to enlarge</Text>
              <View style={styles.docRow}>
                <DocThumb url={sh?.nidFrontImage} label="Front" onOpen={openImage} />
                <DocThumb url={sh?.nidBackImage} label="Back" onOpen={openImage} />
              </View>
            </Card>

            <AddressCard title="Present address" icon="location-outline" tone={COLORS.primary} value={sh?.presentAddress} />
            <AddressCard title="Permanent address" icon="home-outline" tone={COLORS.secondary} value={sh?.permanentAddress} />

            <Card style={styles.block}>
              <SectionTitle icon="business-outline" title="Bank details" hint="Profit payouts are sent here" tone={COLORS.secondary} />
              <Text style={[styles.addr, !sh?.bankAccountDetails && styles.addrEmpty]} selectable>
                {sh?.bankAccountDetails || 'Not added — contact the hospital office to add it.'}
              </Text>
            </Card>

            <Card style={styles.block}>
              <SectionTitle
                icon="ribbon-outline"
                title="Available shares"
                hint={`${(sh?.purchases || []).length} share${(sh?.purchases || []).length === 1 ? '' : 's'}`}
                tone={COLORS.amber}
              />
              {(sh?.purchases || []).length === 0 ? (
                <EmptyLine text="No shares recorded yet." />
              ) : (
                <>
                  {sh.purchases.map((p, i) => (
                    <ShareCard key={p.id || p.shareNumber} p={p} index={i} />
                  ))}
                  {sh.purchases.length > 1 ? (
                    <View style={styles.totalRow}>
                      <Text style={styles.totalLabel}>All shares</Text>
                      <Text style={styles.totalValue}>
                        {taka(sh.purchaseSummary?.totalAmount)} · <Text style={{ color: COLORS.primaryDeep }}>paid {taka(sh.purchaseSummary?.paidAmount)}</Text>
                        {num(sh.purchaseSummary?.dueAmount) > 0 ? <Text style={{ color: COLORS.amber }}> · due {taka(sh.purchaseSummary?.dueAmount)}</Text> : null}
                      </Text>
                    </View>
                  ) : null}
                </>
              )}
            </Card>

            <Card style={styles.block}>
              <SectionTitle icon="people-outline" title="Nominees" hint={nominees.length ? `${nominees.reduce((s, n) => s + num(n.sharePercent), 0)}% assigned` : undefined} tone={COLORS.accent} />
              {nominees.length === 0 ? (
                <EmptyLine text="No nominee added." />
              ) : (
                nominees.map((n, i) => (
                  <View key={`${n.name}-${i}`} style={[styles.nominee, i > 0 && { marginTop: 10 }]}>
                    {fileUrl(n.photo) ? (
                      <Pressable onPress={() => openImage(fileUrl(n.photo), n.name)} accessibilityLabel={`View photo of ${n.name}`}>
                        <Image source={{ uri: fileUrl(n.photo) }} style={styles.nomPhoto} />
                      </Pressable>
                    ) : (
                      <View style={[styles.nomPhoto, styles.nomFallback]}>
                        <Text style={styles.nomInitials}>{initials(n.name)}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.nomName}>{n.name}</Text>
                      <Text style={styles.nomSub}>
                        {[n.relationship && titleCase(n.relationship), n.phone].filter(Boolean).join(' · ') || '—'}
                      </Text>
                      {n.nid ? <Text style={styles.nomSub}>NID {n.nid}</Text> : null}
                      {n.address ? <Text style={styles.nomSub}>{typeof n.address === 'string' ? n.address : addressLine(n.address)}</Text> : null}
                    </View>
                    <View style={styles.nomShare}>
                      <Text style={styles.nomShareValue}>{percent(n.sharePercent)}</Text>
                    </View>
                  </View>
                ))
              )}
            </Card>

            <Card style={styles.block}>
              <SectionTitle icon="receipt-outline" title="Payout history" hint={`${(sh?.payouts || []).length} records`} tone={COLORS.secondary} />
              {(sh?.payouts || []).length === 0 ? (
                <EmptyLine text="No payouts yet." />
              ) : (
                sh.payouts.map((p, i) => (
                  <View key={p.id || i} style={[styles.payRow, i > 0 && styles.payDivider]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.payTitle}>{p.period}</Text>
                      <Text style={styles.nomSub}>
                        {prettyDate(p.paymentDate)} · {p.paymentMethod || '—'}
                        {p.transactionRef ? ` · ${p.transactionRef}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.payAmount}>{taka(p.amount)}</Text>
                  </View>
                ))
              )}
            </Card>
          </>
        )}

        <ChangePassword />

        <Pressable onPress={askLogout} style={({ pressed }) => [styles.logout, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={19} color={COLORS.accent} />
          <Text style={styles.logoutText}>Sign out</Text>
        </Pressable>
        <Text style={styles.footer}>Netro Adhunik Chokkhu Hospital · Shareholder Portal</Text>
      </View>
      <ImageViewer uri={viewer?.uri} title={viewer?.title} onClose={() => setViewer(null)} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  headTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22 },
  headTitle: { color: COLORS.white, fontSize: 22, fontWeight: '800' },
  headBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 18 },
  idCard: { marginTop: -110, backgroundColor: COLORS.white, borderRadius: 32, paddingTop: 0, paddingBottom: 18, paddingHorizontal: 18, alignItems: 'center' },
  photoRing: { marginTop: -46, padding: 5, borderRadius: 60, backgroundColor: COLORS.white, ...SHADOW.card },
  photo: { width: 96, height: 96, borderRadius: 48 },
  photoFallback: { backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' },
  photoText: { fontSize: 32, fontWeight: '900', color: COLORS.primaryDeep },
  idName: { marginTop: 10, fontSize: 21, fontWeight: '900', color: COLORS.dark, textAlign: 'center' },
  idMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  idCode: { fontSize: 12.5, fontWeight: '800', color: COLORS.primaryDeep, letterSpacing: 0.8 },
  idStats: { flexDirection: 'row', alignItems: 'center', marginTop: 16, alignSelf: 'stretch', backgroundColor: COLORS.slate50, borderRadius: 20, paddingVertical: 12 },
  idStat: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  idStatValue: { fontSize: 16, fontWeight: '900', color: COLORS.dark },
  idStatLabel: { fontSize: 11, color: COLORS.slate500, marginTop: 2 },
  idSep: { width: 1, height: 28, backgroundColor: COLORS.slate200 },
  block: { marginTop: 14 },
  sectionIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  docHead: { fontSize: 12, fontWeight: '700', color: COLORS.slate500, marginTop: 14, marginBottom: 8 },
  docRow: { flexDirection: 'row', gap: 10 },
  shareCard: { borderRadius: 20, padding: 14, backgroundColor: COLORS.creamSoft, borderWidth: 1, borderColor: '#F1EEC4', gap: 12 },
  shareHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareSl: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#EAE6B5' },
  shareSlText: { fontWeight: '900', color: COLORS.slate600, fontSize: 12.5 },
  shareNo: { fontSize: 17, fontWeight: '900', color: COLORS.dark, letterSpacing: 0.4 },
  shareGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  shareField: { width: '50%', paddingRight: 8 },
  shareLabel: { fontSize: 10.5, fontWeight: '800', color: COLORS.slate400, textTransform: 'uppercase', letterSpacing: 0.5 },
  shareValue: { fontSize: 13.5, fontWeight: '700', color: COLORS.dark, marginTop: 2 },
  moneyRow: { flexDirection: 'row', gap: 8 },
  money: { flex: 1, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 8, backgroundColor: COLORS.white, alignItems: 'center' },
  moneyValue: { fontSize: 13.5, fontWeight: '900', color: COLORS.dark, marginTop: 2 },
  totalRow: { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  totalLabel: { fontSize: 12, fontWeight: '700', color: COLORS.slate500 },
  totalValue: { fontSize: 13.5, fontWeight: '800', color: COLORS.dark, marginTop: 2 },
  addrLabel: { fontSize: 12, color: COLORS.slate500, fontWeight: '600' },
  addr: { fontSize: 14, color: COLORS.dark, fontWeight: '600', marginTop: 3, lineHeight: 20 },
  addrEmpty: { color: COLORS.slate400, fontWeight: '400', fontStyle: 'italic' },
  hr: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.slate200, marginVertical: 12 },
  nominee: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: COLORS.slate50 },
  nomPhoto: { width: 44, height: 44, borderRadius: 22 },
  nomFallback: { backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  nomInitials: { fontWeight: '900', color: COLORS.accent },
  nomName: { fontSize: 14, fontWeight: '800', color: COLORS.dark },
  nomSub: { fontSize: 12, color: COLORS.slate500, marginTop: 1 },
  nomShare: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: COLORS.white },
  nomShareValue: { fontWeight: '900', color: COLORS.primaryDeep },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  payDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.slate200 },
  payTitle: { fontSize: 14, fontWeight: '700', color: COLORS.dark },
  payAmount: { fontSize: 14, fontWeight: '900', color: COLORS.secondary },
  collapseHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  collapseTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: COLORS.dark },
  pwInput: { height: 50, borderRadius: 16, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.slate50, paddingHorizontal: 14, fontSize: 14.5, color: COLORS.dark },
  pwMsg: { fontSize: 12.5, fontWeight: '600' },
  pwButton: { height: 50, borderRadius: 25, backgroundColor: COLORS.secondary, alignItems: 'center', justifyContent: 'center' },
  pwButtonText: { color: COLORS.white, fontWeight: '800', fontSize: 14.5 },
  logout: {
    marginTop: 18,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: '#F5C2C5',
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { color: COLORS.accent, fontWeight: '800', fontSize: 15 },
  footer: { textAlign: 'center', fontSize: 11.5, color: COLORS.slate400, marginTop: 16 },
});
