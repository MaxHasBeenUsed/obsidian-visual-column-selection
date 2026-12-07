import { EditorSelection, Prec, StateEffect } from "@codemirror/state";
import { EditorView, MouseSelectionStyle, ViewUpdate } from "@codemirror/view";
import { Platform, Plugin } from "obsidian";
import { isRectangleEvent, rangesForX } from "./visual";

type MouseStyle = (view: EditorView, event: MouseEvent) => MouseSelectionStyle | null;

export function installMouseSelectionFix(plugin: Plugin): void {
  const style: MouseStyle & { __vcol?: boolean } = (view, event) => {
    if (!isRectangleEvent(event, Platform.isDesktopApp, Platform.isLinux)) return null;
    const startX = event.clientX;
    let anchor = view.posAtCoords({ x: startX, y: event.clientY }, false);
    if (anchor == null) return null;
    let baseSel = view.state.selection;

    return {
      update(u: ViewUpdate) {
        if (u.docChanged && anchor != null) anchor = u.changes.mapPos(anchor);
        baseSel = baseSel.map(u.changes);
      },
      get(e, _extend, multiple) {
        const head = view.posAtCoords({ x: e.clientX, y: e.clientY }, false);
        if (head == null) return baseSel;
        const anchorPos = anchor;
        if (anchorPos == null) return baseSel;
        const anchorLine = view.state.doc.lineAt(anchorPos).number;
        const headLine = view.state.doc.lineAt(head).number;
        const fromLine = Math.min(anchorLine, headLine);
        const toLine = Math.max(anchorLine, headLine);
        const lineNumbers: number[] = [];
        for (let n = fromLine; n <= toLine; n++) lineNumbers.push(n);
        const xr = rangesForX(view, lineNumbers, startX, e.clientX);
        if (!xr) return baseSel;
        const ranges = xr.map((r) => EditorSelection.range(r.from, r.to));
        return EditorSelection.create(multiple ? [...ranges, ...baseSel.ranges] : ranges);
      },
    };
  };
  style.__vcol = true;

  const handler = (event: MouseEvent): void => {
    if (!isRectangleEvent(event, Platform.isDesktopApp, Platform.isLinux)) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const root = target?.closest(".cm-editor") ?? null;
    const view = root instanceof HTMLElement ? EditorView.findFromDOM(root) : null;
    if (!view) return;
    const installed = view.state
      .facet(EditorView.mouseSelectionStyle)
      .some((s) => "__vcol" in s && s.__vcol === true);
    if (installed) return;
    view.dispatch({
      effects: StateEffect.appendConfig.of(
        Prec.highest(EditorView.mouseSelectionStyle.of(style))
      ),
    });
  };
  plugin.registerDomEvent(window, "mousedown", handler, true);
}
