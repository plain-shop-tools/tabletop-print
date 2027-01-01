import { App, FuzzySuggestModal, Modal, Notice, Setting, TFile } from 'obsidian';
import { BASE_COLORS, FREE_MINIS, MINI_SIZES, MOST_COPIES, MOST_MINIS, MiniLayout, MiniOptions, MiniRow, MiniStyle, PAPERS, PaperId, cleanRow, expandMinis, layoutMinis, newRow } from './layout';
import { miniPdf } from './pdf';
import { draw, forPdf, isPicture, load, savePdf } from './pictures';
import { miniSheet } from './preview';
import type TabletopPrint from './main';

export const SHOP = 'https://www.getly.store/product/tabletop-print-pro-numbered-paper-minis-from-your-own-token-art-obsidian-plugin-';
/** Pages drawn on screen; the rest are only counted. */
const SHOWN = 6;
interface Row extends MiniRow { file: TFile }

export class PicturePicker extends FuzzySuggestModal<TFile> {
	constructor(app: App, hint: string, private readonly pick: (f: TFile) => void) { super(app); this.setPlaceholder(hint); }
	getItems(): TFile[] { return this.app.vault.getFiles().filter(isPicture).sort((a, b) => b.stat.mtime - a.stat.mtime); }
	getItemText(f: TFile): string { return f.path; }
	onChooseItem(f: TFile): void { this.pick(f); }
}

export class MinisModal extends Modal {
	private rows: Row[];
	private style: MiniStyle = 'standee';
	private numbers = true;
	private setName = '';
	/** Small copies for the preview, by path. Null: the file can't be opened. */
	private readonly art = new Map<string, HTMLCanvasElement | null>();
	private list!: HTMLElement;
	private pages!: HTMLElement;
	private summary!: HTMLElement;
	private button!: HTMLButtonElement;
	private busy = false;
	private closed = false;

	constructor(app: App, files: TFile[], private readonly plugin: TabletopPrint) {
		super(app);
		this.rows = files.map(file => ({ file, ...newRow() }));
	}
	onOpen(): void { this.modalEl.addClass('ttp-modal'); this.setTitle('Print paper minis'); this.build(); }
	onClose(): void { this.closed = true; this.contentEl.empty(); }

	private build(): void {
		const { saved, pro } = this.plugin;
		this.contentEl.empty();
		const body = this.contentEl.createDiv('ttp-columns'), left = body.createDiv('ttp-options'), right = body.createDiv('ttp-preview');
		if (pro && saved.sets.length) {
			const at = saved.sets.findIndex(s => s.name === this.setName);
			new Setting(left).setName('Saved sets').addDropdown(d => {
				d.addOption('', 'Open a set…'); saved.sets.forEach((s, i) => { d.addOption(String(i), s.name); });
				d.setValue(at < 0 ? '' : String(at)).onChange(v => { if (v) this.openSet(Number(v)); });
			}).addExtraButton(b => b.setIcon('trash-2').setTooltip('Delete this set').setDisabled(at < 0).onClick(() => { saved.sets.splice(at, 1); this.setName = ''; void this.plugin.store(); this.build(); }));
		}
		new Setting(left).setName('Kind').addDropdown(d => d.addOptions({ standee: 'Standing, fold in half', flat: 'Flat round tokens' }).setValue(this.style).onChange(v => { this.style = v as MiniStyle; this.refresh(); }));
		new Setting(left).setName('Paper').addDropdown(d => { for (const [id, p] of Object.entries(PAPERS)) d.addOption(id, p.name); d.setValue(saved.paper).onChange(v => { saved.paper = v as PaperId; void this.plugin.store(); this.refresh(); }); });
		if (pro) new Setting(left).setName('Number each mini').setDesc('Tells four goblins apart.').addToggle(t => t.setValue(this.numbers).onChange(v => { this.numbers = v; this.drawList(); }));
		this.list = left.createDiv('ttp-minis');
		new Setting(left).addButton(b => b.setButtonText('Add picture').onClick(() => new PicturePicker(this.app, 'Choose token art', f => { this.rows.push({ file: f, ...newRow() }); this.drawList(); }).open()));
		if (pro) new Setting(left).setClass('ttp-stack').setName('Keep for next time').setDesc('Saves this list as a party or an encounter.')
			.addText(t => t.setPlaceholder('Name, such as Goblin ambush').setValue(this.setName).onChange(v => { this.setName = v.trim(); }))
			.addButton(b => b.setButtonText('Save set').onClick(() => this.saveSet()));
		else new Setting(left).setName('Pro').setDesc(createFragment(f => { f.appendText(`Up to ${MOST_MINIS} minis in one PDF, numbers, labels and base colors for each group, and saved sets to print again. `); f.createEl('a', { text: 'See Pro', href: SHOP }); }));

		this.pages = right.createDiv('ttp-pages ttp-sheets');
		this.summary = right.createDiv({ cls: 'ttp-summary', attr: { 'aria-live': 'polite' } });
		new Setting(this.contentEl).addButton(b => { this.button = b.buttonEl; b.setButtonText('Save PDF').setCta().onClick(() => void this.make()); });
		this.drawList();
	}

