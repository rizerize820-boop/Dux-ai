import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';

const RELEASE_URL = 'https://api.github.com/repos/rizerize820-boop/Dux-ai/releases/latest';
const CURRENT_BUILD = Number(process.env.EXPO_PUBLIC_BUILD_NUMBER || 0);
const CURRENT_VERSION = process.env.EXPO_PUBLIC_APP_VERSION || (CURRENT_BUILD ? String(CURRENT_BUILD) : '1.0.0');

const parseSemver = (v) => {
  const clean = String(v || '').trim().replace(/^v/i, '');
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return { raw: clean || '?', num: Number(clean) || 0, parts };
};

const isNewer = (latestTag) => {
  const lat = parseSemver(latestTag);
  if (CURRENT_BUILD > 0 && /^\d+$/.test(lat.raw)) {
    return lat.num > CURRENT_BUILD;
  }
  const cur = parseSemver(CURRENT_VERSION);
  for (let i = 0; i < Math.max(lat.parts.length, cur.parts.length); i++) {
    const a = lat.parts[i] || 0;
    const b = cur.parts[i] || 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return false;
};

const formatMB = (bytes) => {
  if (!bytes || bytes <= 0) return null;
  return (bytes / (1024 * 1024)).toFixed(2).replace('.', ',') + ' МБ';
};

const parseNotes = (body) => {
  if (!body) return [];
  return String(body)
    .split('\n')
    .map((l) => l.trim().replace(/^[-*•\d.)]+\s*/, '').trim())
    .filter((l) => l.length > 2 && l.length < 120)
    .slice(0, 5);
};

