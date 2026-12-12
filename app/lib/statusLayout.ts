export type Point = { x: number; y: number };
export type Rect = Point & { width: number; height: number };
export type LabelAnchor = Point & { id: string; placement: 'inside' | 'outside' };

const inset = 8;
const popupGap = 17;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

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

export function popupHeightLimit(anchor: Point, cardWidth: number, stage: { width: number; height: number }): number {
  const horizontalRoom = Math.max(anchor.x, stage.width - anchor.x) - inset - popupGap;
  if (horizontalRoom >= cardWidth) return stage.height - 2 * inset;
  // Give the connector its own space when the card cannot fit to either side.
  return Math.max(1, Math.min(stage.height - 2 * inset,
    Math.max(anchor.y, stage.height - anchor.y) - inset - popupGap));
}

export function placePopup(anchor: Point, card: { width: number; height: number }, stage: { width: number; height: number }): Rect {
  const gap = popupGap;
  // Prefer above, then below. Try either side if the card would cover the muscle.
  const candidates = [
    { x: anchor.x - card.width / 2, y: anchor.y - card.height - gap },
    { x: anchor.x - card.width / 2, y: anchor.y + gap },
    { x: anchor.x - card.width - gap, y: anchor.y - card.height / 2 },
    { x: anchor.x + gap, y: anchor.y - card.height / 2 },
  ].map((point) => clampPopup(point, card, stage));
  const distance = (candidate: Rect) => {
    const point = popupConnector(anchor, candidate);
    return Math.hypot(anchor.x - point.x, anchor.y - point.y);
  };
  return candidates.find((candidate) => distance(candidate) >= gap - 1)
    ?? candidates.reduce((best, candidate) => distance(candidate) > distance(best) ? candidate : best);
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
  return columns.flatMap((column, index) => {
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
}
