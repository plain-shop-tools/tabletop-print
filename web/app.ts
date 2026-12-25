import { INCH, MapLayout, Mini, MiniStyle, Orientation, PAPERS, PaperId, layoutMap, layoutMinis } from '../src/layout';
import { isProKey } from '../src/key';
import { mapPdf, miniPdf } from '../src/pdf';
import { Art, GridGuess, forPdf, guessGrid, open } from './pictures';
import { mapPage, miniPage } from './preview';
import sampleMap from './samples/Sunken vault 24x16.jpg';
import goblin from './samples/Goblin.png';
import knight from './samples/Knight.png';
import skeleton from './samples/Skeleton.png';
import wizard from './samples/Wizard.png';

const FREE_MINIS = 8, MOST_MINIS = 500, MOST_PAGES = 400, SHOWN = 12, BASE = 8, STORE = 'tabletop-print';
const SHOP = 'https://www.getly.store/store/daniel-studio-my2uqdsc';
const SIZES: [number, string][] = [[0.5, 'Tiny, ½ square'], [1, 'Medium, 1 square'], [2, 'Large, 2'], [3, 'Huge, 3'], [4, 'Gargantuan, 4']];
interface Saved { paper: PaperId; orientation: Orientation; squareMm: number; marginMm: number; overlapMm: number; wholeSquares: boolean; plan: boolean; key: string }
const saved: Saved = { paper: navigator.language === 'en-US' ? 'letter' : 'a4', orientation: 'auto', squareMm: INCH, marginMm: 8, overlapMm: 8, wholeSquares: true, plan: true, key: '' };
// Storage can be switched off inside another site's frame; the tool works without it.
try { Object.assign(saved, JSON.parse(localStorage.getItem(STORE) ?? '{}')); } catch { /* keep the defaults */ }
if (!(saved.paper in PAPERS)) saved.paper = 'a4';
const store = (): void => { try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch { /* not kept */ } };

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const input = (id: string): HTMLInputElement => $<HTMLInputElement>(id), select = (id: string): HTMLSelectElement => $<HTMLSelectElement>(id);
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

interface Row { art: Art; squares: number; copies: number; sample: boolean }
let mode: 'map' | 'minis' = 'map', pro = false, busy = false, problem = '';
let map: Art | null = null, mapIsSample = false, guess: GridGuess | null = null, squares = 0, skip = new Set<string>(), layout: MapLayout | null = null, mapTurn = 0;
let rows: Row[] = [], color = '', numbers = false, style: MiniStyle = 'standee';

// --- Maps
function showMap(art: Art, sample: boolean): void {
	map?.bitmap.close();
	map = art; mapIsSample = sample; guess = guessGrid(art); squares = guess?.squares ?? 0; skip.clear();
	input('squares').value = squares ? String(squares) : '';
	$('map-name').textContent = sample ? 'Sample map, or drop your own here' : art.name;
	$('squares-note').textContent = guess ? (guess.from === 'name' ? 'Read from the file name.' : 'Found in the picture. Check it against your map.') : 'Count the squares along the top edge of the map.';
	refresh();
}
function planMap(): { text: string; ok: boolean } {
	layout = null;
	if (!map) return { text: 'Choose a map to start.', ok: false };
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
	const minis: Mini[] = [];
	rows.forEach((r, image) => { for (let i = 0; i < r.copies; i++) minis.push({ image, squares: r.squares, number: pro && numbers ? i + 1 : null }); });
	const o = { style, squareMm: saved.squareMm, paper: saved.paper, marginMm: saved.marginMm, gapMm: 2, baseMm: BASE };
	return { o, plan: layoutMinis(minis, o) };
}
function countMinis(): { text: string; ok: boolean } {
	const n = rows.reduce((sum, r) => sum + r.copies, 0);
	if (!n) return { text: 'Add the pictures you want to print.', ok: false };
	if (n > MOST_MINIS) return { text: `One PDF holds up to ${MOST_MINIS} minis.`, ok: false };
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
		size.append(...SIZES.map(([v, text]) => new Option(text, String(v)))); size.value = String(row.squares); size.setAttribute('aria-label', `Size of ${row.art.name}`);
		size.onchange = () => { row.squares = Number(size.value); refresh(); };
		copies.type = 'number'; copies.min = '1'; copies.max = '99'; copies.value = String(row.copies); copies.setAttribute('aria-label', `Copies of ${row.art.name}`);
		copies.oninput = () => { row.copies = Math.max(0, Math.min(99, Math.floor(Number(copies.value) || 0))); refresh(); };
		set.className = 'set'; set.append(size, copies); li.append(img, name, away, set);
		return li;
	}));
	refresh();
}
function showPro(): void {
	input('numbers').disabled = select('color').disabled = !pro;
	$('buy').hidden = pro;
	$('pro-text').textContent = pro ? `Pro is on: up to ${MOST_MINIS} minis in one PDF.` : `Free: ${FREE_MINIS} minis in one PDF, as many PDFs as you like. Pro: up to ${MOST_MINIS} at once, plus numbers and base colors to tell four goblins apart.`;
	refresh();
}

