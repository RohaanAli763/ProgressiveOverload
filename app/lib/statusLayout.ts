export type Point = { x: number; y: number };
export type Rect = Point & { width: number; height: number };
export type LabelAnchor = Point & { id: string; placement: 'inside' | 'outside' };

const inset = 8;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

// x and y are the camera crop's top-left corner in fractions of the unzoomed view.
export type StatusZoom = Point & { scale: number };
export type Pinch = Point & { distance: number };

export function zoomAtPinch(view: StatusZoom, before: Pinch, after: Pinch): StatusZoom {
  if (before.distance <= 0 || after.distance <= 0) return view;
  const scale = clamp(view.scale * after.distance / before.distance, 0.85, 1.9);
  const limit = 1 - 1 / scale;
  const origin = (axis: 'x' | 'y') => clamp(
    view[axis] + before[axis] / view.scale - after[axis] / scale,
    Math.min(0, limit), Math.max(0, limit),
  );
  return { scale, x: origin('x'), y: origin('y') };
}

export function clampPopup(point: Point, card: { width: number; height: number }, stage: { width: number; height: number }): Rect {
  return {
    ...card,
    x: clamp(point.x, inset, stage.width - card.width - inset),
    y: clamp(point.y, inset, stage.height - card.height - inset),
  };
}

export function popupConnector(anchor: Point, card: Rect): Point {
  return {
    x: clamp(anchor.x, card.x, card.x + card.width),
    y: clamp(anchor.y, card.y, card.y + card.height),
  };
}

export function centerPopup(card: { width: number; height: number }, stage: { width: number; height: number }): Rect {
  return clampPopup({ x: (stage.width - card.width) / 2, y: (stage.height - card.height) / 2 }, card, stage);
}

export function placeMuscleLabels<T extends LabelAnchor>(
  anchors: readonly T[], width: number, height: number,
  labelWidth: (id: T['id']) => number, labelOffset?: (id: T['id']) => Point | undefined,
) {
  const bottom = height - 60;
  const columns: T[][] = [[], [], []];
  for (const anchor of anchors) {
    if (anchor.x < 4 || anchor.x > width - 4 || anchor.y < 44 || anchor.y > bottom + 6) continue;
    columns[anchor.placement === 'inside' ? 1 : anchor.x < width / 2 ? 0 : 2].push(anchor);
  }
  const labels = columns.flatMap((column, index) => {
    const sorted = column.sort((a, b) => a.y - b.y);
    let previousY = 15;
    return sorted.map((anchor, row) => {
      const w = Math.min(labelWidth(anchor.id), width - 2 * inset);
      const offset = labelOffset?.(anchor.id);
      const left = index === 0 ? anchor.x - w - 17 : index === 2 ? anchor.x + 17 : anchor.x - w / 2;
      const x = clamp(left + (offset?.x ?? 0), inset, width - w - inset);
      const y = clamp(anchor.y - (index === 1 ? 36 : 28) + (offset?.y ?? 0),
        previousY + 29, bottom - 30 - (sorted.length - row - 1) * 29);
      previousY = y;
      const underlineY = y + 23;
      const attachX = index === 0 ? x + w : index === 2 ? x : clamp(anchor.x, x + 4, x + w - 4);
      return { anchor, x, y, width: w, underlineY, attachX };
    });
  });
  // At oblique angles a long central label can run into an outside label.
  // Keep its leader anchored to the muscle while fitting the text between neighbors.
  for (const label of labels) {
    if (label.anchor.placement !== 'inside') continue;
    let left = inset;
    let right = width - inset;
    for (const other of labels) {
      if (other.anchor.placement === 'inside' || Math.abs(other.y - label.y) >= 27) continue;
      if (other.anchor.x < width / 2) left = Math.max(left, other.x + other.width + inset);
      else right = Math.min(right, other.x - inset);
    }
    if (right - left < label.width) continue;
    label.x = clamp(label.x, left, right - label.width);
    label.attachX = clamp(label.anchor.x, label.x + 4, label.x + label.width - 4);
  }
  return labels;
}
