// Page and sheet arithmetic. All lengths are millimetres. No DOM, no Obsidian.
export const INCH = 25.4;
export type PaperId = 'a4' | 'letter' | 'a3' | 'legal' | 'tabloid';
export const PAPERS: Record<PaperId, { name: string; w: number; h: number }> = {
	a4: { name: 'A4', w: 210, h: 297 },
	letter: { name: 'US Letter', w: 215.9, h: 279.4 },
	a3: { name: 'A3', w: 297, h: 420 },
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
	pageW: number; pageH: number; margin: number;
	mapW: number; mapH: number;
	stepX: number; stepY: number; overlap: number;
	cols: number; rows: number; tiles: Tile[];
}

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

function build(o: MapOptions, aspect: number, landscape: boolean): MapLayout {
	const p = PAPERS[o.paper];
	const pageW = landscape ? p.h : p.w, pageH = landscape ? p.w : p.h;
	const roomW = pageW - 2 * o.marginMm, roomH = pageH - 2 * o.marginMm;
	const mapW = o.squares * o.squareMm, mapH = mapW * aspect;
	const stepX = step(roomW, o.overlapMm, o.squareMm, o.wholeSquares);
	const stepY = step(roomH, o.overlapMm, o.squareMm, o.wholeSquares);
	const cols = count(mapW, stepX, roomW, o.overlapMm), rows = count(mapH, stepY, roomH, o.overlapMm);
	const tiles: Tile[] = [];
	for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
		const x = col * stepX, y = row * stepY;
		tiles.push({
			col, row, label: columnName(col) + String(row + 1), x, y,
			w: Math.min(cols === 1 ? roomW : stepX + o.overlapMm, mapW - x),
			h: Math.min(rows === 1 ? roomH : stepY + o.overlapMm, mapH - y),
		});
	}
	return { pageW, pageH, margin: o.marginMm, mapW, mapH, stepX, stepY, overlap: o.overlapMm, cols, rows, tiles };
}

export function checkMapOptions(o: MapOptions): string | null {
	if (!(o.squares > 0) || !Number.isFinite(o.squares)) return 'Enter how many squares wide the map is.';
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
	const portrait = build(o, aspect, false), landscape = build(o, aspect, true);
	if (o.orientation === 'portrait') return portrait;
	if (o.orientation === 'landscape') return landscape;
	return landscape.tiles.length < portrait.tiles.length ? landscape : portrait;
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

export type MiniStyle = 'standee' | 'flat';
export interface Mini { image: number; squares: number; number: number | null }
export interface PlacedMini extends Mini { x: number; y: number; w: number; h: number }
export interface MiniOptions { style: MiniStyle; squareMm: number; paper: PaperId; marginMm: number; gapMm: number; baseMm: number }

/** Outer size of a mini. A standee is flap + back + front + flap, folded at the top of the art. */
export function miniSize(m: Mini, o: MiniOptions): { w: number; h: number } {
	const s = m.squares * o.squareMm;
	return o.style === 'flat' ? { w: s, h: s } : { w: s, h: 2 * (s * 1.3 + o.baseMm) };
}

export function layoutMinis(minis: Mini[], o: MiniOptions): { pageW: number; pageH: number; pages: PlacedMini[][] } {
	const { w: pageW, h: pageH } = PAPERS[o.paper];
	const right = pageW - o.marginMm, bottom = pageH - o.marginMm;
	const sorted = minis.map(m => ({ m, s: miniSize(m, o) })).sort((a, b) => b.s.h - a.s.h);
	const pages: PlacedMini[][] = [];
	let page: PlacedMini[] = [], x = o.marginMm, y = o.marginMm, shelf = 0;
	for (const { m, s } of sorted) {
		if (s.w > right - o.marginMm || s.h > bottom - o.marginMm) throw new Error(`A ${m.squares}-square mini does not fit on ${PAPERS[o.paper].name}. Choose larger paper or flat tokens.`);
		if (x + s.w > right + 1e-6) { x = o.marginMm; y += shelf + o.gapMm; shelf = 0; }
		if (y + s.h > bottom + 1e-6) { pages.push(page); page = []; x = o.marginMm; y = o.marginMm; shelf = 0; }
		page.push({ ...m, x, y, w: s.w, h: s.h });
		x += s.w + o.gapMm; shelf = Math.max(shelf, s.h);
	}
	if (page.length) pages.push(page);
	return { pageW, pageH, pages };
}
