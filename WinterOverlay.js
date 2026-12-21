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

function TwinkleDot({ left, top, size, color, delay, duration }) {
  const pulse = useRef(new Animated.Value(0.28)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(pulse, {
          toValue: 0.95,
          duration,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.22,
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
        s.lightDot,
        {
          left,
          top,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: pulse,
          shadowColor: color,
        },
      ]}
    />
  );
}

export default function WinterOverlay({ theme = 'dark', count = 18 }) {
  const isDark = theme === 'dark';

  const flakes = useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const far = i % 3 !== 0;
      return {
        id: i,
        x: Math.random() * W,
        size: far ? 2 + Math.random() * 1.8 : 3.8 + Math.random() * 2.2,
        opacity: isDark
          ? far ? 0.14 + Math.random() * 0.16 : 0.30 + Math.random() * 0.24
          : far ? 0.24 + Math.random() * 0.16 : 0.42 + Math.random() * 0.22,
        duration: far ? 11500 + Math.random() * 7000 : 8000 + Math.random() * 4500,
        delay: Math.random() * 5500,
        drift: (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 20),
      };
    });
  }, [count, isDark]);

  // Жоғарғы панельдегі нәзік көк-ақ қысқы жарық нүктелері
  const lights = useMemo(() => {
    const n = 9;
    return Array.from({ length: n }).map((_, i) => {
      const t = i / (n - 1);
      const arch = Math.sin(t * Math.PI) * 14;
      return {
        id: i,
        left: 18 + t * (W - 36),
        top: 6 + arch,
        size: i % 2 === 0 ? 4.5 : 3.5,
        color: isDark
          ? (i % 3 === 0 ? '#E0F2FE' : i % 3 === 1 ? '#7DD3FC' : '#A5B4FC')
          : (i % 2 === 0 ? '#38BDF8' : '#7DD3FC'),
        delay: i * 260,
        duration: 1900 + (i % 3) * 450,
      };
    });
  }, [isDark]);

  const flakeColor = isDark ? '#E0F2FE' : '#7DD3FC';

  return (
    <View style={s.root} pointerEvents="none">
      <View
        style={[
          s.auroraTop,
          { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.11)' : 'rgba(56, 189, 248, 0.08)' },
        ]}
      />
      <View
        style={[
          s.auroraAccent,
          { backgroundColor: isDark ? 'rgba(129, 140, 248, 0.09)' : 'rgba(147, 197, 253, 0.10)' },
        ]}
      />
      {lights.map((l) => (
        <TwinkleDot key={l.id} {...l} />
      ))}
      {flakes.map((f) => (
        <Flake key={f.id} {...f} color={flakeColor} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', zIndex: 10 },
  auroraTop: {
    position: 'absolute',
    top: -135,
    left: -W * 0.22,
    width: W * 1.44,
    height: 230,
    borderRadius: 999,
  },
  auroraAccent: {
    position: 'absolute',
    top: -95,
    right: -W * 0.28,
    width: W * 0.92,
    height: 175,
    borderRadius: 999,
  },
  lightDot: {
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 2,
  },
  flake: {
    position: 'absolute',
    top: 0,
  },
});