	private openSet(i: number): void {
		const set = this.plugin.saved.sets[i], gone: string[] = [];
		this.rows = [];
		for (const r of set.rows) {
			const file = this.app.vault.getAbstractFileByPath(r.path);
			if (isPicture(file)) this.rows.push({ file, ...cleanRow(r) }); else gone.push(r.path);
		}
		this.setName = set.name; this.style = set.style === 'flat' ? 'flat' : 'standee'; this.numbers = !!set.numbers;
		if (gone.length) new Notice(`Not in this vault any more: ${gone.join(', ')}`);
		this.build();
	}
	private saveSet(): void {
		const { sets } = this.plugin.saved, name = this.setName;
		if (!name || !this.rows.length) { new Notice(name ? 'Add pictures before you save the set.' : 'Type a name for the set.'); return; }
		const set = { name, style: this.style, numbers: this.numbers, rows: this.rows.map(({ file, ...r }) => ({ path: file.path, ...r })) };
		const at = sets.findIndex(s => s.name === name);
		if (at < 0) sets.push(set); else sets[at] = set;
		void this.plugin.store();
		new Notice(at < 0 ? `Saved the set "${name}".` : `Updated the set "${name}".`);
		this.build();
	}

	private drawList(): void {
		this.list.empty();
		for (const row of this.rows) {
			const name = row.file.basename, box = this.list.createDiv('ttp-row');
			const s = new Setting(box).setName(name)
				.addDropdown(d => { for (const [v, text] of MINI_SIZES) d.addOption(String(v), text); d.setValue(String(row.squares)).onChange(v => { row.squares = Number(v); this.refresh(); }); d.selectEl.setAttr('aria-label', `Size of ${name}`); })
				.addText(t => { t.inputEl.type = 'number'; t.inputEl.min = '1'; t.inputEl.max = String(MOST_COPIES); t.inputEl.setAttr('aria-label', `Copies of ${name}`); t.setValue(String(row.copies)).onChange(v => { row.copies = cleanRow({ copies: v }).copies; this.refresh(); }); })
				.addExtraButton(b => b.setIcon('x').setTooltip(`Remove ${name}`).onClick(() => { this.rows.remove(row); this.drawList(); }));
			s.settingEl.prepend(createEl('img', { cls: 'ttp-thumb', attr: { src: this.app.vault.getResourcePath(row.file), alt: '' } }));
			if (this.art.get(row.file.path) === null) s.setDesc(createFragment(f => void f.createSpan({ cls: 'ttp-broken', text: "This file can't be opened as a picture. Remove it." })));
			if (!this.plugin.pro) continue;
			const extras = box.createDiv('ttp-extras');
			const label = extras.createEl('input', { type: 'text', placeholder: 'Label', attr: { maxlength: '12', 'aria-label': `Label of ${name}` } });
			label.value = row.label; label.addEventListener('input', () => { row.label = label.value; this.refresh(); });
			if (this.numbers) {
				extras.createSpan({ text: 'from' });
				const first = extras.createEl('input', { type: 'number', attr: { min: '0', max: '999', 'aria-label': `First number of ${name}` } });
				first.value = String(row.first); first.addEventListener('input', () => { row.first = cleanRow({ first: first.value }).first; this.refresh(); });
			}
			const color = extras.createEl('select', { cls: 'dropdown', attr: { 'aria-label': `Base color of ${name}` } });
			for (const [v, text] of BASE_COLORS) color.createEl('option', { value: v, text });
			color.value = row.color; color.addEventListener('change', () => { row.color = color.value; this.refresh(); });
		}
		this.refresh();
		void this.readArt();
	}
	/** Reads the pictures one at a time, so that a long list doesn't fill the memory. */
	private async readArt(): Promise<void> {
		for (const { file } of [...this.rows]) {
			if (this.closed) return;
			if (this.art.has(file.path)) continue;
			this.art.set(file.path, createEl('canvas'));
			try { const p = await load(this.app, file); this.art.set(file.path, draw(p.bitmap, 400)); p.bitmap.close(); } catch { this.art.set(file.path, null); if (!this.closed) this.drawList(); }
			if (!this.closed) this.refresh();
		}
	}

