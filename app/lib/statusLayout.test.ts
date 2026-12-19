import { centerPopup, clampPopup, placeMuscleLabels, popupConnector, zoomAtPinch } from './statusLayout';

const stage = { width: 360, height: 490 };
const card = { width: 310, height: 350 };

test('a pinch over a lower leg keeps the same point between moving fingers', () => {
  const start = { x: 0, y: 0, scale: 1 };
  const leg = { x: 0.37, y: 0.83, distance: 80 };
  const next = { x: 0.4, y: 0.8, distance: 130 };
  const view = zoomAtPinch(start, leg, next);
  expect((leg.x - view.x) * view.scale).toBeCloseTo(next.x);
  expect((leg.y - view.y) * view.scale).toBeCloseTo(next.y);
  expect(zoomAtPinch(view, next, leg)).toEqual(start);
});

test('pinch limits use the actual scale and keep the camera in bounds', () => {
  const start = { x: 0, y: 0, scale: 1 };
  const top = { x: 0.5, y: 0.1, distance: 20 };
  const view = zoomAtPinch(start, top, { ...top, distance: 200 });
  expect(view.scale).toBe(1.9);
  expect((top.y - view.y) * view.scale).toBeCloseTo(top.y);
  expect(zoomAtPinch(view, top, { ...top, x: 1 }).x).toBe(0);
  expect(zoomAtPinch(start, top, { ...top, distance: 0 })).toBe(start);
});

test('cards open at the center with the full height available even for lower muscles', () => {
  const popup = centerPopup({ ...card, height: 450 }, stage);
  expect(popup).toEqual({ x: 25, y: 20, width: 310, height: 450 });
  expect(popupConnector({ x: 175, y: 480 }, popup)).toEqual({ x: 175, y: 470 });
});

test('dragging beyond either corner clamps the entire card inside the stage', () => {
  expect(clampPopup({ x: -500, y: -500 }, card, stage)).toMatchObject({ x: 8, y: 8 });
  expect(clampPopup({ x: 500, y: 500 }, card, stage)).toMatchObject({ x: 42, y: 132 });
});

test('labels in the same column keep separate rows and stay in the enclosure', () => {
  const labels = placeMuscleLabels([
    { id: 'one', x: 25, y: 120, placement: 'outside' },
    { id: 'two', x: 26, y: 126, placement: 'outside' },
    { id: 'offscreen', x: -2, y: 120, placement: 'outside' },
  ], stage.width, stage.height, () => 95);
  expect(labels.map((label) => label.anchor.id)).toEqual(['one', 'two']);
  expect(labels[0].x).toBe(8);
  expect(labels[1].y - labels[0].y).toBeGreaterThanOrEqual(29);
});

test('the upper back caption clears the shoulder when the model turns', () => {
  const [back, shoulder] = placeMuscleLabels([
    { id: 'back', placement: 'inside', x: 200, y: 130 },
    { id: 'shoulder', placement: 'outside', x: 216, y: 129 },
  ], stage.width, stage.height, id => id === 'back' ? 124 : 80);
  expect(back.x + back.width + 8).toBeLessThanOrEqual(shoulder.x);
  expect(back.attachX).toBe(back.anchor.x);
});
