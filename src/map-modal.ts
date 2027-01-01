import { App, Modal, Notice, Setting } from 'obsidian';
import { INCH, MapLayout, MapOptions, Orientation, PAPERS, PaperId, Tile, countNote, layoutMap, otherSide } from './layout';
import { mapPdf } from './pdf';
import { GridGuess, Loaded, draw, forPdf, guessGrid, savePdf } from './pictures';
import { mapSheet } from './preview';
import type { Saved } from './main';

export class MapModal extends Modal {
	private squares: number;
	private guess: GridGuess | null;
	private grid: 'none' | 'square' = 'none';
	private skip = new Set<string>();
	private layout: MapLayout | null = null;
	private canvas!: HTMLCanvasElement;
	private readonly small: HTMLCanvasElement;
	private across!: HTMLInputElement;
	private down!: HTMLInputElement;
	private note!: HTMLElement;
	private summary!: HTMLElement;
	private button!: HTMLButtonElement;
	private busy = false;

	constructor(app: App, private readonly picture: Loaded, private readonly saved: Saved, private readonly save: () => Promise<void>) {
		super(app);
		this.guess = guessGrid(picture);
		this.small = draw(picture.bitmap, 1600);
		this.squares = this.guess?.squares ?? 0;
	}

	onOpen(): void {
		this.modalEl.addClass('ttp-modal');
		this.setTitle(`Print ${this.picture.file.basename}`);
		const body = this.contentEl.createDiv('ttp-columns'), left = body.createDiv('ttp-options'), right = body.createDiv('ttp-preview');

		const { width, height } = this.picture.bitmap;
		const count = (el: HTMLInputElement, label: string, use: (n: number) => void): HTMLInputElement => {
			el.type = 'number'; el.min = '1'; el.step = 'any'; el.addClass('ttp-squares'); el.setAttr('aria-label', label);
			el.addEventListener('input', () => { use(Number(el.value)); if (this.guess && this.squares !== this.guess.squares) this.guess = null; this.refresh(true); });
			return el;
		};
		const size = new Setting(left).setName('Squares across and down')
			.addText(t => { this.across = count(t.inputEl, 'Squares across', n => { this.squares = n; this.down.value = n ? String(otherSide(n, width, height)) : ''; }); })
			.addText(t => { this.down = count(t.inputEl, 'Squares down', n => { this.squares = n * width / height; this.across.value = n ? String(otherSide(n, height, width)) : ''; }); });
		this.note = size.descEl;
		if (this.squares) { this.across.value = String(this.squares); this.down.value = String(otherSide(this.squares, width, height)); }
		const other = new Setting(left).setName('Millimeters to a square').addText(t => {
			t.inputEl.type = 'number'; t.inputEl.min = '5'; t.inputEl.max = '100'; t.inputEl.step = 'any';
			t.setValue(String(this.saved.squareMm)).onChange(v => { const n = Number(v), ok = n >= 5 && n <= 100; t.inputEl.toggleClass('ttp-wrong', !ok); if (ok) { this.saved.squareMm = n; this.refresh(true); } });
		});
		const inch = (): boolean => this.saved.squareMm === INCH;
		new Setting(left).setName('Printed size of a square').addDropdown(d => d.addOptions({ inch: '1 inch, for most minis', other: 'Another size' }).setValue(inch() ? 'inch' : 'other').onChange(v => {
			other.settingEl.toggle(v === 'other');
			if (v === 'inch') { this.saved.squareMm = INCH; (other.controlEl.querySelector('input') as HTMLInputElement).value = String(INCH); this.refresh(true); }
		}));
		left.append(other.settingEl); other.settingEl.toggle(!inch());
		new Setting(left).setName('Paper').addDropdown(d => {
			for (const [id, p] of Object.entries(PAPERS)) d.addOption(id, p.name);
			d.setValue(this.saved.paper).onChange(v => { this.saved.paper = v as PaperId; this.refresh(true); });
		}).addDropdown(d => d.addOptions({ auto: 'Fewest pages', portrait: 'Portrait', landscape: 'Landscape' }).setValue(this.saved.orientation).onChange(v => { this.saved.orientation = v as Orientation; this.refresh(true); }));
		new Setting(left).setName('Draw a grid').setDesc('For maps without one.').addToggle(t => t.setValue(false).onChange(v => { this.grid = v ? 'square' : 'none'; this.refresh(); }));
		new Setting(left).setName('End pages on grid lines').addToggle(t => t.setValue(this.saved.wholeSquares).onChange(v => { this.saved.wholeSquares = v; this.refresh(true); }));
		new Setting(left).setName('First page shows the plan').setDesc('How the pages fit together, with a box to check the size.').addToggle(t => t.setValue(this.saved.plan).onChange(v => { this.saved.plan = v; this.refresh(); }));

		this.canvas = right.createEl('canvas', { cls: 'ttp-sheets', attr: { 'aria-label': 'Pages of the map' } });
		this.canvas.addEventListener('click', e => this.toggle(e));
		right.createDiv({ cls: 'ttp-hint', text: 'This is how the pages will print. The yellow strip is glued under the next page.' });
		this.summary = right.createDiv({ cls: 'ttp-summary', attr: { 'aria-live': 'polite' } });

		new Setting(this.contentEl).addButton(b => { this.button = b.buttonEl; b.setButtonText('Save PDF').setCta().onClick(() => void this.make()); });
		this.refresh();
	}
	onClose(): void { this.picture.bitmap.close(); this.contentEl.empty(); }

