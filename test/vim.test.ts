import { describe, expect, it } from "vitest";
import type { Doc, DocLine, LayoutView } from "../src/visual";
import { remapVisualBlock } from "../src/vim";
import type { CM5Range } from "../src/vim";

// Character widths per line: display columns accumulate per character.
const LINES: { text: string; widths: number[] }[] = [
  { text: "一abc", widths: [2, 1, 1, 1] },
  { text: "abcdef", widths: [1, 1, 1, 1, 1, 1] },
  { text: "一二x", widths: [2, 2, 1] },
  { text: "x", widths: [1] },
];

const LINE_HEIGHT = 10;
const CHAR_WIDTH = 10;

function makeDoc(): Doc {
  const lines: DocLine[] = [];
  let from = 0;
  LINES.forEach((entry, index) => {
    const to = from + entry.text.length;
    lines.push({
      from,
      to,
      number: index + 1,
      length: entry.text.length,
      text: entry.text,
    });
    // Each line occupies its text plus one line break, like a real document.
    from = to + 1;
  });

  const lineAt = (pos: number): DocLine => {
    let hit = lines[0]!;
    for (const line of lines) if (line.from <= pos) hit = line;
    return hit;
  };

  return {
    lines: lines.length,
    line(n: number): DocLine {
      const line = lines[n - 1];
      if (!line) throw new RangeError(`no line ${n}`);
      return line;
    },
    lineAt,
  };
}

function displayX(lineIndex: number, ch: number): number {
  const widths = LINES[lineIndex]!.widths;
  let col = 0;
  for (let i = 0; i < Math.min(ch, widths.length); i++) col += widths[i]!;
  return col * CHAR_WIDTH;
}

function makeView(): LayoutView {
  const doc = makeDoc();

  const coordsAtPos = (pos: number): { left: number; right: number; top: number; bottom: number } => {
    const line = doc.lineAt(pos);
    const index = line.number - 1;
    const ch = pos - line.from;
    const left = displayX(index, ch);
    const widths = LINES[index]!.widths;
    const width = ch < widths.length ? widths[ch]! : 1;
    const top = index * LINE_HEIGHT;
    return { left, right: left + width * CHAR_WIDTH, top, bottom: top + LINE_HEIGHT };
  };

  const posAtCoords = (coords: { x: number; y: number }): number | null => {
    const index = Math.max(0, Math.min(LINES.length - 1, Math.floor(coords.y / LINE_HEIGHT)));
    const entry = LINES[index]!;
    let col = 0;
    for (let ch = 0; ch < entry.widths.length; ch++) {
      const next = col + entry.widths[ch]! * CHAR_WIDTH;
      if (coords.x < next) {
        // Snap to the nearest character boundary within the cell.
        const mid = col + (entry.widths[ch]! * CHAR_WIDTH) / 2;
        const snapped = coords.x < mid ? ch : ch + 1;
        return doc.line(index + 1).from + snapped;
      }
      col = next;
    }
    return doc.line(index + 1).from + entry.text.length;
  };

  const lineBlockAt = (pos: number): { top: number; bottom: number } => {
    const index = doc.lineAt(pos).number - 1;
    return { top: index * LINE_HEIGHT, bottom: (index + 1) * LINE_HEIGHT };
  };

  return {
    state: { doc },
    posAtCoords,
    coordsAtPos,
    lineBlockAt,
    documentTop: 0,
  };
}

const view = makeView();

function textOf(range: CM5Range): string {
  const line = LINES[range.anchor.line]!.text;
  return line.slice(range.anchor.ch, range.head.ch);
}

describe("remapVisualBlock", () => {
  it("maps a forward block to display columns on wide-char lines", () => {
    // sel corners: a at x2 .. end of d at x4, so the block covers x 2..4.
    const fixed = remapVisualBlock(
      view,
      { anchor: { line: 0, ch: 1 }, head: { line: 1, ch: 3 } },
      [
        { anchor: { line: 0, ch: 1 }, head: { line: 0, ch: 4 } },
        { anchor: { line: 1, ch: 1 }, head: { line: 1, ch: 4 } },
        { anchor: { line: 2, ch: 1 }, head: { line: 2, ch: 4 } },
      ]
    );

    expect(fixed).not.toBeNull();
    expect(fixed!.map((r) => ({ ...r.anchor }))).toEqual([
      { line: 0, ch: 1 },
      { line: 1, ch: 2 },
      { line: 2, ch: 1 },
    ]);
    expect(fixed!.map((r) => ({ ...r.head }))).toEqual([
      { line: 0, ch: 3 },
      { line: 1, ch: 4 },
      { line: 2, ch: 2 },
    ]);
    expect(fixed!.map(textOf)).toEqual(["ab", "cd", "二"]);

    // Every result starts and ends at the same display columns.
    expect(fixed!.map((r) => [displayX(r.anchor.line, r.anchor.ch), displayX(r.head.line, r.head.ch)])).toEqual([
      [20, 40],
      [20, 40],
      [20, 40],
    ]);
  });

  it("keeps backwards direction with anchor at the right edge", () => {
    const fixed = remapVisualBlock(
      view,
      { anchor: { line: 1, ch: 3 }, head: { line: 0, ch: 1 } },
      [
        { anchor: { line: 0, ch: 4 }, head: { line: 0, ch: 1 } },
        { anchor: { line: 1, ch: 4 }, head: { line: 1, ch: 1 } },
      ]
    );

    expect(fixed).toEqual([
      { anchor: { line: 0, ch: 3 }, head: { line: 0, ch: 1 } },
      { anchor: { line: 1, ch: 4 }, head: { line: 1, ch: 2 } },
    ]);
  });

  it("returns null for empty ranges and zero-width blocks", () => {
    expect(remapVisualBlock(view, { anchor: { line: 0, ch: 0 }, head: { line: 0, ch: 0 } }, [])).toBeNull();
    expect(
      remapVisualBlock(
        view,
        { anchor: { line: 0, ch: 2 }, head: { line: 1, ch: 2 } },
        [
          { anchor: { line: 0, ch: 2 }, head: { line: 0, ch: 2 } },
          { anchor: { line: 1, ch: 2 }, head: { line: 1, ch: 2 } },
        ]
      )
    ).toBeNull();
  });

  it("clamps past the end of a short line", () => {
    // Corner lines are 0 and 1, so the block spans x 20..40. Line 3 holds a
    // single "x" (one cell wide), so both edges land past its end and clamp
    // to its length rather than producing a ch beyond the line.
    const fixed = remapVisualBlock(
      view,
      { anchor: { line: 0, ch: 1 }, head: { line: 1, ch: 3 } },
      [
        { anchor: { line: 0, ch: 1 }, head: { line: 0, ch: 4 } },
        { anchor: { line: 1, ch: 1 }, head: { line: 1, ch: 4 } },
        { anchor: { line: 3, ch: 0 }, head: { line: 3, ch: 1 } },
      ]
    );

    expect(fixed).not.toBeNull();
    for (const range of fixed!) {
      const length = LINES[range.anchor.line]!.text.length;
      for (const pos of [range.anchor, range.head]) {
        expect(pos.ch).toBeGreaterThanOrEqual(0);
        expect(pos.ch).toBeLessThanOrEqual(length);
      }
    }

    const line3 = fixed![2]!;
    expect(line3.anchor).toEqual({ line: 3, ch: 1 });
    expect(line3.head).toEqual({ line: 3, ch: 1 });
    expect(line3.anchor.ch).toBe(LINES[3]!.text.length);
  });
});