// --- The mat
/** Largest page width that shows all pages without scrolling, but never too small to read. */
function fit(cols: number, count: number, ratio: number, gap: number, least: number): number {
	const mat = $('mat'), css = getComputedStyle(mat), pad = parseFloat(css.paddingLeft) * 2, W = mat.clientWidth - pad, H = mat.clientHeight - pad, lines = Math.ceil(count / cols);
	return Math.max(least, Math.min((W - gap * (cols - 1)) / cols, (H - gap * (lines - 1)) / lines * ratio));
}
function paint(): void {
	const pages = $('pages'), more = $('more'), focus = (document.activeElement as HTMLElement | null)?.dataset?.label;
	more.textContent = '';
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
			b.append(mapPage(art, l, t, input('grid').checked ? saved.squareMm : 0, px));
			b.onclick = () => { if (l.tiles.length < 2) return; if (!skip.delete(t.label)) skip.add(t.label); refresh(); };
			return b;
		}));
		if (focus) pages.querySelector<HTMLElement>(`[data-label="${focus}"]`)?.focus({ preventScroll: true });
		return;
	}
	let plan;
	try { plan = planMinis().plan; } catch { return pages.replaceChildren(); }
	const shown = plan.pages.slice(0, SHOWN), ratio = plan.pageW / plan.pageH;
	if (!shown.length) return pages.replaceChildren();
	let cols = 1, px = 0;
	for (let c = 1; c <= shown.length; c++) { const p = fit(c, shown.length, ratio, 16, 0); if (p > px) { px = p; cols = c; } }
	if (px < 200) { const room = $('mat').clientWidth - 48; px = Math.min(260, room); cols = Math.max(1, Math.min(shown.length, Math.floor((room + 16) / (px + 16)))); }
	lay(cols, px, 16, shown.map((minis, i) => {
		const d = document.createElement('div'), page = miniPage(rows.map(r => r.art), minis, plan.pageW, plan.pageH, { style, baseMm: BASE, color: pro ? color : '' }, px);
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
	const pictures = files.filter(f => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name));
	problem = files.length && !pictures.length ? 'That is not a picture. Use PNG, JPEG or WebP.' : '';
	const read = async (f: File): Promise<Art> => open(f.name, new Uint8Array(await f.arrayBuffer()));
	if (pictures.length && mode === 'map') {
		const turn = ++mapTurn;
		try { const art = await read(pictures[0]); if (turn === mapTurn) return showMap(art, false); art.bitmap.close(); return; } catch (e) { problem = (e as Error).message; }
	} else if (pictures.length) {
		const added: Row[] = [];
		for (const f of pictures) try { added.push({ art: await read(f), squares: 1, copies: 1, sample: false }); } catch (e) { problem = (e as Error).message; }
		if (added.length) { rows = [...rows.filter(r => !r.sample), ...added]; return drawList(); }
	}
	refresh();
}
function download(name: string, bytes: Uint8Array): void {
	const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/pdf' }));
	a.href = url; a.download = `${name.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Map'}.pdf`; document.body.append(a); a.click(); a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function save(): Promise<void> {
	if (busy) return;
	busy = true; problem = ''; refresh();
	let done = '';
	try {
		if (mode === 'map' && map && layout) {
			const title = map.name;
			download(`${title} - print`, await mapPdf(await forPdf(map), layout, { grid: input('grid').checked ? 'square' : 'none', squareMm: saved.squareMm, labels: true, plan: saved.plan, skip: new Set(skip), title }));
		} else {
			const { o, plan } = planMinis(), pics = [], c = pro ? color : '';
			for (const r of rows) pics.push(await forPdf(r.art, 1600));
			download('Paper minis', await miniPdf(pics, plan, { ...o, title: 'Paper minis', baseColor: c ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255) as [number, number, number] : null }));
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
input('squares').oninput = () => { squares = Number(input('squares').value); skip.clear(); refresh(); };
input('grid').onchange = refresh;
for (const [id, key] of [['plan', 'plan'], ['whole', 'wholeSquares']] as const) { input(id).checked = saved[key]; input(id).onchange = () => { saved[key] = input(id).checked; if (key === 'wholeSquares') skip.clear(); store(); refresh(); }; }
for (const [id, key] of [['square', 'squareMm'], ['margin', 'marginMm'], ['overlap', 'overlapMm']] as const) {
	const f = input(id); f.value = String(saved[key]);
	f.oninput = () => { const n = Number(f.value), ok = f.value !== '' && n >= Number(f.min) && n <= Number(f.max); f.classList.toggle('wrong', !ok); f.setAttribute('aria-invalid', String(!ok)); if (ok) { saved[key] = n; skip.clear(); store(); refresh(); } };
}
select('style').onchange = () => { style = select('style').value as MiniStyle; refresh(); };
input('numbers').onchange = () => { numbers = input('numbers').checked; refresh(); };
select('color').onchange = () => { color = select('color').value; refresh(); };
document.querySelectorAll<HTMLInputElement>('input[name=mode]').forEach(r => { r.checked = r.value === mode; r.onchange = () => { mode = r.value as typeof mode; problem = ''; $('map').hidden = mode !== 'map'; $('minis').hidden = mode !== 'minis'; refresh(); }; });
$<HTMLAnchorElement>('shop').href = SHOP;
$('key-form').onsubmit = e => {
	e.preventDefault();
	void isProKey(input('key').value).then(ok => {
		if (ok) { saved.key = input('key').value.trim(); store(); pro = true; showPro(); $('numbers').focus(); } else $('key-note').textContent = 'That key does not match. Copy it from the file you bought.';
	}).catch(() => { $('key-note').textContent = 'This browser cannot check keys here. Open the page over https.'; });
};
$('pick-map').onclick = $('pick-minis').onclick = () => { input('file').multiple = mode === 'minis'; input('file').click(); };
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
	for (const [name, bytes, copies, size] of [['Goblin', goblin, 4, 1], ['Knight', knight, 1, 1], ['Skeleton', skeleton, 2, 1], ['Wizard', wizard, 1, 1]] as const) samples.push({ art: await open(name, bytes), copies, squares: size, sample: true });
	if (!rows.length) { rows = samples; drawList(); }
})();
