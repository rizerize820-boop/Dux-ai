import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function ConfirmModal({
  visible,
  title,
  message,
  confirmText = 'Растау',
  cancelText = 'Бас тарту',
  danger = false,
  icon = null,
  C,
  onConfirm,
  onCancel,
}) {
  const palette = C || {
    surface: '#0D1626',
    surface2: '#15243E',
    border: 'rgba(125, 211, 252, 0.16)',
    text: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#38BDF8',
    accentInk: '#041E30',
    danger: '#EF4444',
  };

  const iconName = icon || (danger ? 'trash-outline' : 'information-circle-outline');
  const iconColor = danger ? palette.danger : palette.accent;

  return (
    <Modal visible={!!visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={s.overlay} onPress={onCancel}>
        <Pressable
          style={[
            s.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
          onPress={() => {}}
        >
          <View style={[s.iconWrap, { backgroundColor: palette.surface2 }]}>
            <Ionicons name={iconName} size={30} color={iconColor} />
          </View>
          <Text style={[s.title, { color: palette.text }]}>{title}</Text>
          {!!message && <Text style={[s.msg, { color: palette.muted }]}>{message}</Text>}
          <View style={s.row}>
            {!!cancelText && (
              <TouchableRow
                style={[s.btn, { backgroundColor: palette.surface2 }]}
                onPress={onCancel}
                textStyle={[s.btnText, { color: palette.text }]}
                label={cancelText}
              />
            )}
            <TouchableRow
              style={[s.btn, { backgroundColor: danger ? palette.danger : palette.accent }]}
              onPress={onConfirm}
              textStyle={[s.btnText, { color: danger ? '#FFFFFF' : palette.accentInk, fontWeight: '700' }]}
              label={confirmText}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function TouchableRow({ style, textStyle, label, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [style, pressed && { opacity: 0.8 }]}
    >
      <Text style={textStyle} numberOfLines={1}>{label}</Text>
    </Pressable>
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
    borderRadius: 26,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 12,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  msg: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignSelf: 'stretch',
  },
  btn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
