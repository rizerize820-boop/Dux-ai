import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const L = {
  kk: { title: 'Жауап ала алмадық', body: 'AI сервисіне қосылу кезінде қате шықты.', code: 'Қате коды', why: 'Себебі', retry: 'Қайталау', close: 'Жабу' },
  ru: { title: 'Не удалось получить ответ', body: 'Ошибка при подключении к AI-сервису.', code: 'Код ошибки', why: 'Причина', retry: 'Повторить', close: 'Закрыть' },
  en: { title: 'Could not get a reply', body: 'Something went wrong while contacting the AI service.', code: 'Error code', why: 'Reason', retry: 'Retry', close: 'Close' },
};

// Кілтке ұқсайтын ұзын тіркестерді экранға шығармаймыз
const hideKeys = (t) => t
  .replace(/(AIza|gsk_|sk-|csk-)[\w-]+/g, '***')
  .replace(/[A-Za-z0-9_-]{24,}/g, (m) => (/\d/.test(m) && /[A-Z]/.test(m) && /[a-z]/.test(m) ? '***' : m));

export default function ErrorDialog({ error, lang, C, onClose }) {
  if (!error) return null;
  const t = L[lang] || L.kk;
  const message = hideKeys(String(error.message || ''));
  const reasons = message.split(/ \| |\n/).filter(Boolean);
  const found = message.match(/\b[45]\d\d\b/);
  const button = { alignSelf: 'stretch', alignItems: 'center', paddingVertical: 15, borderRadius: 18 };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.7)' }}>
        <View style={{ maxHeight: '90%', alignItems: 'center', gap: 14, padding: 22, borderRadius: 28, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border }}>
          <View style={{ width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 }}>
            <Ionicons name="warning-outline" size={38} color={C.danger} />
          </View>
          <Text style={{ color: C.text, fontSize: 22, fontWeight: '700', textAlign: 'center' }}>{t.title}</Text>
          <Text style={{ color: C.muted, fontSize: 15, lineHeight: 22, textAlign: 'center' }}>{error.offline || t.body}</Text>
          {!error.offline && (
            <ScrollView style={{ alignSelf: 'stretch', flexGrow: 0, flexShrink: 1, borderRadius: 16, backgroundColor: C.bg }} contentContainerStyle={{ padding: 14, gap: 8 }}>
              {found && <Text style={{ color: C.muted, fontSize: 13 }}>{t.code}: {found[0]}</Text>}
              <Text style={{ color: C.danger, fontSize: 13, fontWeight: '600' }}>{t.why}:</Text>
              {reasons.map((r, i) => <Text key={i} selectable style={{ color: C.text, fontSize: 13, lineHeight: 19 }}>{r}</Text>)}
            </ScrollView>
          )}
          {error.retry && (
            <Pressable style={[button, { backgroundColor: C.accent }]} onPress={() => { onClose(); error.retry(); }}>
              <Text style={{ color: C.accentInk, fontSize: 16, fontWeight: '700' }}>{t.retry}</Text>
            </Pressable>
          )}
          <Pressable style={[button, { paddingVertical: 10 }]} onPress={onClose}>
            <Text style={{ color: C.accent, fontSize: 16, fontWeight: '600' }}>{t.close}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
