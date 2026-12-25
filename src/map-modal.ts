import { App, Modal, Notice, Setting } from 'obsidian';
import { INCH, MapLayout, MapOptions, Orientation, PAPERS, PaperId, layoutMap } from './layout';
import { mapPdf } from './pdf';
import { GridGuess, Loaded, forPdf, guessGrid, savePdf } from './pictures';
import type { Saved } from './main';

export class MapModal extends Modal {
	private squares: number;
	private guess: GridGuess | null;
	private grid: 'none' | 'square' = 'none';
	private skip = new Set<string>();
	private layout: MapLayout | null = null;
	private canvas!: HTMLCanvasElement;
	private summary!: HTMLElement;
	private button!: HTMLButtonElement;
	private busy = false;

	constructor(app: App, private readonly picture: Loaded, private readonly saved: Saved, private readonly save: () => Promise<void>) {
		super(app);
		this.guess = guessGrid(picture);
		this.squares = this.guess?.squares ?? 0;
	}

	onOpen(): void {
		this.modalEl.addClass('ttp-modal');
		this.setTitle(`Print ${this.picture.file.basename}`);
		const body = this.contentEl.createDiv('ttp-columns'), left = body.createDiv('ttp-options'), right = body.createDiv('ttp-preview');

		new Setting(left).setName('Squares across').setDesc(
			this.guess ? (this.guess.from === 'name' ? 'Read from the file name.' : 'Found in the picture. Check it against your map.') : 'Count the squares along the top edge of the map.',
		).addText(t => {
			t.inputEl.type = 'number'; t.inputEl.min = '1'; t.inputEl.step = 'any'; t.inputEl.addClass('ttp-squares');
			t.setValue(this.squares ? String(this.squares) : '').onChange(v => { this.squares = Number(v); this.refresh(true); });
		});
		new Setting(left).setName('Paper').addDropdown(d => {
			for (const [id, p] of Object.entries(PAPERS)) d.addOption(id, p.name);
			d.setValue(this.saved.paper).onChange(v => { this.saved.paper = v as PaperId; this.refresh(true); });
		}).addDropdown(d => d.addOptions({ auto: 'Fewest pages', portrait: 'Portrait', landscape: 'Landscape' }).setValue(this.saved.orientation).onChange(v => { this.saved.orientation = v as Orientation; this.refresh(true); }));
		new Setting(left).setName('Draw a grid').setDesc('For maps without one.').addToggle(t => t.setValue(false).onChange(v => { this.grid = v ? 'square' : 'none'; this.refresh(); }));
		new Setting(left).setName('End pages on grid lines').addToggle(t => t.setValue(this.saved.wholeSquares).onChange(v => { this.saved.wholeSquares = v; this.refresh(true); }));
		new Setting(left).setName('First page shows the plan').setDesc('How the pages fit together, with a box to check the size.').addToggle(t => t.setValue(this.saved.plan).onChange(v => { this.saved.plan = v; this.refresh(); }));

		this.canvas = right.createEl('canvas', { attr: { 'aria-label': 'Pages of the map' } });
		this.canvas.addEventListener('click', e => this.toggle(e));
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

	private paint(): void {
		const { width, height } = this.picture.bitmap, k = Math.min(900 / width, 900 / height);
		this.canvas.width = Math.round(width * k); this.canvas.height = Math.round(height * k);
		const c = this.canvas.getContext('2d'), l = this.layout;
		if (!c) return;
		c.drawImage(this.picture.bitmap, 0, 0, this.canvas.width, this.canvas.height);
		if (!l) return;
		const f = this.canvas.width / l.mapW;
		if (this.grid === 'square') {
			c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1; c.beginPath();
			for (let x = 0; x <= l.mapW + 0.01; x += this.saved.squareMm) { c.moveTo(x * f, 0); c.lineTo(x * f, this.canvas.height); }
			for (let y = 0; y <= l.mapH + 0.01; y += this.saved.squareMm) { c.moveTo(0, y * f); c.lineTo(this.canvas.width, y * f); }
			c.stroke();
		}
		if (l.tiles.length < 2) return;
		c.textAlign = 'center'; c.textBaseline = 'middle';
		for (const t of l.tiles) {
			const x = t.x * f, y = t.y * f, w = (t.col === l.cols - 1 ? l.mapW - t.x : l.stepX) * f, h = (t.row === l.rows - 1 ? l.mapH - t.y : l.stepY) * f, off = this.skip.has(t.label);
			if (off) { c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(x, y, w, h); }
			c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(x, y, w, h); c.strokeStyle = '#111'; c.lineWidth = 2; c.strokeRect(x, y, w, h);
			const size = Math.max(12, Math.min(40, h * 0.5, w * 0.4)); c.font = `600 ${size}px sans-serif`;
			const text = off ? 'Skip' : t.label; c.lineWidth = size / 5; c.strokeStyle = '#fff'; c.strokeText(text, x + w / 2, y + h / 2); c.fillStyle = off ? '#666' : '#111'; c.fillText(text, x + w / 2, y + h / 2);
		}
	}

	private toggle(e: MouseEvent): void {
		const l = this.layout;
		if (!l || l.tiles.length < 2) return;
		const r = this.canvas.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * l.mapW, y = (e.clientY - r.top) / r.height * l.mapH;
		const hit = l.tiles.find(t => t.col === Math.min(l.cols - 1, Math.floor(x / l.stepX)) && t.row === Math.min(l.rows - 1, Math.floor(y / l.stepY)));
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
