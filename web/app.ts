import { BASE_COLORS, FREE_MINIS, INCH, MINI_SIZES, MOST_COPIES, MOST_MINIS, MapLayout, MiniOptions, MiniRow, MiniStyle, Orientation, PAPERS, PaperId, cleanRow, countNote, expandMinis, layoutMap, layoutMinis, newRow, otherSide } from '../src/layout';
import { isProKey } from '../src/key';
import { mapPdf, miniPdf } from '../src/pdf';
import { mapSheet, miniSheet } from '../src/preview';
import { Art, GridGuess, canvasOf, forPdf, guessGrid, open } from './pictures';
import sampleMap from './samples/Sunken vault 24x16.jpg';
import goblin from './samples/Goblin.png';
import knight from './samples/Knight.png';
import skeleton from './samples/Skeleton.png';
import wizard from './samples/Wizard.png';

const MOST_PAGES = 400, SHOWN = 12, BASE = 8, STORE = 'tabletop-print';
const SHOP = 'https://www.getly.store/product/tabletop-print-pro-numbered-paper-minis-from-your-own-token-art-obsidian-plugin-';
interface Saved { paper: PaperId; orientation: Orientation; squareMm: number; marginMm: number; overlapMm: number; wholeSquares: boolean; plan: boolean; key: string }
const saved: Saved = { paper: navigator.language === 'en-US' ? 'letter' : 'a4', orientation: 'auto', squareMm: INCH, marginMm: 8, overlapMm: 8, wholeSquares: true, plan: true, key: '' };
// Storage can be switched off inside another site's frame; the tool works without it.
try { Object.assign(saved, JSON.parse(localStorage.getItem(STORE) ?? '{}')); } catch { /* keep the defaults */ }
if (!(saved.paper in PAPERS)) saved.paper = 'a4';
const store = (): void => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* not kept */ } };

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const input = (id: string): HTMLInputElement => $<HTMLInputElement>(id), select = (id: string): HTMLSelectElement => $<HTMLSelectElement>(id);
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

interface Row extends MiniRow { art: Art; sample: boolean }
let mode: 'map' | 'minis' = 'map', pro = false, busy = false, problem = '';
let map: Art | null = null, mapIsSample = false, guess: GridGuess | null = null, squares = 0, skip = new Set<string>(), layout: MapLayout | null = null, mapTurn = 0;
let rows: Row[] = [], numbers = true, style: MiniStyle = 'standee';

// --- Maps
function showMap(art: Art, sample: boolean): void {
	map?.bitmap.close();
	map = art; mapIsSample = sample; guess = guessGrid(art); squares = guess?.squares ?? 0; skip.clear();
	input('squares').value = squares ? String(squares) : ''; input('down').value = squares ? String(otherSide(squares, art.bitmap.width, art.bitmap.height)) : '';
	$('map-name').textContent = sample ? 'Sample map, or drop your own here' : art.name;
	refresh();
}
function planMap(): { text: string; ok: boolean } {
	layout = null;
	if (!map) return { text: 'Choose a map to start.', ok: false };
	$('squares-note').textContent = countNote(guess?.squares === squares ? guess.from : null, squares, map.bitmap.width, map.bitmap.height);
	let l: MapLayout;
	try { l = layoutMap({ squares, squareMm: saved.squareMm, paper: saved.paper, orientation: saved.orientation, marginMm: saved.marginMm, overlapMm: saved.overlapMm, wholeSquares: saved.wholeSquares }, map.bitmap.width, map.bitmap.height); } catch (e) { return { text: (e as Error).message, ok: false }; }
	if (l.tiles.length > MOST_PAGES) return { text: `That makes ${l.tiles.length} pages. Check the number of squares.`, ok: false };
	layout = l;
	const n = l.tiles.length - skip.size, metric = saved.paper === 'a4' || saved.paper === 'a3', size = (mm: number): string => metric ? `${Math.round(mm / 10)} cm` : `${Math.round(mm / INCH)} in`;
	if (!n) return { text: 'Every page is left out. Click a page to bring it back.', ok: false };
	return { text: `${plural(n, 'page')}${saved.plan && l.tiles.length > 1 ? ' and a plan' : ''}. The map will be ${size(l.mapW)} by ${size(l.mapH)}.${l.tiles.length > 1 ? ' Click a page to leave it out.' : ''}`, ok: true };
}

