import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';

const { width: W, height: H } = Dimensions.get('window');

function Flake({ x, size, opacity, duration, delay, drift }) {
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
    outputRange: [-20, H + 20],
  });
  const translateX = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, drift, -drift * 0.4],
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
          transform: [{ translateY }, { translateX }],
        },
      ]}
    />
  );
}

export default function WinterOverlay({ count = 20 }) {
  const flakes = useMemo(() => {
    return Array.from({ length: count }).map((_, i) => {
      const far = i % 3 !== 0; // 2/3 артқы ұсақ қабат, 1/3 алдыңғы жұмсақ қабат
      return {
        id: i,
        x: Math.random() * W,
        size: far ? 2 + Math.random() * 2 : 4 + Math.random() * 2.5,
        opacity: far ? 0.16 + Math.random() * 0.18 : 0.35 + Math.random() * 0.25,
        duration: far ? 11000 + Math.random() * 7000 : 7500 + Math.random() * 4500,
        delay: Math.random() * 6000,
        drift: (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 22),
      };
    });
  }, [count]);

  return (
    <View style={s.root} pointerEvents="none">
      <View style={s.auroraTop} />
      <View style={s.auroraAccent} />
      {flakes.map((f) => (
        <Flake key={f.id} {...f} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', zIndex: 1 },
  auroraTop: {
    position: 'absolute',
    top: -120,
    left: -W * 0.2,
    width: W * 1.4,
    height: 240,
    borderRadius: 999,
    backgroundColor: 'rgba(56, 189, 248, 0.10)',
  },
  auroraAccent: {
    position: 'absolute',
    top: -90,
    right: -W * 0.25,
    width: W * 0.9,
    height: 180,
    borderRadius: 999,
    backgroundColor: 'rgba(129, 140, 248, 0.08)',
  },
  flake: {
    position: 'absolute',
    top: 0,
    backgroundColor: '#E0F2FE',
  },
});
