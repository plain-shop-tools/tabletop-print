// Page and sheet arithmetic. All lengths are millimetres. No DOM, no Obsidian.
export const INCH = 25.4;
export type PaperId = 'a4' | 'letter' | 'a3' | 'legal' | 'tabloid';
export const PAPERS: Record<PaperId, { name: string; w: number; h: number; metric?: boolean }> = {
	a4: { name: 'A4', w: 210, h: 297, metric: true },
	letter: { name: 'US Letter', w: 215.9, h: 279.4 },
	a3: { name: 'A3', w: 297, h: 420, metric: true },
	legal: { name: 'US Legal', w: 215.9, h: 355.6 },
	tabloid: { name: 'US Tabloid', w: 279.4, h: 431.8 },
};
export type Orientation = 'auto' | 'portrait' | 'landscape';

export interface MapOptions {
	/** Map width in grid squares; may be fractional. */
	squares: number;
	/** Printed size of one square. */
	squareMm: number;
	paper: PaperId;
	orientation: Orientation;
	marginMm: number;
	overlapMm: number;
	/** End each page on a grid line. */
	wholeSquares: boolean;
}
export interface Tile { col: number; row: number; label: string; x: number; y: number; w: number; h: number }
export interface MapLayout {
	pageW: number; pageH: number; margin: number; metric: boolean;
	mapW: number; mapH: number;
	stepX: number; stepY: number; overlap: number;
	cols: number; rows: number; tiles: Tile[];
}
type Plan = Omit<MapLayout, 'tiles'> & { roomW: number; roomH: number };
/** Pages of the map in one PDF. The page with the plan comes on top. */
export const MOST_PAGES = 400;

/** A, B … Z, AA, AB … */
export function columnName(i: number): string {
	let s = '';
	for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
	return s;
}

function step(room: number, overlap: number, square: number, whole: boolean): number {
	const free = room - overlap;
	const snapped = Math.floor(free / square + 1e-6) * square;
	return whole && snapped > 0 ? snapped : free;
}
/** Pages needed so that `length` is covered; the last page has no neighbour, so it fills its glue strip too. */
function count(length: number, stepMm: number, room: number, overlap: number): number {
	return length <= room + 1e-6 ? 1 : Math.ceil((length - overlap) / stepMm - 1e-6);
}

/** Counts the pages without making them, so that an impossible map costs no memory. */
function measure(o: MapOptions, aspect: number, landscape: boolean): Plan {
	const p = PAPERS[o.paper];
	const pageW = landscape ? p.h : p.w, pageH = landscape ? p.w : p.h;
	const roomW = pageW - 2 * o.marginMm, roomH = pageH - 2 * o.marginMm;
	const mapW = o.squares * o.squareMm, mapH = mapW * aspect;
	const stepX = step(roomW, o.overlapMm, o.squareMm, o.wholeSquares);
	const stepY = step(roomH, o.overlapMm, o.squareMm, o.wholeSquares);
	const cols = count(mapW, stepX, roomW, o.overlapMm), rows = count(mapH, stepY, roomH, o.overlapMm);
	return { pageW, pageH, margin: o.marginMm, metric: !!p.metric, mapW, mapH, stepX, stepY, overlap: o.overlapMm, cols, rows, roomW, roomH };
}
function cut({ roomW, roomH, ...l }: Plan): MapLayout {
	const tiles: Tile[] = [];
	for (let row = 0; row < l.rows; row++) for (let col = 0; col < l.cols; col++) {
		const x = col * l.stepX, y = row * l.stepY;
		tiles.push({
			col, row, label: columnName(col) + String(row + 1), x, y,
			w: Math.min(l.cols === 1 ? roomW : l.stepX + l.overlap, l.mapW - x),
			h: Math.min(l.rows === 1 ? roomH : l.stepY + l.overlap, l.mapH - y),
		});
	}
	return { ...l, tiles };
}

