import React from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CurvedHeader } from './curves';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

/** Green curved header used on every pharmacy screen */
export function PharmacyHeader({ title, subtitle, height = 190, children, right, logoUrl }) {
  const insets = useSafeAreaInsets();
  return (
    <CurvedHeader height={height + insets.top} variant="arc">
      <View style={[styles.head, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headRow}>
          {logoUrl ? (
            <Image
              source={{ uri: logoUrl }}
              style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: COLORS.white, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' }}
              resizeMode="cover"
            />
          ) : null}
          <View style={{ flex: 1 }}>
            {subtitle ? <Text style={styles.headSub} numberOfLines={1}>{subtitle}</Text> : null}
            <Text style={styles.headTitle} numberOfLines={1}>{title}</Text>
          </View>
          {right}
        </View>
        {children}
      </View>
    </CurvedHeader>
  );
}

/** Shown when this person's pharmacy owner has not allowed a page */
export function NoAccess({ page }) {
  return (
    <View style={[styles.noAccess, SHADOW.card]}>
      <View style={styles.noAccessIcon}>
        <Ionicons name="lock-closed" size={26} color={COLORS.amber} />
      </View>
      <Text style={styles.noAccessTitle}>{page} is not allowed for you</Text>
      <Text style={styles.noAccessText}>Ask your pharmacy owner to tick this page for you in Branch Staff.</Text>
    </View>
  );
}

/** Small number tile */
export function StatTile({ icon, label, value, tone = COLORS.primary, soft, style }) {
  return (
    <View style={[styles.tile, SHADOW.card, style]}>
      <View style={[styles.tileIcon, { backgroundColor: soft || `${tone}16` }]}>
        <Ionicons name={icon} size={17} color={tone} />
      </View>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Labelled text input */
export function Field({ label, required, icon, hint, style, inputStyle, error, ...props }) {
  const [focus, setFocus] = React.useState(false);
  return (
    <View style={style}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={{ color: COLORS.accent }}> *</Text> : null}
        </Text>
      ) : null}
      <View style={[styles.field, focus && styles.fieldOn, error && styles.fieldErr]}>
        {icon ? <Ionicons name={icon} size={17} color={focus ? COLORS.primary : COLORS.slate400} /> : null}
        <TextInput
          placeholderTextColor={COLORS.slate400}
          {...props}
          onFocus={(e) => {
            setFocus(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, inputStyle]}
        />
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** − 3 + */
export function Stepper({ value, onChange, min = 1, max }) {
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(max ? Math.min(max, value + 1) : value + 1);
  return (
    <View style={styles.stepper}>
      <Pressable onPress={dec} disabled={value <= min} hitSlop={6} style={[styles.stepBtn, value <= min && { opacity: 0.35 }]} accessibilityLabel="Less">
        <Ionicons name="remove" size={16} color={COLORS.primaryDeep} />
      </Pressable>
      <TextInput
        value={String(value)}
        onChangeText={(t) => {
          const n = parseInt(t.replace(/\D/g, ''), 10);
          if (!Number.isNaN(n)) onChange(Math.max(min, max ? Math.min(max, n) : n));
        }}
        keyboardType="number-pad"
        style={styles.stepValue}
        accessibilityLabel="Quantity"
      />
      <Pressable onPress={inc} disabled={max ? value >= max : false} hitSlop={6} style={[styles.stepBtn, max && value >= max && { opacity: 0.35 }]} accessibilityLabel="More">
        <Ionicons name="add" size={16} color={COLORS.primaryDeep} />
      </Pressable>
    </View>
  );
}

/** Big green button */
export function PrimaryButton({ title, icon, onPress, disabled, loading, tone = COLORS.primary, style }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [styles.btn, { backgroundColor: tone }, (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}
    >
      {icon ? <Ionicons name={icon} size={18} color={COLORS.white} /> : null}
      <Text style={styles.btnText}>{loading ? 'Please wait…' : title}</Text>
    </Pressable>
  );
}

export const EXPIRY_TONE = {
  expired: { bg: COLORS.accentSoft, fg: COLORS.accent },
  soon: { bg: COLORS.amberSoft, fg: COLORS.amber },
  ok: { bg: COLORS.primarySoft, fg: COLORS.primaryDeep },
  none: { bg: COLORS.slate100, fg: COLORS.slate500 },
};

const styles = StyleSheet.create({
  head: { paddingHorizontal: 20 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headSub: { color: 'rgba(255,255,255,0.78)', fontSize: 12.5, fontWeight: '600' },
  headTitle: { color: COLORS.white, fontSize: 24, fontWeight: '800', marginTop: 2 },
  noAccess: { margin: 20, padding: 24, borderRadius: RADIUS.lg, backgroundColor: COLORS.white, alignItems: 'center', gap: 8 },
  noAccessIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.amberSoft, alignItems: 'center', justifyContent: 'center' },
  noAccessTitle: { fontSize: 16, fontWeight: '800', color: COLORS.dark, textAlign: 'center' },
  noAccessText: { fontSize: 13, color: COLORS.slate500, textAlign: 'center', lineHeight: 19 },
  tile: { flex: 1, backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: 12, gap: 4, minWidth: 0 },
  tileIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  tileValue: { fontSize: 17, fontWeight: '800', color: COLORS.dark },
  tileLabel: { fontSize: 11.5, color: COLORS.slate500, fontWeight: '600' },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700, marginBottom: 6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 15,
    backgroundColor: COLORS.white,
    borderWidth: 1.5,
    borderColor: COLORS.slate200,
  },
  fieldOn: { borderColor: COLORS.primary },
  fieldErr: { borderColor: COLORS.accent },
  input: { flex: 1, fontSize: 14.5, color: COLORS.dark, height: '100%' },
  hint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 5 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.primarySoft, borderRadius: 14, height: 36 },
  stepBtn: { width: 34, height: 36, alignItems: 'center', justifyContent: 'center' },
  stepValue: { width: 44, textAlign: 'center', fontSize: 14.5, fontWeight: '800', color: COLORS.primaryInk, paddingVertical: 0 },
  btn: { height: 54, borderRadius: 27, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, ...SHADOW.card },
  btnText: { color: COLORS.white, fontSize: 15.5, fontWeight: '800', letterSpacing: 0.2 },
});
