import React, { lazy, Suspense, useCallback, useRef, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { requireOptionalNativeModule } from 'expo';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useA11y } from '../accessibility/A11yContext';
import { ProgressCard } from '../components/anatomy/ProgressCard';
import type { PickMuscle } from '../components/anatomy/StatusModel';
import { StatusLabels, type ModelPoint, type MuscleAnchor } from '../components/anatomy/StatusLabels';
import {
  muscleIds, muscleNames, sampleProgress, statusColors, statusLabels, type Muscle, type ProgressStatus,
} from '../components/anatomy/statusData';
import { colors, fonts, glass, radii, TAB_SCREEN_BOTTOM_PADDING, typography } from '../theme/glass';
import { clampPopup, placePopup, popupConnector, popupHeightLimit, type Point } from '../lib/statusLayout';

const progress = Object.fromEntries(muscleIds.map((id) => [id, sampleProgress(id)])) as Record<Muscle, ReturnType<typeof sampleProgress>>;
const statuses = Object.fromEntries(muscleIds.map((id) => [id, progress[id].status])) as Record<Muscle, ProgressStatus>;
const STAGE_HEIGHT = 490;
const clampZoom = (value: number) => Math.max(0.85, Math.min(1.9, value));
const StatusViewer = lazy(() => import('../components/anatomy/StatusModel'));

class ModelBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <View style={styles.center}><Text style={styles.muted}>
      The 3D view is unavailable.
    </Text></View> : this.props.children;
  }
}

