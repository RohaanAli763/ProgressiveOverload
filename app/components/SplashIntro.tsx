import { themed } from '../accessibility/A11yContext';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { AppBackground } from './ui/Glass';

// Takes over from the native splash screen (same logo, same size, same background, so the
// hand-off is seamless), then the logo settles into a glass badge, the name fades in and the
// whole layer fades away to reveal the app. ~1s; with reduce motion it is a short fade only.
// It never blocks touches and is hidden from screen readers (purely decorative).
export default function SplashIntro({ reduceMotion, onDone }: { reduceMotion: boolean; onDone: () => void }) {
  const styles = useStyles();
  const [layer] = useState(() => new Animated.Value(1));
  const [badge] = useState(() => new Animated.Value(0));
  const [logoScale] = useState(() => new Animated.Value(1));
  const [name] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const fadeOut = Animated.timing(layer, {
      toValue: 0,
      duration: reduceMotion ? 180 : 320,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    const anim = reduceMotion
      ? Animated.sequence([Animated.delay(150), fadeOut])
      : Animated.sequence([
          Animated.parallel([
            Animated.timing(logoScale, { toValue: 0.6, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
            Animated.timing(badge, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          ]),
          Animated.timing(name, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.delay(260),
          fadeOut,
        ]);
    anim.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => anim.stop();
    // Runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.root, { opacity: layer }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: badge }]}>
        <AppBackground />
      </Animated.View>
      <View style={styles.center}>
        <Animated.View
          style={[
            styles.badge,
            { opacity: badge, transform: [{ scale: badge.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] },
          ]}
        />
        <Animated.View style={{ transform: [{ scale: logoScale }] }}>
          <Image source={require('../../assets/splash-logo.png')} style={styles.logo} />
        </Animated.View>
      </View>
      <Animated.Text
        style={[
          styles.name,
          { opacity: name, transform: [{ translateY: name.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
        ]}
      >
        GymYaki
      </Animated.Text>
    </Animated.View>
  );
}

const LOGO = 180; // must match imageWidth of the expo-splash-screen plugin in app.json

const useStyles = themed(theme => StyleSheet.create({
  root: { backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  center: { width: LOGO, height: LOGO, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 44,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: theme.border,
  },
  logo: { width: LOGO, height: LOGO },
  name: {
    position: 'absolute',
    top: '50%',
    marginTop: 92,
    color: theme.text,
    fontSize: 30,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -0.5,
  },
}));
