import { themed } from '../../accessibility/A11yContext';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatClock, spokenDuration } from '../../lib/session';

// Workout duration shown in the header. Ticks on its own so the rest of the screen doesn't re-render every second.
export default function ElapsedClock({ startedAt }: { startedAt: number }) {
  const styles = useStyles();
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

const useStyles = themed(theme => StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: 99,
    backgroundColor: theme.actionFill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.actionBright },
  text: { color: theme.text, fontSize: 14, fontFamily: 'Montserrat_800ExtraBold', fontVariant: ['tabular-nums'] },
}));