export function checkMapOptions(o: MapOptions): string | null {
	if (!(o.squares >= 1) || !Number.isFinite(o.squares)) return 'Enter how many squares wide the map is, at least 1.';
	if (o.squares > 500) return 'A map can be up to 500 squares wide.';
	if (!(o.squareMm >= 5 && o.squareMm <= 100)) return 'A square can be 5 to 100 mm.';
	if (!(o.marginMm >= 0 && o.marginMm <= 30)) return 'Margins can be 0 to 30 mm.';
	if (!(o.overlapMm >= 0 && o.overlapMm <= 30)) return 'The glue strip can be 0 to 30 mm.';
	return null;
}

export function layoutMap(o: MapOptions, imageW: number, imageH: number): MapLayout {
	const bad = checkMapOptions(o);
	if (bad) throw new Error(bad);
	const aspect = imageH / imageW;
	const portrait = measure(o, aspect, false), landscape = measure(o, aspect, true), pages = (l: Plan): number => l.cols * l.rows;
	const best = o.orientation === 'landscape' || (o.orientation === 'auto' && pages(landscape) < pages(portrait)) ? landscape : portrait;
	if (!(pages(best) <= MOST_PAGES)) throw new Error(`That makes ${pages(best)} pages. One PDF holds up to ${MOST_PAGES}. Check the number of squares, or cut the map into parts.`);
	return cut(best);
}

/** Reads a grid size such as "crypt 30x20.jpg" or "inn_[22x34].png" when it matches the picture's shape. */
export function squaresFromName(name: string, imageW: number, imageH: number): number | null {
	for (const m of name.matchAll(/(\d{1,3})\s*[x×]\s*(\d{1,3})(?!\d)/gi)) {
		const a = Number(m[1]), b = Number(m[2]);
		if (a < 2 || b < 2) continue;
		if (Math.abs(a / b / (imageW / imageH) - 1) < 0.04) return a;
		if (Math.abs(b / a / (imageW / imageH) - 1) < 0.04) return b;
	}
	return null;
}

/** Says where the count came from and whether it fits the picture. */
export function countNote(from: 'name' | 'picture' | null, squares: number, imageW: number, imageH: number): string {
	if (!(squares > 0)) return 'No grid was found in this picture. Count the squares along the top edge or down the side, and type either number.';
	const down = squares * imageH / imageW, off = Math.max(Math.abs(squares - Math.round(squares)), Math.abs(down - Math.round(down)));
	if (off > 0.1) return 'Most maps have whole squares both ways. Check the count, unless this map has a border or is cut off.';
	return from === 'name' ? 'Read from the file name.' : from === 'picture' ? 'Found in the picture. Check it against your map.' : '';
}
/** Squares down for squares across, and back with the picture's sides swapped. */
export const otherSide = (squares: number, side: number, other: number): number => Math.round(squares * other / side * 100) / 100;

export type MiniStyle = 'standee' | 'flat';
export const MINI_SIZES: [number, string][] = [[0.5, 'Tiny, ½ square'], [1, 'Medium, 1 square'], [2, 'Large, 2'], [3, 'Huge, 3'], [4, 'Gargantuan, 4']];
export const BASE_COLORS: [string, string][] = [['', 'Plain base'], ['#b3261e', 'Red'], ['#1f4e9e', 'Blue'], ['#1e6b3a', 'Green'], ['#e0a800', 'Yellow'], ['#5b2a86', 'Purple'], ['#222222', 'Black']];
export const channels = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
export const dark = (hex: string): boolean => { const [r, g, b] = channels(hex); return 0.3 * r + 0.59 * g + 0.11 * b < 0.5; };
export const FREE_MINIS = 8, MOST_MINIS = 500, MOST_COPIES = 99;

/** One line of the list: a picture and how to print it. Label, first number and color belong to Pro. */
export interface MiniRow { squares: number; copies: number; label: string; first: number; color: string }
export const newRow = (): MiniRow => ({ squares: 1, copies: 1, label: '', first: 1, color: '' });
const whole = (v: unknown, low: number, high: number): number => Math.max(low, Math.min(high, Math.floor(Number(v) || 0)));
/** Makes a row safe to use, whatever a saved set or a form field holds. */
export function cleanRow(r: Partial<Record<keyof MiniRow, unknown>>): MiniRow {
	return {
		squares: MINI_SIZES.some(([n]) => n === r.squares) ? r.squares as number : 1,
		copies: whole(r.copies, 0, MOST_COPIES), first: whole(r.first ?? 1, 0, 999),
		label: typeof r.label === 'string' ? r.label.slice(0, 12) : '',
		color: BASE_COLORS.some(([c]) => c === r.color) ? r.color as string : '',
	};
}