	private options(): MapOptions {
		const { squareMm, paper, orientation, marginMm, overlapMm, wholeSquares } = this.saved;
		return { squares: this.squares, squareMm, paper, orientation, marginMm, overlapMm, wholeSquares };
	}

	private refresh(newPages = false): void {
		if (newPages) this.skip.clear();
		const { width, height } = this.picture.bitmap;
		this.note.setText(countNote(this.guess?.from ?? null, this.squares, width, height));
		let problem = '';
		try { this.layout = layoutMap(this.options(), width, height); } catch (e) { this.layout = null; problem = (e as Error).message; }
		const l = this.layout, pages = l ? l.tiles.length - this.skip.size : 0;
		if (l && l.tiles.length > 400) { problem = `That makes ${l.tiles.length} pages. Check the number of squares.`; this.layout = null; }
		this.button.disabled = this.busy || !this.layout || pages === 0;
		if (this.layout && l) {
			const unit = l.pageW > l.pageH ? 'landscape' : 'portrait', size = (mm: number): string => (this.saved.paper === 'a4' || this.saved.paper === 'a3') ? `${Math.round(mm / 10)} cm` : `${Math.round(mm / INCH)} in`;
			this.summary.setText(`${pages} ${pages === 1 ? 'page' : 'pages'}, ${unit}. The map will be ${size(l.mapW)} by ${size(l.mapH)}.` + (l.tiles.length > 1 ? ' Click a page to leave it out.' : ''));
		} else this.summary.setText(problem);
		this.paint();
	}

	/** Where a page lies in the picture of all pages, in millimeters. */
	private place(l: MapLayout, t: Tile): { x: number; y: number } { const gap = l.pageW * 0.05; return { x: t.col * (l.pageW + gap), y: t.row * (l.pageH + gap) }; }

	private paint(): void {
		const c = this.canvas.getContext('2d'), l = this.layout;
		if (!c) return;
		if (!l) { this.canvas.width = this.small.width; this.canvas.height = this.small.height; c.drawImage(this.small, 0, 0); return; }
		const end = this.place(l, l.tiles[l.tiles.length - 1]), w = end.x + l.pageW, h = end.y + l.pageH, k = Math.min(1400 / w, 1400 / h);
		this.canvas.width = Math.round(w * k); this.canvas.height = Math.round(h * k);
		c.scale(k, k); c.textAlign = 'center'; c.textBaseline = 'middle';
		const px = Math.max(w / 560, h / 500);
		for (const t of l.tiles) {
			const { x, y } = this.place(l, t), off = this.skip.has(t.label);
			c.save(); c.translate(x, y); mapSheet(c, this.small, l, t, this.grid === 'square' ? this.saved.squareMm : 0, px); c.restore();
			if (l.tiles.length < 2) continue;
			if (off) { c.fillStyle = 'rgba(255,255,255,.82)'; c.fillRect(x, y, l.pageW, l.pageH); }
			const size = Math.min(l.pageH * 0.2, Math.max(l.pageH * 0.1, 16 * px)), cx = x + l.margin + t.w / 2, cy = y + l.margin + t.h / 2;
			c.font = `600 ${size}px sans-serif`; c.lineWidth = size / 5; c.strokeStyle = '#fff'; c.lineJoin = 'round';
			const text = off ? 'Skip' : t.label; c.strokeText(text, cx, cy); c.fillStyle = off ? '#666' : '#111'; c.fillText(text, cx, cy);
		}
	}

	private toggle(e: MouseEvent): void {
		const l = this.layout;
		if (!l || l.tiles.length < 2) return;
		const box = this.canvas.getBoundingClientRect(), edge = this.canvas.clientLeft, r = { left: box.left + edge, top: box.top + edge, width: this.canvas.clientWidth, height: this.canvas.clientHeight }, end = this.place(l, l.tiles[l.tiles.length - 1]);
		const x = (e.clientX - r.left) / r.width * (end.x + l.pageW), y = (e.clientY - r.top) / r.height * (end.y + l.pageH);
		const hit = l.tiles.find(t => { const at = this.place(l, t); return x >= at.x && x <= at.x + l.pageW && y >= at.y && y <= at.y + l.pageH; });
		if (!hit) return;
		if (!this.skip.delete(hit.label)) this.skip.add(hit.label);
		this.refresh();
	}

	private async make(): Promise<void> {
		if (!this.layout || this.busy) return;
		this.busy = true; this.button.disabled = true; this.button.setText('Saving…');
		try {
			await this.save();
			const title = this.picture.file.basename;
			const bytes = await mapPdf(await forPdf(this.picture), this.layout, { grid: this.grid, squareMm: this.saved.squareMm, labels: true, plan: this.saved.plan, skip: this.skip, title });
			const file = await savePdf(this.app, this.picture.file, `${title} - print`, bytes);
			this.close();
			new Notice(`Saved ${file.name}. Print it at 100%.`);
			await this.app.workspace.getLeaf('tab').openFile(file);
		} catch (e) {
			this.busy = false; this.button.setText('Save PDF'); this.refresh();
			new Notice(`The PDF was not saved. ${(e as Error).message}`);
		}
	}
}
