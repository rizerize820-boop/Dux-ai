import React, { useEffect, useMemo, useRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';

const { width: W, height: H } = Dimensions.get('window');

function Flake({ x, size, opacity, duration, delay, drift, color }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(anim, {
          toValue: 1,
          duration,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
        Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [anim, delay, duration]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-18, H + 18],
  });
  const translateX = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, drift, -drift * 0.45],
  });

  return (
    <Animated.View
      style={[
        s.flake,
        {
          left: x,
          opacity,
          transform: [{ translateY }, { translateX }],
        },
      ]}>
      {size > 3.6 ? (
        <Ionicons name="snow" size={size * 2.6} color={color} />
      ) : (
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
      )}
    </Animated.View>
  );
}

// Төрт доға болып салбыраған сым
const sag = (t) => 2 + Math.sin(((t * 4) % 1) * Math.PI) * 9;

function GarlandBulb({ left, top, color, delay, duration, size }) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(pulse, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.35,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, delay, duration]);

  return (
    <Animated.View
      style={[
        s.bulb,
        {
          left,
          top,
          width: size,
          height: size * 1.35,
          borderBottomLeftRadius: size,
          borderBottomRightRadius: size,
          borderTopLeftRadius: size * 0.3,
          borderTopRightRadius: size * 0.3,
          backgroundColor: color,
          opacity: pulse,
          shadowColor: color,
        },
      ]}
    />
  );
}

export default function WinterOverlay({ theme = 'dark', count = 48, snow = true }) {
  const isDark = theme === 'dark';

  const flakes = useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const far = i % 3 !== 0;
      return {
        id: i,
        x: Math.random() * W,
        size: far ? 2 + Math.random() * 1.8 : 3.6 + Math.random() * 2.2,
        opacity: isDark
          ? far ? 0.16 + Math.random() * 0.16 : 0.34 + Math.random() * 0.28
          : far ? 0.24 + Math.random() * 0.16 : 0.44 + Math.random() * 0.22,
        duration: far ? 11000 + Math.random() * 6500 : 7500 + Math.random() * 4500,
        delay: Math.random() * 5500,
        drift: (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 20),
      };
    });
  }, [count, isDark]);

  // Мерекелік жоғарғы гирлянда (нәзік, тыныс алатын анимациямен)
  const bulbs = useMemo(() => {
    const palette = (isDark ? ['#FF4D5E', '#FFC857', '#4ADE80', '#60A5FA'] : ['#E11D48', '#F59E0B', '#16A34A', '#2563EB']);
    return Array.from({ length: 16 }).map((_, i) => ({
      id: i,
      left: (i + 0.5) * (W / 16) - 4,
      top: sag((i + 0.5) / 16),
      size: 8,
      color: palette[i % 4],
      delay: (i % 4) * 280,
      duration: 1500 + (i % 3) * 400,
    }));
  }, [isDark]);

  const flakeColor = isDark ? '#FFFFFF' : '#8FB4D6';

  return (
    <View style={s.root} pointerEvents="none">
      {/* Гирлянда сымы */}
      {Array.from({ length: 48 }).map((_, i) => (
        <View key={'w' + i} style={{ position: 'absolute', left: (i * W) / 48, top: sag((i + 0.5) / 48), width: W / 48 + 1, height: 1.5, backgroundColor: isDark ? '#5B6C92' : '#7A8CA8' }} />
      ))}
      <View style={s.garlandRow}>
        {bulbs.map((b) => (
          <GarlandBulb key={b.id} {...b} />
        ))}
      </View>
      {[[W * 0.035, 110], [W * 0.09, 64], [W * 0.91, 52], [W * 0.965, 96]].map(([x, len]) => (
        <View key={x} style={{ position: 'absolute', left: x, top: 0, width: 1, height: len, backgroundColor: 'rgba(125, 172, 230, 0.55)' }}>
          {[0.55, 1].map((k) => (
            <View key={k} style={{ position: 'absolute', left: -3, top: len * k - 6, width: 7, height: 9, borderRadius: 4, backgroundColor: k < 1 ? '#FFC857' : '#FF4D5E', shadowColor: '#FFC857', shadowOpacity: 0.9, shadowRadius: 8 }} />
          ))}
        </View>
      ))}
      {/* 2 қабатты баяу қар */}
      {snow && flakes.map((f) => (
        <Flake key={f.id} {...f} color={flakeColor} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', zIndex: 10 },
  garlandRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 30,
  },
  bulb: {
    position: 'absolute',
    top: 0,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.85,
    shadowRadius: 8,
    elevation: 4,
  },
  flake: {
    position: 'absolute',
    top: 0,
  },
});
