import { clampPopup, placeMuscleLabels, placePopup, popupConnector, popupHeightLimit } from './statusLayout';

const stage = { width: 360, height: 490 };
const card = { width: 310, height: 350 };

test('a lower muscle opens the card above it without extending the enclosure', () => {
  const anchor = { x: 175, y: 416 };
  const popup = placePopup(anchor, card, stage);
  expect(popup.y).toBe(49);
  expect(popupConnector(anchor, popup)).toEqual({ x: 175, y: 399 });
});

test('a centered muscle leaves space for its connector on a narrow stage', () => {
  const anchor = { x: 175, y: 245 };
  const height = popupHeightLimit(anchor, card.width, stage);
  const popup = placePopup(anchor, { ...card, height }, stage);
  expect(popupConnector(anchor, popup)).toEqual({ x: 175, y: 228 });
  expect(popup.y + popup.height).toBeLessThan(anchor.y);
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