export default function UpdateGate({ children }) {
  const [checking, setChecking] = useState(true);
  const [skipped, setSkipped] = useState(false);
  const [update, setUpdate] = useState(null); // { url, tag, size, notes }
  const [downloading, setDownloading] = useState(false);
  const [pct, setPct] = useState(0);
  const [step, setStep] = useState(0); // 0 = download, 1 = verify, 2 = install

  // Анимациялар
  const cardScale = useRef(new Animated.Value(0.9)).current;
  const cardFade = useRef(new Animated.Value(0)).current;
  const arrowBounce = useRef(new Animated.Value(0)).current;
  const glowPulse = useRef(new Animated.Value(0.5)).current;
  const barAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    fetch(RELEASE_URL, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !d.tag_name) return;
        const apk = Array.isArray(d.assets) ? d.assets.find((a) => String(a.name || '').endsWith('.apk')) : null;
        if (Platform.OS === 'android' && apk && isNewer(d.tag_name)) {
          const parsedNotes = parseNotes(d.body);
          setUpdate({
            url: apk.browser_download_url,
            tag: String(d.tag_name).replace(/^v/i, ''),
            size: apk.size || 0,
            notes: parsedNotes.length
              ? parsedNotes
              : [
                  'Жаңа премиум дизайн және анимациялар',
                  'Жауап беру жылдамдығы айтарлықтай артты',
                  'Тұрақтылық пен қателер түзетілді',
                ],
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        setChecking(false);
      });
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, []);

  useEffect(() => {
    if (!update) return;
    Animated.parallel([
      Animated.spring(cardScale, { toValue: 1, tension: 65, friction: 8, useNativeDriver: true }),
      Animated.timing(cardFade, { toValue: 1, duration: 360, useNativeDriver: true }),
    ]).start();

    const bounce = Animated.loop(
      Animated.sequence([
        Animated.timing(arrowBounce, { toValue: 6, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(arrowBounce, { toValue: 0, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(glowPulse, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(glowPulse, { toValue: 0.45, duration: 1500, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    bounce.start();
    glow.start();
    return () => {
      bounce.stop();
      glow.stop();
    };
  }, [update, arrowBounce, cardFade, cardScale, glowPulse]);

  const startDownload = async () => {
    if (!update || downloading) return;
    setDownloading(true);
    setPct(0);
    setStep(0);
    barAnim.setValue(0);
    try {
      const file = FileSystem.cacheDirectory + 'dux-ai-' + update.tag + '.apk';
      const task = FileSystem.createDownloadResumable(update.url, file, {}, (e) => {
        const total = e.totalBytesExpectedToWrite > 0 ? e.totalBytesExpectedToWrite : update.size;
        if (!total) return;
        const k = Math.min(1, e.totalBytesWritten / total);
        setPct(Math.round(k * 100));
        barAnim.setValue(k);
      });
      const res = await task.downloadAsync();
      setStep(1);
      const info = await FileSystem.getInfoAsync(file);
      if (!res || res.status !== 200 || (update.size && info.size !== update.size)) throw new Error('bad file');
      setPct(100);
      barAnim.setValue(1);
      setStep(2);
      const uri = await FileSystem.getContentUriAsync(file);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: uri,
        flags: 1,
        type: 'application/vnd.android.package-archive',
      });
    } catch (e) {
      // Жүктеу не орнату болмаса, браузер арқылы
      Linking.openURL(update.url).catch(() => {});
    } finally {
      setDownloading(false);
    }
  };

  if (checking) {
    return (
      <View style={s.root}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color="#38BDF8" />
      </View>
    );
  }

  if (!update || skipped) return children;

  const sizeStr = formatMB(update.size);
  const doneMB = update.size ? ((update.size * pct) / 100 / (1024 * 1024)).toFixed(2).replace('.', ',') : null;
  const barWidth = barAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" />
      <View style={s.bgGlowTop} />
      <View style={s.bgGlowBottom} />

      <Animated.View style={[s.card, { opacity: cardFade, transform: [{ scale: cardScale }] }]}>
        <View style={s.cardGlow} />

        {/* Жарқыраған жүктеу иконкасы */}
        <View style={s.iconOuter}>
          <Animated.View style={[s.iconHalo, { opacity: glowPulse }]} />
          <View style={s.iconBox}>
            <Animated.View style={{ transform: [{ translateY: arrowBounce }] }}>
              <Ionicons name="arrow-down" size={32} color="#38BDF8" />
            </Animated.View>
          </View>
          <View style={s.dot} />
        </View>

        <Text style={s.badge}>⚡ Жаңарту қолжетімді</Text>

        {!downloading ? (
          <>
            <Text style={s.title}>Жаңа APK орнатыңыз</Text>
            <Text style={s.sub}>
              Dux AI-дың жаңа нұсқасы шықты. Жаңа мүмкіндіктерді пайдалану үшін қолданбаны жаңартыңыз.
            </Text>

            <View style={s.verRow}>
              <Text style={s.verOld}>{CURRENT_VERSION}</Text>
              <Ionicons name="arrow-forward" size={16} color="#64748B" />
              <Text style={s.verNew}>{update.tag}</Text>
            </View>

            <ScrollView style={s.notesBox} contentContainerStyle={{ gap: 8 }} showsVerticalScrollIndicator={false}>
              {update.notes.map((n, i) => (
                <View key={i} style={s.noteRow}>
                  <View style={s.bullet} />
                  <Text style={s.noteText}>{n}</Text>
                </View>
              ))}
            </ScrollView>

            {!!sizeStr && <Text style={s.size}>Өлшемі: {sizeStr}</Text>}

            <Pressable
              onPress={startDownload}
              style={({ pressed }) => [s.btn, pressed && { transform: [{ scale: 0.97 }], opacity: 0.92 }]}
            >
              <Ionicons name="cloud-download-outline" size={20} color="#031B2E" />
              <Text style={s.btnText}>Жаңартуды жүктеу</Text>
            </Pressable>

            <Pressable onPress={() => setSkipped(true)} style={s.skipBtn}>
              <Text style={s.skipText}>Кейінірек</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={s.title}>Жүктелуде...</Text>
            <Text style={s.sub}>Қолданбаны жаппаңыз</Text>

            <Text style={s.pctText}>{pct}%</Text>

            <View style={s.track}>
              <Animated.View style={[s.fill, { width: barWidth }]} />
            </View>

            {!!sizeStr && !!doneMB && (
              <Text style={s.size}>
                {doneMB} / {sizeStr}
              </Text>
            )}

            <View style={s.steps}>
              {['Жүктеу', 'Тексеру', 'Орнату'].map((label, i) => (
                <Text key={label} style={[s.stepText, step >= i && s.stepOn]}>
                  {label}
                </Text>
              ))}
            </View>
          </>
        )}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#060C18',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    overflow: 'hidden',
  },
  bgGlowTop: {
    position: 'absolute',
    top: -120,
    right: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
  },
  bgGlowBottom: {
    position: 'absolute',
    bottom: -140,
    left: -90,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(99, 102, 241, 0.10)',
  },
  card: {
    width: '100%',
    maxWidth: 370,
    backgroundColor: '#0B1424',
    borderRadius: 30,
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 22,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.22)',
    overflow: 'hidden',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 26,
    elevation: 14,
  },
  cardGlow: {
    position: 'absolute',
    top: -60,
    right: -60,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  iconOuter: {
    position: 'relative',
    width: 82,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  iconHalo: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 28,
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
  },
  iconBox: {
    width: 78,
    height: 78,
    borderRadius: 24,
    backgroundColor: '#0F1F38',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FB7185',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  badge: {
    color: '#7DD3FC',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginBottom: 8,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  sub: {
    color: '#94A3B8',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 14,
  },
  verRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(15, 31, 56, 0.9)',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.18)',
    marginBottom: 16,
  },
  verOld: { color: '#CBD5E1', fontSize: 16, fontWeight: '700' },
  verNew: { color: '#38BDF8', fontSize: 16, fontWeight: '800' },
  notesBox: {
    alignSelf: 'stretch',
    maxHeight: 150,
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#38BDF8',
    marginTop: 7,
  },
  noteText: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 20,
  },
  size: {
    color: '#8EA2C2',
    fontSize: 13,
    marginBottom: 16,
    fontWeight: '500',
  },
  btn: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#38BDF8',
    paddingVertical: 15,
    borderRadius: 16,
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.42,
    shadowRadius: 16,
    elevation: 8,
  },
  btnText: {
    color: '#031B2E',
    fontSize: 16,
    fontWeight: '800',
  },
  skipBtn: {
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 16,
  },
  skipText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  pctText: {
    color: '#38BDF8',
    fontSize: 40,
    fontWeight: '900',
    marginTop: 4,
    marginBottom: 14,
  },
  track: {
    alignSelf: 'stretch',
    height: 12,
    borderRadius: 999,
    backgroundColor: '#040912',
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.14)',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#38BDF8',
  },
  steps: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    marginTop: 6,
    marginBottom: 8,
  },
  stepText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '600',
  },
  stepOn: {
    color: '#38BDF8',
    fontWeight: '700',
  },
});