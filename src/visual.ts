export interface DocLine {
  from: number;
  to: number;
  number: number;
  length: number;
  text: string;
}

export interface Doc {
  lineAt(pos: number): DocLine;
  line(n: number): DocLine;
  lines: number;
}

export interface LayoutView {
  state: { doc: Doc };
  posAtCoords(coords: { x: number; y: number }, precise?: boolean): number | null;
  coordsAtPos(pos: number): { left: number; right: number; top: number; bottom: number } | null;
  lineBlockAt(pos: number): { top: number; bottom: number };
  documentTop: number;
}

export interface XRange {
  from: number;
  to: number;
}

export function isRectangleEvent(
  event: { button: number; altKey: boolean; shiftKey: boolean },
  desktop: boolean,
  linux: boolean
): boolean {
  if (event.button === 0 && event.altKey && event.shiftKey) return true;
  if (desktop && linux) return false;
  return event.button === 1;
}

export function rangesForX(
  view: LayoutView,
  lineNumbers: number[],
  x1: number,
  x2: number
): XRange[] | null {
  if (lineNumbers.length === 0) return null;
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const ranges: XRange[] = [];
  for (const n of lineNumbers) {
    const line = view.state.doc.line(n);
    const block = view.lineBlockAt(line.from);
    const y = view.documentTop + (block.top + block.bottom) / 2;
    const from = view.posAtCoords({ x: minX, y }, false);
    const to = view.posAtCoords({ x: maxX, y }, false);
    if (from == null || to == null) return null;
    ranges.push({ from, to });
  }
  return ranges;
}
