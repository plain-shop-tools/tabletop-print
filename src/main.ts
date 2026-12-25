import { App, Notice, Plugin, PluginSettingTab, Setting, TFile, TFolder } from 'obsidian';
import { INCH, Orientation, PAPERS, PaperId } from './layout';
import { isProKey } from './key';
import { MapModal } from './map-modal';
import { MinisModal, PicturePicker, SHOP } from './minis-modal';
import { isPicture, load } from './pictures';

export interface Saved { paper: PaperId; orientation: Orientation; squareMm: number; marginMm: number; overlapMm: number; wholeSquares: boolean; plan: boolean; key: string }
const DEFAULTS: Saved = { paper: 'a4', orientation: 'auto', squareMm: INCH, marginMm: 8, overlapMm: 8, wholeSquares: true, plan: true, key: '' };

export default class TabletopPrint extends Plugin {
	saved!: Saved;
	pro = false;

	async onload(): Promise<void> {
		this.saved = Object.assign({}, DEFAULTS, await this.loadData() as Partial<Saved> | null);
		this.pro = await isProKey(this.saved.key);
		this.addSettingTab(new Options(this.app, this));
		this.addCommand({ id: 'print-map', name: 'Print a battle map', callback: () => {
			const open = this.app.workspace.getActiveFile();
			if (isPicture(open)) void this.printMap(open); else new PicturePicker(this.app, 'Choose a map', f => void this.printMap(f)).open();
		} });
		this.addCommand({ id: 'print-minis', name: 'Print paper minis', callback: () => { const open = this.app.workspace.getActiveFile(); this.printMinis(isPicture(open) ? [open] : []); } });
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
	}
	async store(): Promise<void> { await this.saveData(this.saved); }
	private async printMap(file: TFile): Promise<void> {
		try { new MapModal(this.app, await load(this.app, file), this.saved, () => this.store()).open(); } catch (e) { new Notice((e as Error).message); }
	}
	private printMinis(files: TFile[]): void { new MinisModal(this.app, files, this.saved, this.pro).open(); }
}

class Options extends PluginSettingTab {
	constructor(app: App, private readonly plugin: TabletopPrint) { super(app, plugin); }
	display(): void {
		const { containerEl, plugin } = this, s = plugin.saved;
		containerEl.empty();
		new Setting(containerEl).setName('Paper').addDropdown(d => { for (const [id, p] of Object.entries(PAPERS)) d.addOption(id, p.name); d.setValue(s.paper).onChange(async v => { s.paper = v as PaperId; await plugin.store(); }); });
		const mm = (name: string, desc: string, key: 'squareMm' | 'marginMm' | 'overlapMm', min: number, max: number): void => {
			new Setting(containerEl).setName(name).setDesc(desc).addText(t => {
				t.inputEl.type = 'number'; t.inputEl.step = 'any'; t.inputEl.min = String(min); t.inputEl.max = String(max);
				t.setValue(String(s[key])).onChange(async v => { const n = Number(v); const ok = v !== '' && n >= min && n <= max; t.inputEl.toggleClass('ttp-wrong', !ok); if (ok) { s[key] = n; await plugin.store(); } });
			});
		};
		mm('Size of a square', 'In millimeters. 25.4 is one inch, the usual size for minis.', 'squareMm', 5, 100);
		mm('Margin', 'In millimeters. Most printers leave at least 5 blank.', 'marginMm', 0, 30);
		mm('Glue strip', 'In millimeters. How far each page repeats the next one.', 'overlapMm', 0, 30);
		new Setting(containerEl).setName('Pro').setHeading();
		const about = createFragment(f => { f.appendText('Map printing is free. Pro is a one-time purchase that prints more than 8 minis in one PDF, numbers them and colors their bases. '); f.createEl('a', { text: 'Get Pro', href: SHOP }); });
		const status = new Setting(containerEl).setName('Pro key').setDesc(about);
		const state = status.descEl.createDiv();
		const show = (): void => state.setText(plugin.pro ? 'Pro is on. Thank you.' : s.key ? 'This key does not match. Copy it again from the file you bought.' : '');
		status.addText(t => t.setPlaceholder('TTP-').setValue(s.key).onChange(async v => { s.key = v.trim(); plugin.pro = await isProKey(s.key); await plugin.store(); show(); }));
		show();
	}
}
