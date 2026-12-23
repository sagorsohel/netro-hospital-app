import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOW } from '../constants/theme';

export function Card({ children, style }) {
  return <View style={[styles.card, SHADOW.card, style]}>{children}</View>;
}

export function SectionTitle({ icon, title, hint, tone = COLORS.primary, right }) {
  return (
    <View style={styles.sectionRow}>
      <View style={[styles.sectionIcon, { backgroundColor: `${tone}18` }]}>
        <Ionicons name={icon} size={16} color={tone} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      </View>
      {right}
    </View>
  );
}

/** label on the left, value on the right; long values wrap */
export function InfoRow({ icon, label, value, mono, last, emptyText = 'Not added' }) {
  const empty = value === null || value === undefined || value === '';
  return (
    <View style={[styles.infoRow, !last && styles.infoDivider]}>
      {icon ? <Ionicons name={icon} size={16} color={COLORS.slate400} style={{ marginTop: 1 }} /> : null}
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, mono && styles.mono, empty && styles.infoEmpty]} selectable>
        {empty ? emptyText : String(value)}
      </Text>
    </View>
  );
}

const CHIP = {
  PAID: { bg: COLORS.primarySoft, fg: COLORS.primaryDeep, label: 'Paid' },
  PARTIAL: { bg: COLORS.amberSoft, fg: COLORS.amber, label: 'Partly paid' },
  UNPAID: { bg: COLORS.accentSoft, fg: COLORS.accent, label: 'Unpaid' },
  OVERDUE: { bg: COLORS.accentSoft, fg: COLORS.accent, label: 'Overdue' },
  PENDING: { bg: COLORS.amberSoft, fg: COLORS.amber, label: 'Pending' },
  ACTIVE: { bg: COLORS.primarySoft, fg: COLORS.primaryDeep, label: 'Active' },
  INACTIVE: { bg: COLORS.slate100, fg: COLORS.slate500, label: 'Inactive' },
};

export function StatusChip({ status }) {
  const key = String(status || '').toUpperCase();
  const c = CHIP[key] || { bg: COLORS.slate100, fg: COLORS.slate600, label: status || '—' };
  return (
    <View style={[styles.chip, { backgroundColor: c.bg }]}>
      <Text style={[styles.chipText, { color: c.fg }]}>{c.label}</Text>
    </View>
  );
}

export function ProgressBar({ value = 0, color = COLORS.primary, track = COLORS.slate100, height = 8 }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height: '100%', borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

export function LoadingState({ label = 'Loading…' }) {
  return (
    <View style={styles.state}>
      <ActivityIndicator color={COLORS.primary} size="large" />
      <Text style={styles.stateText}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <Card style={styles.errorCard}>
      <Ionicons name="cloud-offline-outline" size={30} color={COLORS.accent} />
      <Text style={styles.errorTitle}>Could not load your data</Text>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={({ pressed }) => [styles.retry, pressed && { opacity: 0.8 }]}>
          <Ionicons name="refresh" size={16} color={COLORS.white} />
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

export function EmptyLine({ text }) {
  return <Text style={styles.emptyLine}>{text}</Text>;
}

/** Horizontal row of filter chips; value = selected key */
export function ChipRow({ options, value, onChange, tone = COLORS.primary }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.filterChip, on && { backgroundColor: tone, borderColor: tone }]}
          >
            <Text style={[styles.filterChipText, on && { color: COLORS.white }]}>{o.label}</Text>
            {o.count !== undefined ? <Text style={[styles.filterCount, on && { color: 'rgba(255,255,255,0.85)' }]}>{o.count}</Text> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SearchBox({ value, onChangeText, placeholder }) {
  return (
    <View style={styles.search}>
      <Ionicons name="search" size={17} color={COLORS.slate400} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.slate400}
        style={styles.searchInput}
        returnKeyType="search"
        autoCorrect={false}
        accessibilityLabel={placeholder}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={18} color={COLORS.slate400} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Two or three big switch buttons on a soft track */
export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} style={[styles.segmentItem, on && styles.segmentOn]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Ionicons name={o.icon} size={16} color={on ? COLORS.primaryDeep : 'rgba(255,255,255,0.85)'} />
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { gap: 8, paddingVertical: 2, paddingRight: 8 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  filterChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate600 },
  filterCount: { fontSize: 11, fontWeight: '800', color: COLORS.slate400 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 15,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.slate200,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.dark, height: '100%' },
  segment: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 22, padding: 4, gap: 4 },
  segmentItem: { flex: 1, height: 40, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  segmentOn: { backgroundColor: COLORS.white },
  segmentText: { fontSize: 13.5, fontWeight: '800', color: 'rgba(255,255,255,0.85)' },
  segmentTextOn: { color: COLORS.primaryDeep },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.lg, padding: 16 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  sectionIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  sectionHint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 11 },
  infoDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.slate200 },
  infoLabel: { width: 112, fontSize: 13, color: COLORS.slate500 },
  infoValue: { flex: 1, fontSize: 13.5, fontWeight: '600', color: COLORS.dark, textAlign: 'right' },
  infoEmpty: { color: COLORS.slate400, fontWeight: '400', fontStyle: 'italic' },
  mono: { fontVariant: ['tabular-nums'], letterSpacing: 0.5 },
  chip: { paddingHorizontal: 9, paddingVertical: 3.5, borderRadius: 999, alignSelf: 'flex-start' },
  chipText: { fontSize: 11, fontWeight: '800' },
  state: { paddingVertical: 60, alignItems: 'center', gap: 12 },
  stateText: { color: COLORS.slate500, fontSize: 13 },
  errorCard: { alignItems: 'center', gap: 8, paddingVertical: 26 },
  errorTitle: { fontSize: 15, fontWeight: '800', color: COLORS.dark },
  errorText: { fontSize: 13, color: COLORS.slate500, textAlign: 'center', lineHeight: 19 },
  retry: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  retryText: { color: COLORS.white, fontWeight: '800', fontSize: 13 },
  emptyLine: { fontSize: 13, color: COLORS.slate400, textAlign: 'center', paddingVertical: 14 },
});
