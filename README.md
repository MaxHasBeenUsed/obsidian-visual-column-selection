# Visual Column Selection

Rectangular (block) selection that follows **visual display columns** instead of character indices, so CJK/fullwidth characters and tabs line up correctly in Obsidian.

## Why

Obsidian's editor selects rectangles by character column (`countColumn`/`findColumn`). That is fine for ASCII, but a CJK character occupies two display cells and a tab occupies a variable number of them. The result: rectangular selections look ragged, drop the wrong characters at line ends, and Vim visual blocks behave the same way.

This plugin intercepts both entry points and maps rectangle edges to document positions using the rendered layout (`posAtCoords`), which is what the user actually sees.

## Features

- **Mouse rectangular selection** across lines, aligned by visual column, for CJK/fullwidth text and tabs.
- **Vim visual block** (`Ctrl-V`): block ranges are remapped to visual columns, so block operators (`d`, `y`, `c`) cover the visually selected cells.
- No settings; the behavior is always on while the plugin is enabled.

### Mouse shortcuts

The plugin installs its own mouse selection style and only takes over when a rectangle gesture is detected:

- Windows/macOS: middle mouse button drag (Obsidian's built-in rectangular drag).
- All desktop platforms: `Alt+Shift` + left drag.

## Install

Manual install:

1. Build the plugin (see below) or download a release containing `main.js` and `manifest.json`.
2. Create the folder `<vault>/.obsidian/plugins/visual-column-selection/`.
3. Copy `main.js` and `manifest.json` into that folder.
4. Reload Obsidian (or use "Reload app without saving").
5. Enable **Visual Column Selection** in *Settings → Community plugins*.

Community plugins must be turned on: if you see "Restricted Mode", turn it off first.

### BRAT

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat).
2. In BRAT, choose **Add Beta plugin** and enter `MaxHasBeenUsed/obsidian-visual-column-selection`.
3. Enable **Visual Column Selection** in *Settings → Community plugins*.

## Build

This project uses [pnpm](https://pnpm.io/), pinned via `packageManager` in `package.json` (Corepack can provide it).

```bash
pnpm install
pnpm dev     # watch mode, inline sourcemap
pnpm build   # type-check + production bundle
```

Output is `main.js` in the project root.

## Test

```bash
pnpm test        # vitest, unit tests for the selection math
```

## Limitations

- **Offscreen or wrapped lines** may not map exactly: the fix relies on rendered line coordinates, so lines outside the viewport fall back to Obsidian's character-based selection, and a wrapped line follows the visual row under the pointer.
- **Live Preview hides source**: in modes where source text is not rendered (e.g. embedded widgets), columns follow the visible source only.
- **Vim operations stay character-based** for `I`/`A` (block insert/append), `>`/`<` indent, and motions; only the block selection range itself is remapped.
- **`window.CodeMirrorAdapter` is internal** to Obsidian and may change between releases; the Vim block fix depends on it.
- Desktop only (`isDesktopOnly: true`).

## Credits

Scaffolded from the Obsidian sample plugin (obsidianmd/obsidian-sample-plugin), 0BSD licensed by Obsidian.

## License

MIT. See `LICENSE`.
