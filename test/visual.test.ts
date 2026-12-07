import { describe, expect, it } from "vitest";
import { isRectangleEvent, rangesForX, type Doc, type DocLine, type LayoutView } from "../src/visual";

interface LineSpec {
  text: string;
  widths: number[];
}

const LINE_HEIGHT = 10;

function makeView(specs: LineSpec[]): LayoutView {
  const lines: DocLine[] = [];
  let pos = 0;
  for (let i = 0; i < specs.length; i++) {
    const text = specs[i].text;
    lines.push({
      from: pos,
      to: pos + text.length,
      number: i + 1,
      length: text.length,
      text,
    });
    pos += text.length + 1;
  }
  const boundaries = specs.map((spec) => {
    const xs = [0];
    for (const width of spec.widths) xs.push(xs[xs.length - 1] + width);
    return xs;
  });
  const doc: Doc = {
    lines: lines.length,
    line(n: number): DocLine {
      const line = lines[n - 1];
      if (!line) throw new RangeError(`line ${n} out of range`);
      return line;
    },
    lineAt(p: number): DocLine {
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].from <= p) return lines[i];
      }
      return lines[0];
    },
  };
  const block = (index: number) => ({
    top: index * LINE_HEIGHT,
    bottom: (index + 1) * LINE_HEIGHT,
  });
  return {
    state: { doc },
    documentTop: 0,
    lineBlockAt(p: number) {
      return block(doc.lineAt(p).number - 1);
    },
    coordsAtPos(p: number) {
      const line = doc.lineAt(p);
      const index = line.number - 1;
      const xs = boundaries[index];
      const offset = p - line.from;
      const left = xs[offset];
      const right = offset < line.length ? xs[offset + 1] : xs[line.length];
      const box = block(index);
      return { left, right, top: box.top, bottom: box.bottom };
    },
    posAtCoords(coords: { x: number; y: number }) {
      const total = lines.length * LINE_HEIGHT;
      if (coords.y < 0 || coords.y >= total) return null;
      const index = Math.floor(coords.y / LINE_HEIGHT);
      const line = lines[index];
      const xs = boundaries[index];
      let best = 0;
      let bestDistance = Infinity;
      for (let j = 0; j < xs.length; j++) {
        const distance = Math.abs(coords.x - xs[j]);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = j;
        }
      }
      return line.from + best;
    },
  };
}

describe("isRectangleEvent", () => {
  const event = (button: number, altKey = false, shiftKey = false) => ({
    button,
    altKey,
    shiftKey,
  });

  it("accepts middle-button drag on desktop outside linux", () => {
    expect(isRectangleEvent(event(1), true, false)).toBe(true);
  });

  it("rejects middle-button drag on linux desktop", () => {
    expect(isRectangleEvent(event(1), true, true)).toBe(false);
  });

  it("accepts alt+shift+left on linux", () => {
    expect(isRectangleEvent(event(0, true, true), true, true)).toBe(true);
  });

  it("rejects plain left click on desktop", () => {
    expect(isRectangleEvent(event(0), true, false)).toBe(false);
  });
});

describe("rangesForX", () => {
  it("maps the same x extent to display cells, not character columns", () => {
    const view = makeView([
      { text: "一二三四", widths: [2, 2, 2, 2] },
      { text: "abcdefgh", widths: [1, 1, 1, 1, 1, 1, 1, 1] },
    ]);
    const ranges = rangesForX(view, [1, 2], 2, 6);
    expect(ranges).not.toBeNull();
    const [first, second] = ranges!;
    const line1 = view.state.doc.line(1);
    const line2 = view.state.doc.line(2);
    expect(line1.text.slice(first.from - line1.from, first.to - line1.from)).toBe("二三");
    expect(line2.text.slice(second.from - line2.from, second.to - line2.from)).toBe("cdef");
    expect(first.to - first.from).toBe(2);
    expect(second.to - second.from).toBe(4);
  });

  it("clamps x beyond the line to the line bounds", () => {
    const view = makeView([{ text: "xy", widths: [1, 1] }]);
    const [range] = rangesForX(view, [1], 0, 100)!;
    const line = view.state.doc.line(1);
    expect(range.from).toBe(line.from);
    expect(range.to).toBe(line.to);
  });

  it("normalizes inverted x edges", () => {
    const view = makeView([{ text: "abcdef", widths: [1, 1, 1, 1, 1, 1] }]);
    expect(rangesForX(view, [1], 5, 2)).toEqual(rangesForX(view, [1], 2, 5));
  });

  it("returns null when there are no line numbers", () => {
    const view = makeView([{ text: "abc", widths: [1, 1, 1] }]);
    expect(rangesForX(view, [], 0, 3)).toBeNull();
  });
});
