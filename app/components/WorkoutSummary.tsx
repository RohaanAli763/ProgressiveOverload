import { useTheme, themed } from '../accessibility/A11yContext';
import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { formatClock, formatThousands, spokenDuration, type SessionSummary } from '../lib/session';
import { GlassButton, Sheen } from './ui/Glass';

// End-of-workout card: the payoff moment. Big numbers, one button.
export default function WorkoutSummary({
  summary,
  dayName,
  prCount,
  onClose,
}: {
  summary: SessionSummary | null;
  dayName: string;
  prCount: number;
  onClose: () => void;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const stats = summary
    ? [
        { key: 'time', icon: 'timer', value: formatClock(summary.durationSec), label: 'TIME', spoken: spokenDuration(summary.durationSec) },
        { key: 'sets', icon: 'check-circle', value: String(summary.sets), label: 'SETS', spoken: `${summary.sets} sets` },
        { key: 'volume', icon: 'fitness-center', value: `${formatThousands(summary.volume)}`, label: 'KG LIFTED', spoken: `${formatThousands(summary.volume)} kilograms lifted` },
        { key: 'improved', icon: 'trending-up', value: String(summary.improvedSets), label: 'BEAT LAST TIME', spoken: `${summary.improvedSets} sets beat last time` },
      ] as const
    : [];

  return (
    <Modal visible={!!summary} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Sheen radius={28} />
          <View style={styles.trophy}>
            <MaterialIcons name="emoji-events" size={40} color={theme.warn} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            Workout done
          </Text>
          <Text style={styles.subtitle}>
            {dayName}
            {summary ? ` · ${summary.exercises} ${summary.exercises === 1 ? 'exercise' : 'exercises'}` : ''}
          </Text>

          {prCount > 0 && (
            <View style={styles.prRow} accessible accessibilityLabel={`${prCount} new personal ${prCount === 1 ? 'record' : 'records'}`}>
              <MaterialIcons name="emoji-events" size={18} color={theme.warn} />
              <Text style={styles.prText}>
                {prCount} NEW {prCount === 1 ? 'PR' : 'PRS'}
              </Text>
            </View>
          )}

          <View style={styles.grid}>
            {stats.map((st) => (
              <View key={st.key} style={styles.stat} accessible accessibilityLabel={st.spoken}>
                <MaterialIcons name={st.icon} size={18} color={theme.accent} />
                <Text style={styles.statValue} maxFontSizeMultiplier={1.4}>
                  {st.value}
                </Text>
                <Text style={styles.statLabel}>{st.label}</Text>
              </View>
            ))}
          </View>

          <GlassButton
            label="Done"
            icon="check"
            variant="primary"
            size="lg"
            onPress={onClose}
            accessibilityLabel="Done, back to workouts"
            style={styles.btn}
            textStyle={styles.btnText}
          />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    backgroundColor: theme.bg,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: 22,
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  trophy: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.warnFill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  title: {
    color: theme.text,
    fontSize: 28,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -0.5,
    marginTop: 8,
  },
  subtitle: { color: theme.muted, fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular', marginBottom: 8 },
  prRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: theme.warnFill,
    borderWidth: 1,
    borderColor: 'transparent',
    marginBottom: 8,
  },
  prText: { color: theme.warn, fontSize: 13, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 0.8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%', marginBottom: 8 },
  stat: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: theme.raised,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: 16,
    alignItems: 'center',
    gap: 4,
  },
  statValue: { color: theme.text, fontSize: 26, fontFamily: 'Montserrat_900Black' },
  statLabel: { color: theme.muted, fontSize: 10, fontFamily: 'Montserrat_700Bold', letterSpacing: 0.8 },
  btn: { alignSelf: 'stretch', marginTop: 4 },
  btnText: { fontSize: 16, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 0.6 },
}));
