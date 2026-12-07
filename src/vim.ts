import type { Plugin } from "obsidian";
import type { LayoutView } from "./visual";
import { rangesForX } from "./visual";

export interface CM5Pos {
  line: number;
  ch: number;
}

export interface CM5Range {
  anchor: CM5Pos;
  head: CM5Pos;
}

interface VimState {
  visualBlock?: boolean;
  sel?: CM5Range;
}

interface CodeMirrorAdapterLike {
  state?: { vim?: VimState };
  cm6?: LayoutView;
  setSelections(ranges: CM5Range[], primary?: number): unknown;
  __visualColumnFix?: boolean;
}

/**
 * Recompute CM5 Vim visual-block ranges from their character corners so the
 * block follows display columns. Returns null when the block has no area or
 * the layout cannot be measured, letting the caller keep the original ranges.
 */
export function remapVisualBlock(
  view: LayoutView,
  sel: CM5Range,
  ranges: CM5Range[]
): CM5Range[] | null {
  if (ranges.length === 0) return null;
  if (ranges.every((r) => r.anchor.line === r.head.line && r.anchor.ch === r.head.ch)) return null;

  const cornersBackwards = sel.anchor.ch > sel.head.ch;
  const left = cornersBackwards ? sel.head : sel.anchor;
  const right = cornersBackwards ? sel.anchor : sel.head;

  const doc = view.state.doc;
  const leftLine = doc.line(left.line + 1);
  const rightLine = doc.line(right.line + 1);

  const leftOffset = leftLine.from + Math.max(0, Math.min(left.ch, leftLine.length));
  const rightOffset = rightLine.from + Math.max(0, Math.min(right.ch + 1, rightLine.length));

  const leftCoords = view.coordsAtPos(leftOffset);
  const rightCoords = view.coordsAtPos(rightOffset);
  if (!leftCoords || !rightCoords) return null;

  const x1 = Math.min(leftCoords.left, rightCoords.left);
  const x2 = Math.max(leftCoords.left, rightCoords.left);

  const xr = rangesForX(
    view,
    ranges.map((range) => range.anchor.line + 1),
    x1,
    x2
  );
  if (!xr) return null;

  const backwards = ranges[0]!.anchor.ch > ranges[0]!.head.ch;
  const toPos = (offset: number): CM5Pos => {
    const line = doc.lineAt(offset);
    return { line: line.number - 1, ch: offset - line.from };
  };

  return xr.map((range): CM5Range => {
    const from = toPos(range.from);
    const to = toPos(range.to);
    return backwards ? { anchor: to, head: from } : { anchor: from, head: to };
  });
}

type AdapterCtor = { prototype?: CodeMirrorAdapterLike };

export function installVimBlockFix(plugin: Plugin): void {
  // The adapter is a global installed by Obsidian's app bundle before plugins load.
  const globals = window as unknown as { CodeMirrorAdapter?: AdapterCtor };
  const proto = globals.CodeMirrorAdapter?.prototype;
  if (!proto) return;
  if (proto.__visualColumnFix) return;

  const original = proto.setSelections;
  if (typeof original !== "function") return;

  const wrapper = function (
    this: CodeMirrorAdapterLike,
    ranges: CM5Range[],
    primary?: number
  ): unknown {
    const vim = this.state?.vim;
    if (vim?.visualBlock && vim.sel && this.cm6) {
      try {
        const fixed = remapVisualBlock(this.cm6, vim.sel, ranges);
        if (fixed) return original.call(this, fixed, primary);
      } catch {
        // Fall through to the unmodified selection.
      }
    }
    return original.call(this, ranges, primary);
  };

  proto.__visualColumnFix = true;
  proto.setSelections = wrapper;

  plugin.register(() => {
    if (proto.setSelections === wrapper) {
      proto.setSelections = original;
      delete proto.__visualColumnFix;
    }
  });
}
