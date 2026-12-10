import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOW } from '../constants/theme';

/**
 * Tap-to-open list (the app's version of a dropdown).
 * options: [{ key, label, sub? }]
 * onAdd(name): optional — shows "+ Add …" to create a new item right here.
 */
export function PickerField({ label, required, hint, placeholder = 'Choose…', value, options = [], onChange, onAdd, addLabel = 'Add new', searchable = true, style, error, allowFreeText }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.key === value);
  const shown = selected ? selected.label : allowFreeText && value ? value : '';
  return (
    <View style={style}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={{ color: COLORS.accent }}> *</Text> : null}
        </Text>
      ) : null}
      <Pressable onPress={() => setOpen(true)} style={[styles.trigger, error && { borderColor: COLORS.accent }]} accessibilityRole="button" accessibilityLabel={label || placeholder}>
        <Text style={[styles.triggerText, !shown && { color: COLORS.slate400, fontWeight: '500' }]} numberOfLines={1}>
          {shown || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={17} color={COLORS.slate400} />
      </Pressable>
      {hint ? (typeof hint === 'string' ? <Text style={styles.hint}>{hint}</Text> : hint) : null}
      <PickerSheet
        visible={open}
        title={label || placeholder}
        options={options}
        value={value}
        searchable={searchable}
        onAdd={onAdd}
        addLabel={addLabel}
        allowFreeText={allowFreeText}
        onClose={() => setOpen(false)}
        onPick={(k) => {
          onChange(k);
          setOpen(false);
        }}
      />
    </View>
  );
}

export function PickerSheet({ visible, title, options, value, onPick, onClose, searchable, onAdd, addLabel, allowFreeText }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return options;
    return options.filter((o) => `${o.label} ${o.sub || ''}`.toLowerCase().includes(t));
  }, [q, options]);
  const exact = options.some((o) => o.label.toLowerCase() === q.trim().toLowerCase());

  const close = () => {
    setQ('');
    setErr('');
    onClose();
  };
  const add = async () => {
    const name = q.trim();
    if (!name) return;
    setAdding(true);
    setErr('');
    try {
      const key = await onAdd(name);
      setQ('');
      onPick(key ?? name);
    } catch (e) {
      setErr(e?.message || 'Could not add it.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <KeyboardAvoidingView behavior="padding" style={styles.sheetWrap} pointerEvents="box-none">
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }, SHADOW.float]}>
          <View style={styles.grab} />
          <View style={styles.head}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={22} color={COLORS.slate500} />
            </Pressable>
          </View>
          {searchable || onAdd || allowFreeText ? (
            <View style={styles.search}>
              <Ionicons name="search" size={16} color={COLORS.slate400} />
              <TextInput value={q} onChangeText={setQ} placeholder={onAdd ? 'Search or type a new name…' : 'Search…'} placeholderTextColor={COLORS.slate400} style={styles.searchInput} autoCorrect={false} />
            </View>
          ) : null}
          {(onAdd || allowFreeText) && q.trim() && !exact ? (
            <Pressable onPress={onAdd ? add : () => (setQ(''), onPick(q.trim()))} disabled={adding} style={styles.addRow}>
              <Ionicons name="add-circle" size={20} color={COLORS.primary} />
              <Text style={styles.addText} numberOfLines={1}>
                {adding ? 'Adding…' : onAdd ? `${addLabel}: “${q.trim()}”` : `Use “${q.trim()}”`}
              </Text>
            </Pressable>
          ) : null}
          {err ? <Text style={styles.err}>{err}</Text> : null}
          <FlatList
            data={list}
            keyExtractor={(o) => String(o.key)}
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 420 }}
            ListEmptyComponent={<Text style={styles.empty}>{options.length ? 'Nothing matches.' : 'Nothing here yet.'}</Text>}
            renderItem={({ item: o }) => {
              const on = o.key === value;
              return (
                <Pressable onPress={() => (setQ(''), onPick(o.key))} style={({ pressed }) => [styles.row, on && styles.rowOn, pressed && { backgroundColor: COLORS.slate50 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowText, on && { color: COLORS.primaryDeep }]}>{o.label}</Text>
                    {o.sub ? <Text style={styles.rowSub}>{o.sub}</Text> : null}
                  </View>
                  {on ? <Ionicons name="checkmark-circle" size={20} color={COLORS.primary} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.slate700, marginBottom: 6 },
  hint: { fontSize: 11.5, color: COLORS.slate500, marginTop: 5 },
  trigger: { height: 48, borderRadius: 15, borderWidth: 1.5, borderColor: COLORS.slate200, backgroundColor: COLORS.white, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  triggerText: { flex: 1, fontSize: 14.5, color: COLORS.dark, fontWeight: '600' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,25,12,0.4)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 8 },
  grab: { alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: COLORS.slate200, marginBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  title: { flex: 1, fontSize: 17, fontWeight: '800', color: COLORS.dark },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, borderRadius: 14, backgroundColor: COLORS.slate50, borderWidth: 1, borderColor: COLORS.slate200, paddingHorizontal: 12, marginBottom: 8 },
  searchInput: { flex: 1, fontSize: 14.5, color: COLORS.dark, height: '100%' },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: COLORS.primarySoft, marginBottom: 6 },
  addText: { flex: 1, fontSize: 14, fontWeight: '800', color: COLORS.primaryDeep },
  err: { color: COLORS.accent, fontSize: 12.5, fontWeight: '700', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 10, borderRadius: 12 },
  rowOn: { backgroundColor: COLORS.primarySoft },
  rowText: { fontSize: 14.5, fontWeight: '700', color: COLORS.dark },
  rowSub: { fontSize: 12, color: COLORS.slate500, marginTop: 2 },
  empty: { textAlign: 'center', color: COLORS.slate500, padding: 20 },
});
