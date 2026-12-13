import React, { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useA11y } from '../../accessibility/A11yContext';

export function Reveal({ children, delay = 0, fill = false }: { children: React.ReactNode; delay?: number; fill?: boolean }) {
  const { prefs, screenReaderOn } = useA11y();
  const [progress] = useState(() => new Animated.Value(0));
  const skip = prefs.reduceMotion || screenReaderOn;
  useEffect(() => {
    if (skip) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 260, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, delay, skip]);
  return (
    <Animated.View style={[fill && {flex: 1}, !skip && {
      opacity: progress,
      transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
    }]}>
      {children}
    </Animated.View>
  );
}
