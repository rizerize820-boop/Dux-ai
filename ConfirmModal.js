import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export default function ConfirmModal({
  visible,
  title,
  message,
  confirmText = 'Растау',
  cancelText = 'Бас тарту',
  danger = false,
  onConfirm,
  onCancel,
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={s.overlay}>
        <View style={s.card}>
          <Text style={s.title}>{title}</Text>
          {!!message && <Text style={s.msg}>{message}</Text>}
          <View style={s.row}>
            <TouchableOpacity style={s.cancel} onPress={onCancel} activeOpacity={0.8}>
              <Text style={s.cancelTxt}>{cancelText}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.ok, danger && s.danger]} onPress={onConfirm} activeOpacity={0.8}>
              <Text style={s.okTxt}>{confirmText}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(3, 7, 18, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#0D1626',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.16)',
  },
  title: { color: '#F1F5F9', fontSize: 18, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  msg: { color: '#94A3B8', fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 22 },
  row: { flexDirection: 'row', gap: 10 },
  cancel: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
    alignItems: 'center',
  },
  cancelTxt: { color: '#CBD5E1', fontWeight: '600', fontSize: 15 },
  ok: { flex: 1, paddingVertical: 13, borderRadius: 14, backgroundColor: '#38BDF8', alignItems: 'center' },
  danger: { backgroundColor: '#EF4444' },
  okTxt: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