	private files(): TFile[] { return [...new Set(this.rows.map(r => r.file))]; }
	private plan(): { o: MiniOptions; plan: MiniLayout } {
		const { saved, pro } = this.plugin, files = this.files();
		const o: MiniOptions = { style: this.style, squareMm: saved.squareMm, paper: saved.paper, marginMm: saved.marginMm, gapMm: 2, baseMm: 8 };
		return { o, plan: layoutMinis(expandMinis(this.rows.map(r => ({ ...r, image: files.indexOf(r.file) })), this.numbers, pro), o) };
	}
	private refresh(): void {
		const n = this.rows.reduce((sum, r) => sum + r.copies, 0);
		this.summary.empty(); this.pages.empty();
		let ok = n > 0 && !this.busy;
		if (!n) this.summary.setText('Add the pictures you want to print.');
		else if (n > MOST_MINIS) { ok = false; this.summary.setText(`${n} minis. One PDF holds up to ${MOST_MINIS}.`); }
		else try {
			const { o, plan } = this.plan(), count = plan.pages.length;
			this.paint(o, plan);
			if (this.rows.some(r => this.art.get(r.file.path) === null)) { ok = false; this.summary.setText("One of the files can't be opened as a picture. Remove it from the list."); }
			else if (!this.plugin.pro && n > FREE_MINIS) {
				ok = false;
				this.summary.appendText(`${n} minis. The free version prints ${FREE_MINIS} in one PDF, as many PDFs as you like. `);
				this.summary.createEl('a', { text: 'See Pro', href: SHOP });
			} else this.summary.setText(`${n} ${n === 1 ? 'mini' : 'minis'} on ${count} ${count === 1 ? 'page' : 'pages'}.${count > SHOWN ? ` The first ${SHOWN} are shown.` : ''}`);
		} catch (e) { ok = false; this.summary.setText((e as Error).message); }
		this.button.disabled = !ok;
	}
	private paint(o: MiniOptions, plan: MiniLayout): void {
		const blank = createEl('canvas'); blank.width = blank.height = 1;
		const pics = this.files().map(f => this.art.get(f.path) || blank);
		for (const [i, minis] of plan.pages.slice(0, SHOWN).entries()) {
			const canvas = this.pages.createEl('canvas', { attr: { role: 'img', 'aria-label': `Page ${i + 1}` } }), c = canvas.getContext('2d'), k = 900 / plan.pageW;
			canvas.width = 900; canvas.height = Math.round(plan.pageH * k);
			if (!c) return;
			c.scale(k, k); miniSheet(c, pics, minis, plan, o, plan.pageW / 450);
		}
	}
	private async make(): Promise<void> {
		if (this.busy) return;
		this.busy = true; this.button.disabled = true; this.button.setText('Saving…');
		try {
			const { o, plan } = this.plan(), pics = [], name = this.setName ? this.setName.replace(/[\\/:*?"<>|#^[\]]/g, ' ').trim() : '';
			for (const f of this.files()) { const p = await load(this.app, f); pics.push(await forPdf(p, 1600)); p.bitmap.close(); }
			const bytes = await miniPdf(pics, plan, { ...o, title: 'Paper minis' });
			const file = await savePdf(this.app, this.rows[0].file, name ? `Paper minis - ${name}` : 'Paper minis', bytes);
			this.close();
			new Notice(`Saved ${file.name}. Print it at 100%.`);
			await this.app.workspace.getLeaf('tab').openFile(file);
		} catch (e) {
			this.busy = false; this.button.setText('Save PDF'); this.refresh();
			new Notice(`The PDF was not saved. ${(e as Error).message}`);
		}
	}
}
