import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme, themed } from '../../accessibility/A11yContext';
import type { UndoNotice } from './UndoSnackbar';

const SHOW_MS = 2500;

// A short confirmation, e.g. "Undid set 2 of Bench Press" after a shake. A new `key` restarts it.
export default function Toast({
  notice,
  onExpire,
  bottom = 16,
}: {
  notice: UndoNotice | null;
  onExpire: () => void;
  bottom?: number;
}) {
  const theme = useTheme();
  const styles = useStyles();
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(onExpire, SHOW_MS);
    return () => clearTimeout(id);
    // Restart only for a new notice, not when the parent re-renders with a new callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notice?.key]);

  if (!notice) return null;

  return (
    <View style={[styles.bar, { bottom }]} pointerEvents="none" accessibilityLiveRegion="polite">
      <MaterialIcons name="undo" size={20} color={theme.accent} />
      <Text style={styles.text} numberOfLines={2}>
        {notice.message}
      </Text>
    </View>
  );
}

const useStyles = themed((theme) =>
  StyleSheet.create({
    bar: {
      position: 'absolute',
      left: 14,
      right: 14,
      zIndex: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderRadius: 999,
      backgroundColor: theme.raised,
      borderWidth: 1,
      borderColor: theme.raised,
      shadowColor: theme.bg,
      shadowOpacity: 0.5,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 8,
    },
    text: { flex: 1, color: theme.text, fontSize: 14, fontFamily: 'Montserrat_700Bold' },
  })
);
