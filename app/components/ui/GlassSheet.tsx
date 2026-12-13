import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useA11y, useTheme, themed } from '../../accessibility/A11yContext';
import { fonts, glass, radii } from '../../theme/glass';
import { Sheen } from './Glass';

// Bottom sheet with a frosted panel, grab handle and dimmed backdrop (tap outside or Back closes).
// Sheets sit at the bottom, in thumb reach (Fitts's law), instead of centered dialogs.
export default function GlassSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  style,
  closeLabel = 'Close',
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  closeLabel?: string;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const { prefs } = useA11y();
  const hc = prefs.highContrast;
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={prefs.reduceMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: hc ? 'rgba(0,0,0,0.85)' : glass.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />
        <View
          style={[
            styles.sheet,
            hc ? hcStyles.sheet : null,
            { paddingBottom: Math.max(insets.bottom, 12) + 12 },
            style,
          ]}
          accessibilityViewIsModal
        >
          {!hc && <Sheen radius={radii.xl} />}
          <View style={[styles.handle, hc && { backgroundColor: '#d0d7de' }]} />
          {title ? (
            <View style={styles.header}>
              <Text style={[styles.title, hc && { color: theme.text }]} accessibilityRole="header">
                {title}
              </Text>
              {subtitle ? <Text style={[styles.subtitle, hc && { color: '#d0d7de' }]}>{subtitle}</Text> : null}
            </View>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    marginHorizontal: 8,
    marginBottom: 8,
    paddingHorizontal: 18,
    paddingTop: 10,
    borderRadius: radii.xl,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
    maxHeight: '88%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: theme.border,
    marginBottom: 12,
  },
  header: { gap: 4, marginBottom: 14 },
  title: { color: theme.text, fontSize: 20, fontFamily: fonts.black, letterSpacing: -0.2 },
  subtitle: { color: theme.muted, fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 19 },
}));

const hcStyles = StyleSheet.create({
  sheet: { backgroundColor: '#000000', borderColor: '#d0d7de', borderTopColor: '#d0d7de' },
});