export default function Status() {
  const { colors: palette } = useA11y();
  const hasGraphics = Platform.OS === 'web' || !!requireOptionalNativeModule('ExpoGL');
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(320);
  const [cardHeight, setCardHeight] = useState(355);
  const [showLabels, setShowLabels] = useState(false);
  const [projection, setProjection] = useState<{ labels: MuscleAnchor[]; selected: Point | null }>({ labels: [], selected: null });
  const [gestureActive, setGestureActive] = useState(false);
  const [selection, select] = useState<{ id: Muscle; anchor: Point; point: ModelPoint } | null>(null);
  const [cardPosition, setCardPosition] = useState<Point | null>(null);
  const picker = useRef<PickMuscle | null>(null);
  const drag = useRef<{ start: Point; origin: Point } | null>(null);
  const registerPick = useCallback((pick: PickMuscle | null) => { picker.current = pick; }, []);
  const onProject = useCallback((labels: MuscleAnchor[], selected: Point | null) => {
    setProjection((current) => !labels.length && !selected && !current.labels.length && !current.selected
      ? current : { labels, selected });
  }, []);
  const openProgress = useCallback((id: Muscle, anchor: Point, point: ModelPoint) => {
    setCardPosition(null);
    setProjection((current) => ({ ...current, selected: null }));
    select({ id, anchor, point });
  }, []);

  // Picker is read by gesture callbacks after the responder has been created.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    let lastX = 0;
    let pinch = 0;
    let moved = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (_event, gesture) => {
        lastX = gesture.x0;
        pinch = 0;
        moved = false;
        setGestureActive(true);
      },
      onPanResponderMove: (event, gesture) => {
        const [a, b] = event.nativeEvent.touches;
        if (a && b) {
          const distance = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
          if (pinch > 0 && distance > 0) {
            const ratio = distance / pinch;
            setZoom((current) => clampZoom(current * ratio));
          }
          pinch = distance;
          moved = true;
          return;
        }
        if (pinch > 0) {
          pinch = 0;
          lastX = gesture.moveX;
          return;
        }
        if (!moved && Math.hypot(gesture.dx, gesture.dy) < 7) return;
        moved = true;
        const delta = gesture.moveX - lastX;
        lastX = gesture.moveX;
        setRotation((current) => (current + delta * 0.012) % (2 * Math.PI));
      },
      onPanResponderRelease: (event) => {
        setGestureActive(false);
        if (moved) return;
        const { locationX: x, locationY: y } = event.nativeEvent;
        const hit = picker.current?.(x, y);
        if (hit) openProgress(hit.id, { x, y }, hit.point);
        else select(null);
      },
      onPanResponderTerminate: () => setGestureActive(false),
      onPanResponderTerminationRequest: () => false,
    });
  });
  const stage = { width, height: STAGE_HEIGHT };
  const cardWidth = Math.min(width - 16, 310);
  const heightLimit = selection ? popupHeightLimit(selection.anchor, cardWidth, stage) : STAGE_HEIGHT - 16;
  const cardSize = { width: cardWidth, height: Math.min(cardHeight, heightLimit) };
  const anchor = selection ? projection.selected ?? selection.anchor : null;
  const popup = anchor ? cardPosition ? clampPopup(cardPosition, cardSize, stage) : placePopup(anchor, cardSize, stage) : null;
  const connector = anchor && popup ? popupConnector(anchor, popup) : null;
  const stopDrag = () => { drag.current = null; setGestureActive(false); };
  const moveCard = (event: GestureResponderEvent) => {
    if (!drag.current) return;
    const { start, origin } = drag.current;
    const { pageX, pageY } = event.nativeEvent;
    setCardPosition(clampPopup({ x: origin.x + pageX - start.x, y: origin.y + pageY - start.y }, cardSize, stage));
  };
  const setView = (angle: number) => setRotation(angle);
  const control = (label: string, icon: React.ComponentProps<typeof MaterialIcons>['name'], onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.pressed]}>
      <MaterialIcons name={icon} color={palette.text} size={19} />
      <Text style={[styles.small, { color: palette.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView scrollEnabled={!gestureActive} contentContainerStyle={styles.content}>
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]}>Training status</Text>
        <Text style={[styles.muted, { color: palette.muted }]}>Drag to turn. Pinch to zoom. Tap a muscle for progress.</Text>
      </View>
        <View testID="status-enclosure" style={styles.stage} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <View style={[StyleSheet.absoluteFill, styles.canvasClip]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {hasGraphics ? <ModelBoundary>
              <Suspense fallback={<View style={styles.center}><Text style={styles.muted}>Loading 3D model…</Text></View>}>
                <StatusViewer rotation={rotation} zoom={zoom} selected={selection?.id ?? null}
                  statuses={statuses} registerPick={registerPick} showLabels={showLabels}
                  selectedPoint={selection?.point} onProject={onProject} />
              </Suspense>
            </ModelBoundary> : <View style={styles.center}><Text style={styles.muted}>
              Update the development build to use the 3D model.
            </Text></View>}
          </View>
          {hasGraphics && <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />}
          {showLabels && <StatusLabels anchors={projection.labels} width={width} height={STAGE_HEIGHT} onSelect={openProgress} />}
          <View style={styles.legend} pointerEvents="none">
            {(Object.keys(statusLabels) as ProgressStatus[]).map((status) => (
              <View key={status} style={styles.legendItem}>
                <View style={[styles.dot, { backgroundColor: statusColors[status] }]} />
                <Text style={[styles.small, { color: palette.text }]}>{statusLabels[status]}</Text>
              </View>
            ))}
          </View>
          {hasGraphics && <Pressable accessibilityRole="button" accessibilityLabel="Labels" accessibilityState={{ selected: showLabels }}
            onPress={() => setShowLabels(!showLabels)}
            style={({ pressed }) => [styles.labelsToggle, showLabels && styles.labelsActive, pressed && styles.pressed]}>
            <Text style={[styles.small, { color: palette.text }]}>Labels</Text>
          </Pressable>}
          {hasGraphics && <View style={styles.toolbar} pointerEvents="box-none">
            {control('Front', 'accessibility-new', () => setView(0))}
            {control('Back', 'flip-camera-android', () => setView(Math.PI))}
            {control('Zoom out', 'remove', () => setZoom((current) => clampZoom(current - 0.2)))}
            {control('Zoom in', 'add', () => setZoom((current) => clampZoom(current + 0.2)))}
          </View>}
          {anchor && connector && <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <Svg width={width} height={STAGE_HEIGHT}>
              <Line x1={anchor.x} y1={anchor.y} x2={connector.x} y2={connector.y} stroke="#e0e3e7" strokeWidth={1} />
            </Svg>
          </View>}
          {selection && popup && <View testID="status-popup"
            style={[styles.popup, { top: popup.y, left: popup.x, width: popup.width }]}
            onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}>
              <ProgressCard key={selection.id} title={muscleNames[selection.id]} progress={progress[selection.id]}
                sample maxHeight={heightLimit} onClose={() => select(null)} dragHandlers={{
                  onStartShouldSetResponder: () => true,
                  onResponderGrant: (event) => {
                    const { pageX, pageY } = event.nativeEvent;
                    drag.current = { start: { x: pageX, y: pageY }, origin: popup };
                    setGestureActive(true);
                  },
                  onResponderMove: moveCard,
                  onResponderRelease: stopDrag,
                  onResponderTerminate: stopDrag,
                  onResponderTerminationRequest: () => false,
                }} />
          </View>}
        </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 700, alignSelf: 'center', gap: 10, paddingBottom: TAB_SCREEN_BOTTOM_PADDING },
  intro: { gap: 4 },
  heading: { fontFamily: fonts.extraBold, fontSize: 23, lineHeight: 29 },
  muted: { ...typography.detail, color: colors.muted },
  small: { ...typography.caption, fontFamily: fonts.bold },
  legend: { position: 'absolute', left: 12, top: 12, gap: 3 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  stage: { height: STAGE_HEIGHT, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: '#101012' },
  canvasClip: { borderRadius: radii.lg, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  toolbar: { position: 'absolute', left: 0, right: 0, bottom: 8, flexDirection: 'row', justifyContent: 'center', gap: 5 },
  control: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, minHeight: 48, backgroundColor: glass.fillPressed, borderRadius: radii.sm },
  labelsToggle: { position: 'absolute', right: 10, top: 10, minHeight: 40, borderRadius: radii.sm, backgroundColor: glass.fillPressed, paddingHorizontal: 13, justifyContent: 'center' },
  labelsActive: { backgroundColor: glass.accentFill },
  popup: { position: 'absolute', zIndex: 2, borderRadius: radii.lg, overflow: 'hidden' },
  pressed: { opacity: 0.75 },
});