// --- Minis
function planMinis() {
	const o: MiniOptions = { style, squareMm: saved.squareMm, paper: saved.paper, marginMm: saved.marginMm, gapMm: 2, baseMm: BASE };
	return { o, plan: layoutMinis(expandMinis(rows.map((r, image) => ({ ...r, image })), numbers, pro), o) };
}
function countMinis(): { text: string; ok: boolean } {
	const n = rows.reduce((sum, r) => sum + r.copies, 0);
	if (!n) return { text: 'Add the pictures you want to print.', ok: false };
	if (n > MOST_MINIS) return { text: `${n} minis. One PDF holds up to ${MOST_MINIS} minis.`, ok: false };
	try {
		const { plan } = planMinis();
		if (!pro && n > FREE_MINIS) return { text: `${n} minis. Without Pro one PDF holds ${FREE_MINIS}.`, ok: false };
		return { text: `${plural(n, 'mini')} on ${plural(plan.pages.length, 'page')}.`, ok: true };
	} catch (e) { return { text: (e as Error).message, ok: false }; }
}
function drawList(): void {
	$('minis-note').textContent = rows.some(r => r.sample) ? 'Sample art, or drop your own here' : '';
	$('list').replaceChildren(...rows.map(row => {
		const li = document.createElement('li'), img = new Image(), name = document.createElement('span'), away = document.createElement('button'), set = document.createElement('div'), size = document.createElement('select'), copies = document.createElement('input');
		img.src = row.art.thumb; img.alt = ''; name.className = 'name'; name.textContent = row.art.name;
		away.type = 'button'; away.className = 'drop'; away.textContent = '×'; away.setAttribute('aria-label', `Remove ${row.art.name}`);
		away.onclick = () => { rows = rows.filter(r => r !== row); row.art.bitmap.close(); drawList(); $('pick-minis').focus(); };
		size.append(...MINI_SIZES.map(([v, text]) => new Option(text, String(v)))); size.value = String(row.squares); size.setAttribute('aria-label', `Size of ${row.art.name}`);
		size.onchange = () => { row.squares = Number(size.value); refresh(); };
		copies.type = 'number'; copies.min = '1'; copies.max = String(MOST_COPIES); copies.value = String(row.copies); copies.setAttribute('aria-label', `Copies of ${row.art.name}`);
		copies.oninput = () => { row.copies = cleanRow({ copies: copies.value }).copies; refresh(); };
		set.className = 'set'; set.append(size, copies); li.append(img, name, away, set);
		if (pro) li.append(extras(row));
		return li;
	}));
	refresh();
}
/** What Pro adds to a line: a label, the first number and a base color. */
function extras(row: Row): HTMLElement {
	const box = document.createElement('div'), label = document.createElement('input'), color = document.createElement('select'), name = row.art.name;
	box.className = 'extras'; label.type = 'text'; label.maxLength = 12; label.value = row.label; label.placeholder = 'Label'; label.setAttribute('aria-label', `Label of ${name}`);
	label.oninput = () => { row.label = label.value; refresh(); };
	box.append(label);
	if (numbers) {
		const first = document.createElement('input');
		first.type = 'number'; first.min = '0'; first.max = '999'; first.value = String(row.first); first.setAttribute('aria-label', `First number of ${name}`);
		first.oninput = () => { row.first = cleanRow({ first: first.value }).first; refresh(); };
		box.append('from', first);
	}
	color.append(...BASE_COLORS.map(([v, text]) => new Option(text, v))); color.value = row.color; color.setAttribute('aria-label', `Base color of ${name}`);
	color.onchange = () => { row.color = color.value; refresh(); };
	box.append(color);
	return box;
}
function showPro(): void {
	$('pro-tools').hidden = !pro; $('buy').hidden = pro;
	$('pro-text').textContent = pro ? `Pro is on: up to ${MOST_MINIS} minis in one PDF.` : `Free: ${FREE_MINIS} minis in one PDF, as many PDFs as you like. Pro: up to ${MOST_MINIS} at once, numbers, labels and base colors for each group, and sets you can save and print again.`;
	drawList();
}

