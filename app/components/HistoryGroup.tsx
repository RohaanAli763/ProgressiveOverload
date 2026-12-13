import { Reveal } from './ui/Reveal';
import { useTheme, themed } from '../accessibility/A11yContext';
import { MaterialIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, typography } from '../theme/glass';

export default function HistoryGroup({ title, count, children, searching = false }: {
  title: string;
  count: number;
  children: React.ReactNode;
  searching?: boolean;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [hiddenInSearch, setHiddenInSearch] = useState(false);
  const expanded = searching ? !hiddenInSearch : open;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${count} ${count === 1 ? 'exercise' : 'exercises'}`}
        accessibilityState={{ expanded }}
        onPress={() => searching ? setHiddenInSearch(!hiddenInSearch) : setOpen(!open)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.count}>{count}</Text>
        <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={22} color={theme.muted} />
      </Pressable>
      {expanded && <Reveal><View style={styles.body}>{children}</View></Reveal>}
    </View>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8 },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: theme.text },
  count: { ...typography.detail, fontFamily: fonts.bodySemiBold, color: theme.muted },
  body: { paddingBottom: 10, gap: 10 },
  pressed: { opacity: 0.75 },
}));
