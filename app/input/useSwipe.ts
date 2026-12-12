import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder } from 'react-native';
import { shouldClaimSwipe, swipeDirection } from '../lib/swipe';

type Handlers = {
  onSwipeLeft?: () => void; // finger right-to-left
  onSwipeRight?: () => void; // finger left-to-right
  enabled?: boolean;
  reduceMotion?: boolean;
  slideIn?: boolean; // after a swipe the new content slides in (tabs); false just springs back
};

// Horizontal swipe on a whole screen area. Built on PanResponder (no native module, so it works in
// the existing dev builds). It only claims clearly sideways moves and lets children that already
// handle touches (horizontal lists, wheels) keep them. `offset` follows the finger a little so the
// swipe feels connected; spread `panHandlers` on the view and use `offset` as its translateX.
// Screen readers don't send these gestures; the tab bar and back button still work there.
export function useSwipe(handlers: Handlers) {
  // Latest handlers for the long-lived responder (the "latest ref" pattern). The refs are only read
  // inside gesture callbacks, never during render, but the lint can't tell, hence the disable below.
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const [offset] = useState(() => new Animated.Value(0));

  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    const settle = (from: number) => {
      if (latest.current.reduceMotion) {
        offset.setValue(0);
        return;
      }
      offset.setValue(from);
      Animated.spring(offset, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => latest.current.enabled !== false && shouldClaimSwipe(g.dx, g.dy),
      onPanResponderMove: (_e, g) => {
        if (latest.current.reduceMotion) return;
        const canGo = g.dx < 0 ? !!latest.current.onSwipeLeft : !!latest.current.onSwipeRight;
        offset.setValue(g.dx * (canGo ? 0.35 : 0.1)); // resist where there is nowhere to go
      },
      onPanResponderRelease: (_e, g) => {
        const dir = swipeDirection(g.dx, g.vx);
        const h = latest.current;
        const action = dir === 'left' ? h.onSwipeLeft : dir === 'right' ? h.onSwipeRight : undefined;
        if (action) {
          action();
          settle(h.slideIn === false ? g.dx * 0.35 : dir === 'left' ? 40 : -40); // new tab slides in
        } else {
          settle(g.dx * 0.35);
        }
      },
      onPanResponderTerminate: () => settle(0),
      onPanResponderTerminationRequest: () => false,
    });
  });

  return { panHandlers: responder.panHandlers, offset };
}