// --- The mat
/** Largest page width that shows all pages without scrolling, but never too small to read. */
function fit(cols: number, count: number, ratio: number, gap: number, least: number): number {
	const mat = $('mat'), css = getComputedStyle(mat), pad = parseFloat(css.paddingLeft) * 2, W = mat.clientWidth - pad, H = mat.clientHeight - pad, lines = Math.ceil(count / cols);
	return Math.max(least, Math.min((W - gap * (cols - 1)) / cols, (H - gap * (lines - 1)) / lines * ratio));
}
function screen(w: number, h: number, px: number, draw: (c: CanvasRenderingContext2D, mm: number) => void): HTMLCanvasElement {
	const k = px * Math.min(2, window.devicePixelRatio || 1) / w, [canvas, c] = canvasOf(w * k, h * k);
	c.scale(k, k); draw(c, w / px);
	return canvas;
}
function paint(): void {
	const pages = $('pages'), more = $('more'), focus = (document.activeElement as HTMLElement | null)?.dataset?.label;
	more.textContent = ''; $('legend').hidden = !(mode === 'map' && layout && layout.tiles.length > 1 && layout.overlap > 0);
	const lay = (cols: number, px: number, gap: number, items: HTMLElement[]): void => {
		pages.style.gridTemplateColumns = `repeat(${cols}, ${Math.floor(px)}px)`; pages.style.gap = `${gap}px`; pages.replaceChildren(...items);
	};
	if (mode === 'map') {
		const l = layout, art = map;
		if (!art) return pages.replaceChildren();
		if (!l) { const p = document.createElement('div'); p.append(art.preview); return lay(1, fit(1, 1, art.preview.width / art.preview.height, 0, 80), 0, [p]); }
		const gap = l.cols > 8 || l.rows > 8 ? 4 : 10, px = fit(l.cols, l.tiles.length, l.pageW / l.pageH, gap, 36);
		lay(l.cols, px, gap, l.tiles.map(t => {
			const b = document.createElement('button'), off = skip.has(t.label);
			b.type = 'button'; b.dataset.label = t.label; b.className = off ? 'off' : ''; b.setAttribute('aria-pressed', String(!off)); b.setAttribute('aria-label', `Print page ${t.label}`);
			b.append(screen(l.pageW, l.pageH, px, (c, mm) => mapSheet(c, art.preview, l, t, input('grid').checked ? saved.squareMm : 0, mm)));
			b.onclick = () => { if (l.tiles.length < 2) return; if (!skip.delete(t.label)) skip.add(t.label); refresh(); };
			return b;
		}));
		if (focus) pages.querySelector<HTMLElement>(`[data-label="${focus}"]`)?.focus({ preventScroll: true });
		return;
	}
	let plan, o: MiniOptions;
	try { ({ plan, o } = planMinis()); } catch { return pages.replaceChildren(); }
	const shown = plan.pages.slice(0, SHOWN), ratio = plan.pageW / plan.pageH;
	if (!shown.length) return pages.replaceChildren();
	let cols = 1, px = 0;
	for (let c = 1; c <= shown.length; c++) { const p = fit(c, shown.length, ratio, 16, 0); if (p > px) { px = p; cols = c; } }
	if (px < 200) { const room = $('mat').clientWidth - 48; px = Math.min(260, room); cols = Math.max(1, Math.min(shown.length, Math.floor((room + 16) / (px + 16)))); }
	lay(cols, px, 16, shown.map((minis, i) => {
		const d = document.createElement('div'), page = screen(plan.pageW, plan.pageH, px, (c, mm) => miniSheet(c, rows.map(r => r.art.preview), minis, plan, o, mm));
		page.setAttribute('role', 'img'); page.setAttribute('aria-label', `Page ${i + 1} with ${plural(minis.length, 'mini')}`); d.append(page); return d;
	}));
	if (plan.pages.length > SHOWN) more.textContent = `The first ${SHOWN} of ${plan.pages.length} pages.`;
}
let waiting = 0;
function refresh(): void {
	const { text, ok } = mode === 'map' ? planMap() : countMinis(), button = $<HTMLButtonElement>('save');
	$('summary').textContent = text; $('problem').textContent = problem;
	button.disabled = !ok || busy; button.textContent = busy ? 'Saving…' : 'Save PDF';
	cancelAnimationFrame(waiting); waiting = requestAnimationFrame(paint);
}

