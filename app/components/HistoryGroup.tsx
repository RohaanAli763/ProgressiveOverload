import { MaterialIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, typography } from '../theme/glass';

export default function HistoryGroup({ title, count, children, searching = false }: {
  title: string;
  count: number;
  children: React.ReactNode;
  searching?: boolean;
}) {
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
        <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={22} color={colors.muted} />
      </Pressable>
      {expanded && <View style={styles.body}>{children}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8 },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.textStrong },
  count: { ...typography.detail, fontFamily: fonts.bodySemiBold, color: colors.muted },
  body: { paddingBottom: 10, gap: 10 },
  pressed: { opacity: 0.75 },
});