export interface Mini { image: number; squares: number; label: string; color: string }
/** Turns the list into single minis. Without Pro they have no labels and no colors. */
export function expandMinis(rows: (MiniRow & { image: number })[], numbers: boolean, pro: boolean): Mini[] {
	const minis: Mini[] = [], all = rows.reduce((sum, r) => sum + r.copies, 0);
	if (all > MOST_MINIS) throw new Error(`${all} minis. One PDF holds up to ${MOST_MINIS}.`);
	for (const r of rows) {
		const label = pro ? r.label.trim() : '';
		// The fonts built into every PDF reader hold Latin letters only.
		if (/[^\x20-\x7e\xa0-\xff]/.test(label)) throw new Error(`The label "${label}" can use Latin letters, digits and punctuation only.`);
		// One mini with a name of its own, such as Sir Bram, needs no number.
		const count = pro && numbers && !(label && r.copies === 1 && r.first === 1);
		for (let i = 0; i < r.copies; i++) minis.push({ image: r.image, squares: r.squares, label: count ? label + String(r.first + i) : label, color: pro ? r.color : '' });
	}
	return minis;
}
export interface PlacedMini extends Mini { x: number; y: number; w: number; h: number }
export interface MiniOptions { style: MiniStyle; squareMm: number; paper: PaperId; marginMm: number; gapMm: number; baseMm: number }
export interface MiniLayout { pageW: number; pageH: number; margin: number; metric: boolean; pages: PlacedMini[][] }

/** Outer size of a mini. A standee is flap + back + front + flap, folded at the top of the art. */
export function miniSize(m: { squares: number }, o: MiniOptions): { w: number; h: number } {
	const s = m.squares * o.squareMm;
	return o.style === 'flat' ? { w: s, h: s } : { w: s, h: 2 * (s * 1.3 + o.baseMm) };
}

/** Tallest first, each into the first row of minis that has room for it. */
function pack(minis: Mini[], o: MiniOptions, pageW: number, pageH: number): PlacedMini[][] | null {
	const right = pageW - o.marginMm, bottom = pageH - o.marginMm;
	const sorted = minis.map(m => ({ m, s: miniSize(m, o) })).sort((a, b) => b.s.h - a.s.h);
	const pages: PlacedMini[][] = [], shelves: { page: PlacedMini[]; x: number; y: number }[] = [];
	let y = Infinity;
	for (const { m, s } of sorted) {
		if (s.w > right - o.marginMm + 1e-6 || s.h > bottom - o.marginMm + 1e-6) return null;
		let shelf = shelves.find(f => f.x + s.w <= right + 1e-6);
		if (!shelf) {
			if (y + s.h > bottom + 1e-6) { pages.push([]); y = o.marginMm; }
			shelf = { page: pages[pages.length - 1], x: o.marginMm, y }; shelves.push(shelf);
			y += s.h + o.gapMm;
		}
		shelf.page.push({ ...m, x: shelf.x, y: shelf.y, w: s.w, h: s.h });
		shelf.x += s.w + o.gapMm;
	}
	return pages;
}
/** Uses the paper upright or sideways, whichever takes fewer sheets. */
export function layoutMinis(minis: Mini[], o: MiniOptions): MiniLayout {
	const { w, h, metric, name } = PAPERS[o.paper], up = pack(minis, o, w, h), side = pack(minis, o, h, w);
	if (!up && !side) {
		const big = Math.max(...minis.map(m => m.squares));
		throw new Error(`A ${big}-square mini does not fit on ${name}. Choose larger paper or flat tokens.`);
	}
	const sideways = !up || (side && side.length < up.length);
	return { pageW: sideways ? h : w, pageH: sideways ? w : h, margin: o.marginMm, metric: !!metric, pages: (sideways ? side : up) as PlacedMini[][] };
}
