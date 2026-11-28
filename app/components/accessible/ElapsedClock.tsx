import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatClock, spokenDuration } from '../../lib/session';

// Workout duration shown in the header. Ticks on its own so the rest of the screen doesn't re-render every second.
export default function ElapsedClock({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const sec = (now - startedAt) / 1000;

  return (
    <View style={styles.pill} accessible accessibilityLabel={`Workout time ${spokenDuration(sec)}`}>
      <View style={styles.dot} />
      <Text style={styles.text}>{formatClock(sec)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: 99,
    backgroundColor: 'rgba(46, 160, 67, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(63, 185, 80, 0.5)',
    borderTopColor: 'rgba(120, 220, 140, 0.6)',
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3fb950' },
  text: { color: '#f0f6fc', fontSize: 14, fontFamily: 'Montserrat_800ExtraBold', fontVariant: ['tabular-nums'] },
});
