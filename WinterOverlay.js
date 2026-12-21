import React, { useEffect, useMemo, useRef } from 'react';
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
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity,
          backgroundColor: color,
          transform: [{ translateY }, { translateX }],
        },
      ]}
    />
  );
}

function GarlandBulb({ left, color, delay, duration, size }) {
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
          width: size,
          height: size * 0.72,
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

export default function WinterOverlay({ theme = 'dark', count = 22 }) {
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
    const n = 15;
    const darkColors = ['#38BDF8', '#FBBF24', '#FB7185', '#A5F3FC'];
    const lightColors = ['#0284C7', '#F59E0B', '#F43F5E', '#38BDF8'];
    const palette = isDark ? darkColors : lightColors;
    const step = W / n;
    return Array.from({ length: n }).map((_, i) => ({
      id: i,
      left: i * step + step * 0.25,
      size: i % 2 === 0 ? 11 : 9,
      color: palette[i % palette.length],
      delay: (i % 4) * 280,
      duration: 1500 + (i % 3) * 400,
    }));
  }, [isDark]);

  const flakeColor = isDark ? '#E0F2FE' : '#7DD3FC';

  return (
    <View style={s.root} pointerEvents="none">
      {/* Жұмсақ қысқы мерекелік сәуле (қызыл-көк / aurora glow) */}
      <View
        style={[
          s.glowCenter,
          { backgroundColor: isDark ? 'rgba(225, 29, 72, 0.10)' : 'rgba(56, 189, 248, 0.09)' },
        ]}
      />
      <View
        style={[
          s.glowSide,
          { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.11)' : 'rgba(147, 197, 253, 0.10)' },
        ]}
      />
      {/* Жоғарғы гирлянда */}
      <View style={s.garlandRow}>
        {bulbs.map((b) => (
          <GarlandBulb key={b.id} {...b} />
        ))}
      </View>
      {/* 2 қабатты баяу қар */}
      {flakes.map((f) => (
        <Flake key={f.id} {...f} color={flakeColor} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', zIndex: 10 },
  glowCenter: {
    position: 'absolute',
    top: -130,
    left: W * 0.05,
    width: W * 0.9,
    height: 240,
    borderRadius: 999,
  },
  glowSide: {
    position: 'absolute',
    top: -110,
    right: -W * 0.25,
    width: W * 0.95,
    height: 210,
    borderRadius: 999,
  },
  garlandRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 16,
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
