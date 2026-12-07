import { Plugin } from 'obsidian';

import { installMouseSelectionFix } from './mouse';
import { installVimBlockFix } from './vim';

export default class VisualColumnSelectionPlugin extends Plugin {
	onload(): void {
		installMouseSelectionFix(this);
		installVimBlockFix(this);
	}
}