// --- Files in, PDF out
async function take(files: File[]): Promise<void> {
	const set = files.find(f => /\.minis\.json$/i.test(f.name));
	if (set) return openSet(set);
	const pictures = files.filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name));
	problem = files.length && !pictures.length ? 'That is not a picture. Use PNG, JPEG or WebP.' : '';
	const read = async (f: File): Promise<Art> => open(f.name, new Uint8Array(await f.arrayBuffer()));
	if (pictures.length && mode === 'map') {
		const turn = ++mapTurn;
		try { const art = await read(pictures[0]); if (turn === mapTurn) return showMap(art, false); art.bitmap.close(); return; } catch (e) { problem = (e as Error).message; }
	} else if (pictures.length) {
		const added: Row[] = [];
		for (const f of pictures) try { added.push({ art: await read(f), ...newRow(), sample: false }); } catch (e) { problem = (e as Error).message; }
		if (added.length) { rows = [...rows.filter(r => !r.sample), ...added]; return drawList(); }
	}
	refresh();
}
// A set holds the pictures too, so it opens on any device.
const to64 = (bytes: Uint8Array): Promise<string> => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(',')[1] ?? ''); r.onerror = () => fail(new Error('The set could not be read.')); r.readAsDataURL(new Blob([bytes.slice().buffer])); });
async function saveSet(): Promise<void> {
	const name = input('set-name').value.trim() || 'My set';
	try {
		const list = [];
		for (const { art, sample, ...row } of rows) list.push({ ...row, name: art.name, picture: await to64(art.bytes) });
		problem = list.length ? '' : 'Add pictures before you save the set.';
		if (list.length) download(`${name}.minis.json`, JSON.stringify({ tool: STORE, version: 1, name, style, numbers, rows: list }), 'application/json');
	} catch (e) { problem = (e as Error).message; }
	refresh();
}
async function openSet(file: File): Promise<void> {
	const added: Row[] = [];
	problem = '';
	try {
		if (!pro) throw new Error('Saved sets are part of Pro. Add your key first.');
		let set: { tool?: unknown; name?: unknown; style?: unknown; numbers?: unknown; rows?: unknown };
		try { set = JSON.parse(await file.text()); } catch { set = {}; }
		if (!set || set.tool !== STORE || !Array.isArray(set.rows)) throw new Error(`"${file.name}" is not a saved set.`);
		for (const r of set.rows.slice(0, MOST_MINIS) as Record<string, unknown>[]) {
			const name = String(r?.name ?? 'Mini').slice(0, 120);
			try { added.push({ art: await open(`${name}.png`, Uint8Array.from(atob(String(r.picture)), c => c.charCodeAt(0))), ...cleanRow(r), sample: false }); } catch { problem = `The picture "${name}" in this set is damaged.`; }
		}
		if (!added.length) throw new Error(problem || 'This set is empty.');
		for (const r of rows) r.art.bitmap.close();
		rows = added; style = set.style === 'flat' ? 'flat' : 'standee'; numbers = !!set.numbers;
		select('style').value = style; input('numbers').checked = numbers; input('set-name').value = String(set.name ?? '').slice(0, 60);
		if (mode !== 'minis') document.querySelector<HTMLInputElement>('input[value=minis]')?.click();
		drawList();
	} catch (e) { problem = (e as Error).message; refresh(); }
}
function download(name: string, data: Uint8Array | string, type: string): void {
	const a = document.createElement('a'), url = URL.createObjectURL(new Blob([typeof data === 'string' ? data : data.slice().buffer], { type }));
	a.href = url; a.download = name.replace(/[\\/:*?"<>|]/g, ' ').trim(); document.body.append(a); a.click(); a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function save(): Promise<void> {
	if (busy) return;
	busy = true; problem = ''; refresh();
	let done = '';
	try {
		if (mode === 'map' && map && layout) {
			const title = map.name;
			download(`${title} - print.pdf`, await mapPdf(await forPdf(map), layout, { grid: input('grid').checked ? 'square' : 'none', squareMm: saved.squareMm, labels: true, plan: saved.plan, skip: new Set(skip), title }), 'application/pdf');
		} else {
			const { o, plan } = planMinis(), pics = [], name = pro && input('set-name').value.trim();
			for (const r of rows) pics.push(await forPdf(r.art, 1600));
download(name ? `Paper minis - ${name}.pdf` : 'Paper minis.pdf', await miniPdf(pics, plan, { ...o, title: 'Paper minis' }), 'application/pdf');
		}
		done = 'Saved. Print it at 100%, not "Fit to page".';
	} catch (e) { problem = `The PDF was not saved. ${(e as Error).message}`; }
	busy = false; refresh();
	if (done) $('summary').textContent = done;
}

// --- Controls
for (const id of ['paper', 'paper2']) {
	const s = select(id);
	s.append(...Object.entries(PAPERS).map(([v, p]) => new Option(p.name, v))); s.value = saved.paper;
	s.onchange = () => { saved.paper = s.value as PaperId; select('paper').value = select('paper2').value = s.value; skip.clear(); store(); refresh(); };
}
select('turn').value = saved.orientation;
select('turn').onchange = () => { saved.orientation = select('turn').value as Orientation; skip.clear(); store(); refresh(); };
/** Either side sets the other, because the picture's shape is known. */
const count = (id: 'squares' | 'down', twin: 'squares' | 'down'): void => { input(id).oninput = () => {
	const n = Number(input(id).value), w = map?.bitmap.width ?? 1, h = map?.bitmap.height ?? 1, across = id === 'squares';
	squares = across ? n : n * w / h; input(twin).value = n > 0 ? String(across ? otherSide(n, w, h) : otherSide(n, h, w)) : ''; skip.clear(); refresh();
}; };
count('squares', 'down'); count('down', 'squares');
const showScale = (): void => { $('square-field').hidden = select('scale').value === 'inch'; };
select('scale').value = saved.squareMm === INCH ? 'inch' : 'other'; showScale();
select('scale').onchange = () => { showScale(); if (select('scale').value === 'inch') { input('square').value = String(INCH); input('square').dispatchEvent(new Event('input')); } else input('square').focus(); };
input('grid').onchange = refresh;
for (const [id, key] of [['plan', 'plan'], ['whole', 'wholeSquares']] as const) { input(id).checked = saved[key]; input(id).onchange = () => { saved[key] = input(id).checked; if (key === 'wholeSquares') skip.clear(); store(); refresh(); }; }
for (const [id, key] of [['square', 'squareMm'], ['margin', 'marginMm'], ['overlap', 'overlapMm']] as const) {
	const f = input(id); f.value = String(saved[key]);
	f.oninput = () => { const n = Number(f.value), ok = f.value !== '' && n >= Number(f.min) && n <= Number(f.max); f.classList.toggle('wrong', !ok); f.setAttribute('aria-invalid', String(!ok)); if (ok) { saved[key] = n; skip.clear(); store(); refresh(); } };
}
select('style').onchange = () => { style = select('style').value as MiniStyle; refresh(); };
input('numbers').onchange = () => { numbers = input('numbers').checked; drawList(); };
$('set-form').onsubmit = e => { e.preventDefault(); void saveSet(); };
document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach(r => { r.checked = r.value === mode; r.onchange = () => { mode = r.value as typeof mode; problem = ''; $('map').hidden = mode !== 'map'; $('minis').hidden = mode !== 'minis'; refresh(); }; });
$<HTMLAnchorElement>('shop').href = SHOP;
$('key-form').onsubmit = e => {
	e.preventDefault();
	void isProKey(input('key').value).then(ok => {
		if (ok) { saved.key = input('key').value.trim(); store(); pro = true; showPro(); $('numbers').focus(); } else $('key-note').textContent = 'That key does not match. Copy it from the file you bought.';
	}).catch(() => { $('key-note').textContent = 'This browser cannot check keys here. Open the page over https.'; });
};
$('pick-map').onclick = $('pick-minis').onclick = () => { input('file').multiple = mode === 'minis'; input('file').accept = mode === 'minis' && pro ? 'image/*,.json' : 'image/*'; input('file').click(); };
input('file').onchange = () => { const files = Array.from(input('file').files ?? []); input('file').value = ''; void take(files); };
$('save').onclick = () => void save();
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); void take(Array.from(e.dataTransfer?.files ?? [])); });
addEventListener('paste', e => { const files = Array.from(e.clipboardData?.files ?? []); if (files.length) void take(files); });
new ResizeObserver(() => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(paint); }).observe($('mat'));

void (async () => {
	try { pro = await isProKey(saved.key); } catch { /* no key check without https */ }
	showPro();
	const turn = mapTurn, art = await open('Sunken vault 24x16.jpg', sampleMap);
	if (turn === mapTurn) showMap(art, true);
	const samples: Row[] = [];
	for (const [name, bytes, copies, size] of [['Goblin', goblin, 4, 1], ['Knight', knight, 1, 1], ['Skeleton', skeleton, 2, 1], ['Wizard', wizard, 1, 1]] as const) samples.push({ art: await open(name, bytes), ...newRow(), copies, squares: size, sample: true });
	if (!rows.length) { rows = samples; drawList(); }
})();
