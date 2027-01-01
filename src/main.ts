import { App, Notice, Plugin, PluginSettingTab, Setting, SettingDefinitionRender, TFile, TFolder, normalizePath } from 'obsidian';
import { FREE_MINIS, INCH, MOST_MINIS, MiniRow, MiniStyle, Orientation, PAPERS, PaperId } from './layout';
import { isProKey } from './key';
import { MapModal } from './map-modal';
import { MinisModal, PicturePicker, SHOP } from './minis-modal';
import { isPicture, load } from './pictures';
import sampleMap from './samples/Sunken vault 24x16.jpg';
import goblin from './samples/Goblin.png';
import knight from './samples/Knight.png';

/** A party or an encounter kept for next time. */
export interface MiniSet { name: string; style: MiniStyle; numbers: boolean; rows: (MiniRow & { path: string })[] }
export interface Saved { paper: PaperId; orientation: Orientation; squareMm: number; marginMm: number; overlapMm: number; wholeSquares: boolean; plan: boolean; key: string; sets: MiniSet[] }
const DEFAULTS: Omit<Saved, 'sets'> = { paper: 'a4', orientation: 'auto', squareMm: INCH, marginMm: 8, overlapMm: 8, wholeSquares: true, plan: true, key: '' };
const SAMPLES = 'Tabletop Print samples';

export default class TabletopPrint extends Plugin {
	saved!: Saved;
	pro = false;

	async onload(): Promise<void> {
		this.saved = Object.assign({ sets: [] }, DEFAULTS, await this.loadData() as Partial<Saved> | null);
		this.pro = await isProKey(this.saved.key);
		this.addSettingTab(new Options(this.app, this));
		this.addCommand({ id: 'print-map', name: 'Print a battle map', callback: () => {
			const open = this.app.workspace.getActiveFile();
			if (isPicture(open)) void this.printMap(open); else this.pick('Choose a map', f => void this.printMap(f));
		} });
		this.addCommand({ id: 'print-minis', name: 'Print paper minis', callback: () => { const open = this.app.workspace.getActiveFile(); this.printMinis(isPicture(open) ? [open] : []); } });
		this.addCommand({ id: 'try-sample-map', name: 'Try it with a sample map', callback: () => void this.trySample('map') });
		this.addCommand({ id: 'try-sample-minis', name: 'Try it with sample minis', callback: () => void this.trySample('minis') });
		this.registerEvent(this.app.workspace.on('file-menu', (menu, item) => {
			if (isPicture(item)) {
				menu.addItem(i => i.setTitle('Print as battle map').setIcon('map').onClick(() => void this.printMap(item)));
				menu.addItem(i => i.setTitle('Print as paper mini').setIcon('user').onClick(() => this.printMinis([item])));
			} else if (item instanceof TFolder) {
				const art = item.children.filter(isPicture);
				if (art.length) menu.addItem(i => i.setTitle('Print pictures as paper minis').setIcon('users').onClick(() => this.printMinis(art)));
			}
		}));
		this.registerEvent(this.app.workspace.on('files-menu', (menu, items) => {
			const art = items.filter(isPicture);
			if (art.length) menu.addItem(i => i.setTitle('Print as paper minis').setIcon('users').onClick(() => this.printMinis(art)));
		}));
		// Saved sets follow their pictures when these are moved or renamed.
		this.registerEvent(this.app.vault.on('rename', (file, before) => {
			const moved = this.saved.sets.flatMap(s => s.rows).filter(r => r.path === before);
			for (const r of moved) r.path = file.path;
			if (moved.length) void this.store();
		}));
	}
	async store(): Promise<void> { await this.saveData(this.saved); }

	private pick(hint: string, use: (f: TFile) => void): void {
		if (this.app.vault.getFiles().some(isPicture)) new PicturePicker(this.app, hint, use).open();
		else new Notice('There are no pictures in this vault yet. Add one, or run "Try it with a sample map".');
	}
	private async printMap(file: TFile): Promise<void> {
		try { new MapModal(this.app, await load(this.app, file), this.saved, () => this.store()).open(); } catch (e) { new Notice((e as Error).message); }
	}
	private printMinis(files: TFile[]): void { new MinisModal(this.app, files, this).open(); }

