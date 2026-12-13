import { centerPopup, clampPopup, placeMuscleLabels, popupConnector } from './statusLayout';

const stage = { width: 360, height: 490 };
const card = { width: 310, height: 350 };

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
