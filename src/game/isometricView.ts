// The authoritative world never rotates; only the projection does.
export type QuarterTurn = 0 | 1 | 2 | 3;
export const HEADINGS = ['N', 'E', 'S', 'W'] as const;
export function turnHeading(heading: QuarterTurn, delta: number): QuarterTurn {
  return ((heading + delta + 4) % 4) as QuarterTurn;
}
export function worldToView(x: number, y: number, heading: QuarterTurn, size: number) {
  switch (heading) {
    case 1: return {x: size - y, y: x};
    case 2: return {x: size - x, y: size - y};
    case 3: return {x: y, y: size - x};
    default: return {x, y};
  }
}
export function viewToWorld(x: number, y: number, heading: QuarterTurn, size: number) {
  return worldToView(x, y, ((4 - heading) % 4) as QuarterTurn, size);
}
export function viewRect(x: number, y: number, w: number, h: number, heading: QuarterTurn, size: number) {
  const a = worldToView(x, y, heading, size);
  const b = worldToView(x + w, y + h, heading, size);
  return {x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x-a.x), h: Math.abs(b.y-a.y)};
}