	/** Puts the sample pictures into the vault once and opens them. */
	async trySample(kind: 'map' | 'minis'): Promise<void> {
		try {
			const { vault } = this.app;
			if (!vault.getAbstractFileByPath(SAMPLES)) await vault.createFolder(SAMPLES);
			const files: TFile[] = [];
			for (const [name, bytes] of kind === 'map' ? [['Sunken vault 24x16.jpg', sampleMap] as const] : [['Goblin.png', goblin] as const, ['Knight.png', knight] as const]) {
				const path = normalizePath(`${SAMPLES}/${name}`), there = vault.getAbstractFileByPath(path);
				files.push(there instanceof TFile ? there : await vault.createBinary(path, bytes.slice().buffer));
			}
			new Notice(`The samples are in the folder "${SAMPLES}". Delete it whenever you like.`);
			if (kind === 'map') await this.printMap(files[0]); else this.printMinis(files);
		} catch (e) { new Notice(`The sample could not be saved. ${(e as Error).message}`); }
	}
}

class Options extends PluginSettingTab {
	constructor(app: App, private readonly plugin: TabletopPrint) { super(app, plugin); }

	/** Obsidian 1.13 and later draws these rows itself and finds them in its settings search. */
	getSettingDefinitions(): SettingDefinitionRender[] {
		const { plugin } = this, s = plugin.saved;
		const mm = (name: string, desc: string, key: 'squareMm' | 'marginMm' | 'overlapMm', min: number, max: number, aliases: string[]): SettingDefinitionRender => ({ name, desc, aliases, render: row => void row.addText(t => {
			t.inputEl.type = 'number'; t.inputEl.step = 'any'; t.inputEl.min = String(min); t.inputEl.max = String(max);
			t.setValue(String(s[key])).onChange(async v => { const n = Number(v); const ok = v !== '' && n >= min && n <= max; t.inputEl.toggleClass('ttp-wrong', !ok); if (ok) { s[key] = n; await plugin.store(); } });
		}) });
		const about = createFragment(f => { f.appendText(`Map printing is free. Pro is a one-time purchase for paper minis: up to ${MOST_MINIS} in one PDF instead of ${FREE_MINIS}, numbers, labels and base colors for each group, and saved sets. `); f.createEl('a', { text: 'Get Pro', href: SHOP }); });
		return [
			{ name: 'Try it', desc: 'Saves a few sample pictures in your vault and opens them.', aliases: ['sample', 'demo'], render: row => void row.addButton(b => b.setButtonText('Sample map').onClick(() => void plugin.trySample('map'))).addButton(b => b.setButtonText('Sample minis').onClick(() => void plugin.trySample('minis'))) },
			{ name: 'Paper', aliases: ['A4', 'Letter', 'page size'], render: row => void row.addDropdown(d => { for (const [id, p] of Object.entries(PAPERS)) d.addOption(id, p.name); d.setValue(s.paper).onChange(async v => { s.paper = v as PaperId; await plugin.store(); }); }) },
			mm('Size of a square', 'In millimeters. 25.4 is one inch, the usual size for minis.', 'squareMm', 5, 100, ['grid', 'inch', 'scale']),
			mm('Margin', 'In millimeters. Most printers leave at least 5 blank.', 'marginMm', 0, 30, ['border']),
			mm('Glue strip', 'In millimeters. How far each page repeats the next one.', 'overlapMm', 0, 30, ['overlap']),
			{ name: 'Pro key', desc: about, aliases: ['license', 'purchase'], render: row => {
				const state = row.descEl.createDiv();
				const show = (): void => state.setText(plugin.pro ? 'Pro is on. Thank you.' : s.key ? 'This key does not match. Copy it again from the file you bought.' : '');
				row.addText(t => t.setPlaceholder('TTP-').setValue(s.key).onChange(async v => { s.key = v.trim(); plugin.pro = await isProKey(s.key); await plugin.store(); show(); }));
				show();
			} },
		];
	}
	/** Older versions of Obsidian. */
	display(): void {
		this.containerEl.empty();
		for (const d of this.getSettingDefinitions()) { const row = new Setting(this.containerEl).setName(d.name); if (d.desc) row.setDesc(d.desc); (d.render as (row: Setting) => void)(row); }
	}
}
