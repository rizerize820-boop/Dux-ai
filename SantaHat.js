import React from 'react';
import { StyleSheet, View } from 'react-native';

// Логотипке киілген Аяз ата қалпағы (60px логотипке есептелген)
export default function SantaHat() {
  return (
    <View style={st.hat} pointerEvents="none">
      <View style={st.cone} />
      <View style={st.pom} />
      <View style={st.brim} />
    </View>
  );
}

const st = StyleSheet.create({
  hat: { position: 'absolute', top: -26, left: 8, width: 62, height: 42, transform: [{ rotate: '14deg' }] },
  cone: { position: 'absolute', left: 8, bottom: 8, width: 0, height: 0, borderLeftWidth: 23, borderRightWidth: 23, borderBottomWidth: 34, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: '#E11D48' },
  pom: { position: 'absolute', left: 24, top: -6, width: 14, height: 14, borderRadius: 7, backgroundColor: '#FFFFFF' },
  brim: { position: 'absolute', left: 3, bottom: 2, width: 56, height: 12, borderRadius: 6, backgroundColor: '#FFFFFF' },
});
