import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Қысқы түнгі қала: [сол жақ %, ені %, биіктігі, төбесі күмбез бе]
const HOUSES = [[0, 15, 62, 0], [14, 12, 86, 0], [25, 17, 54, 0], [41, 18, 94, 1], [58, 13, 66, 0], [70, 16, 80, 0], [85, 15, 56, 0]];
const STARS = [[8, 22], [22, 44], [36, 18], [66, 30], [80, 16], [92, 48]];

export default function WinterHero({ theme }) {
  const dark = theme === 'dark';
  const glow = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 0.55, duration: 1800, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 1, duration: 1800, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [glow]);
  const wall = dark ? '#101F3C' : '#3E5C86';
  const snow = dark ? '#B9CCE8' : '#FFFFFF';
  return (
    <View style={[st.sky, { backgroundColor: dark ? '#17315C' : '#A9C8EA' }]}>
      {STARS.map(([x, y], i) => <View key={i} style={[st.star, { left: x + '%', top: y }]} />)}
      <View style={st.moon} />
      <Ionicons name="snow" size={14} color="#FFFFFF" style={{ position: 'absolute', left: '30%', top: 34, opacity: 0.8 }} />
      <Ionicons name="snow" size={20} color="#FFFFFF" style={{ position: 'absolute', left: '74%', top: 56, opacity: 0.6 }} />
      {HOUSES.map(([x, w, h, dome], i) => (
        <View key={i} style={{ position: 'absolute', bottom: 14, left: x + '%', width: w + '%', height: h }}>
          {dome ? <View style={{ position: 'absolute', top: -20, alignSelf: 'center', width: 36, height: 40, borderRadius: 18, backgroundColor: wall }} /> : null}
          <View style={{ flex: 1, backgroundColor: wall, borderTopWidth: 5, borderTopColor: snow, borderTopLeftRadius: 6, borderTopRightRadius: 6 }}>
            <Animated.View style={[st.windows, i % 2 ? { opacity: glow } : null]}>
              {Array.from({ length: h > 70 ? 6 : 4 }).map((_, j) => <View key={j} style={st.win} />)}
            </Animated.View>
          </View>
        </View>
      ))}
      <View style={[st.ground, { backgroundColor: snow }]} />
    </View>
  );
}

const st = StyleSheet.create({
  sky: { alignSelf: 'stretch', height: 176, borderRadius: 28, overflow: 'hidden' },
  star: { position: 'absolute', width: 3, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF' },
  moon: { position: 'absolute', top: 18, right: '18%', width: 30, height: 30, borderRadius: 15, backgroundColor: '#EAF4FF' },
  windows: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 7, paddingTop: 10 },
  win: { width: 6, height: 9, borderRadius: 1.5, backgroundColor: '#FFC86B' },
  ground: { position: 'absolute', left: '-10%', right: '-10%', bottom: -30, height: 48, borderRadius: 999 },
});
