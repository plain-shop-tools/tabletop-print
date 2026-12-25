import { App, FuzzySuggestModal, Modal, Notice, Setting, TFile } from 'obsidian';
import { Mini, MiniStyle, layoutMinis } from './layout';
import { miniPdf } from './pdf';
import { forPdf, isPicture, load, savePdf } from './pictures';
import type { Saved } from './main';

export const FREE_MINIS = 8;
export const SHOP = 'https://www.getly.store/store/daniel-studio-my2uqdsc';
const SIZES: Record<string, string> = { '0.5': 'Tiny (½ square)', '1': 'Medium (1 square)', '2': 'Large (2)', '3': 'Huge (3)', '4': 'Gargantuan (4)' };
interface Row { file: TFile; squares: number; copies: number }

export class PicturePicker extends FuzzySuggestModal<TFile> {
	constructor(app: App, hint: string, private readonly pick: (f: TFile) => void) { super(app); this.setPlaceholder(hint); }
	getItems(): TFile[] { return this.app.vault.getFiles().filter(isPicture).sort((a, b) => b.stat.mtime - a.stat.mtime); }
	getItemText(f: TFile): string { return f.path; }
	onChooseItem(f: TFile): void { this.pick(f); }
}

export class MinisModal extends Modal {
	private rows: Row[];
	private style: MiniStyle = 'standee';
	private numbers = false;
	private color = '';
	private list!: HTMLElement;
	private summary!: HTMLElement;
	private button!: HTMLButtonElement;
	private busy = false;

	constructor(app: App, files: TFile[], private readonly saved: Saved, private readonly pro: boolean) {
		super(app);
		this.rows = files.map(file => ({ file, squares: 1, copies: 1 }));
	}
	onOpen(): void {
		this.modalEl.addClass('ttp-modal');
		this.setTitle('Print paper minis');
		new Setting(this.contentEl).setName('Kind').addDropdown(d => d.addOptions({ standee: 'Standing, fold in half', flat: 'Flat round tokens' }).setValue(this.style).onChange(v => { this.style = v as MiniStyle; this.refresh(); }));
		new Setting(this.contentEl).setName('Number each mini').setDesc(this.pro ? 'Tells four goblins apart.' : 'Tells four goblins apart. Part of Pro.').addToggle(t => t.setDisabled(!this.pro).onChange(v => { this.numbers = v; }));
		new Setting(this.contentEl).setName('Base color').setDesc(this.pro ? 'Mark each side or group.' : 'Mark each side or group. Part of Pro.').addDropdown(d => d.addOptions({ '': 'Plain', '#b3261e': 'Red', '#1f4e9e': 'Blue', '#1e6b3a': 'Green', '#e0a800': 'Yellow', '#5b2a86': 'Purple', '#222222': 'Black' }).setDisabled(!this.pro).onChange(v => { this.color = v; }));
		this.list = this.contentEl.createDiv('ttp-minis');
		new Setting(this.contentEl).addButton(b => b.setButtonText('Add picture').onClick(() => new PicturePicker(this.app, 'Choose token art', f => { this.rows.push({ file: f, squares: 1, copies: 1 }); this.draw(); }).open()));
		this.summary = this.contentEl.createDiv({ cls: 'ttp-summary', attr: { 'aria-live': 'polite' } });
		new Setting(this.contentEl).addButton(b => { this.button = b.buttonEl; b.setButtonText('Save PDF').setCta().onClick(() => void this.make()); });
		this.draw();
	}
	onClose(): void { this.contentEl.empty(); }

	private draw(): void {
		this.list.empty();
		for (const row of this.rows) {
			const s = new Setting(this.list).setName(row.file.basename)
				.addDropdown(d => { d.addOptions(SIZES).setValue(String(row.squares)).onChange(v => { row.squares = Number(v); this.refresh(); }); d.selectEl.setAttr('aria-label', `Size of ${row.file.basename}`); })
				.addText(t => { t.inputEl.type = 'number'; t.inputEl.min = '1'; t.inputEl.max = '99'; t.inputEl.setAttr('aria-label', `Copies of ${row.file.basename}`); t.setValue(String(row.copies)).onChange(v => { row.copies = Math.max(0, Math.min(99, Math.floor(Number(v) || 0))); this.refresh(); }); })
				.addExtraButton(b => b.setIcon('x').setTooltip('Remove').onClick(() => { this.rows.remove(row); this.draw(); }));
			const pic = createEl('img', { cls: 'ttp-thumb', attr: { src: this.app.vault.getResourcePath(row.file), alt: '' } });
			s.settingEl.prepend(pic);
		}
		this.refresh();
	}
	private total(): number { return this.rows.reduce((n, r) => n + r.copies, 0); }
	private plan() {
		const minis: Mini[] = [];
		this.rows.forEach((r, image) => { for (let i = 0; i < r.copies; i++) minis.push({ image, squares: r.squares, number: this.numbers ? i + 1 : null }); });
		const o = { style: this.style, squareMm: this.saved.squareMm, paper: this.saved.paper, marginMm: this.saved.marginMm, gapMm: 2, baseMm: 8 };
		return { o, plan: layoutMinis(minis, o) };
	}
	private refresh(): void {
		const n = this.total();
		this.summary.empty();
		let ok = n > 0 && !this.busy;
		if (!n) this.summary.setText('Add the pictures you want to print.');
		else if (n > 500) { ok = false; this.summary.setText('One PDF holds up to 500 minis.'); }
		else if (!this.pro && n > FREE_MINIS) {
			ok = false;
			this.summary.appendText(`${n} minis. The free version prints ${FREE_MINIS} in one PDF. `);
			this.summary.createEl('a', { text: 'See Pro', href: SHOP });
		} else try {
			const { plan } = this.plan();
			this.summary.setText(`${n} ${n === 1 ? 'mini' : 'minis'} on ${plan.pages.length} ${plan.pages.length === 1 ? 'page' : 'pages'}.`);
		} catch (e) { ok = false; this.summary.setText((e as Error).message); }
		this.button.disabled = !ok;
	}
	private async make(): Promise<void> {
		if (this.busy) return;
		this.busy = true; this.button.disabled = true; this.button.setText('Saving…');
		try {
			const { o, plan } = this.plan(), pics = [];
			for (const r of this.rows) { const p = await load(this.app, r.file); pics.push(await forPdf(p, 1600)); p.bitmap.close(); }
			const c = this.color, baseColor: [number, number, number] | null = c ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number] : null;
			const bytes = await miniPdf(pics, plan, { ...o, title: 'Paper minis', baseColor });
			const file = await savePdf(this.app, this.rows[0].file, 'Paper minis', bytes);
			this.close();
			new Notice(`Saved ${file.name}. Print it at 100%.`);
			await this.app.workspace.getLeaf('tab').openFile(file);
		} catch (e) {
			this.busy = false; this.button.setText('Save PDF'); this.refresh();
			new Notice(`The PDF was not saved. ${(e as Error).message}`);
		}
	}
}
