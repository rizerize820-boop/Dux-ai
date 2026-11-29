import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, Linking, ActivityIndicator } from 'react-native';

const URL = 'https://api.github.com/repos/rizerize820-boop/Dux-ai/releases/latest';
const BUILD = Number(process.env.EXPO_PUBLIC_BUILD_NUMBER || 0);
const box = { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b101e', padding: 24 };

export default function UpdateGate({ children }) {
  const [checking, setChecking] = useState(true);
  const [link, setLink] = useState(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    fetch(URL, { signal: ctrl.signal })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const latest = Number(d?.tag_name?.replace('v', ''));
        const apk = d?.assets?.find(a => a.name.endsWith('.apk'));
        if (BUILD && latest > BUILD && apk) setLink(apk.browser_download_url);
      })
      .catch(() => {})
      .finally(() => { clearTimeout(timer); setChecking(false); });
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, []);

  if (checking) return <View style={box}><ActivityIndicator size="large" /></View>;
  if (!link) return children;
  return (
    <View style={box}>
      <Text style={{ color: '#fff', fontSize: 24, marginBottom: 24 }}>Жаңа нұсқа шықты</Text>
      <Pressable onPress={() => Linking.openURL(link)}
        style={{ backgroundColor: '#5b43e8', padding: 16, borderRadius: 12 }}>
        <Text style={{ color: '#fff', fontSize: 18 }}>Dux AI-ды жаңарту</Text>
      </Pressable>
    </View>
  );
}