import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import * as L from '../build/layout.js'; import * as P from '../build/pdf.js'; import * as I from '../build/image.js';
const base = { squares: 30, squareMm: 25.4, paper: 'a4', orientation: 'auto', marginMm: 8, overlapMm: 8, wholeSquares: true };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
test('every part of the map is on a page, and nothing leaves the paper', () => {
	for (const squares of [1, 5, 7, 7.5, 22, 30, 63]) for (const ratio of [0.4, 1, 1.7]) for (const paper of Object.keys(L.PAPERS)) for (const orientation of ['auto', 'portrait', 'landscape']) for (const overlapMm of [0, 8, 20]) for (const wholeSquares of [true, false]) for (const marginMm of [0, 8, 15]) {
		const l = L.layoutMap({ ...base, squares, paper, orientation, overlapMm, wholeSquares, marginMm }, 1000, 1000 * ratio);
		for (const t of l.tiles) { assert.ok(t.w > 0 && t.h > 0); assert.ok(t.w <= l.pageW - 2 * marginMm + 1e-6 && t.h <= l.pageH - 2 * marginMm + 1e-6); }
		for (const [n, pos, len, total, stepMm] of [[l.cols, 'x', 'w', l.mapW, l.stepX], [l.rows, 'y', 'h', l.mapH, l.stepY]]) {
			const line = l.tiles.filter(t => t[pos === 'x' ? 'row' : 'col'] === 0);
			assert.equal(line.length, n); near(line[0][pos], 0); near(line.at(-1)[pos] + line.at(-1)[len], total);
			for (let i = 1; i < n; i++) near(line[i - 1][pos] + line[i - 1][len] - line[i][pos], i === n - 1 ? Math.min(overlapMm, overlapMm) : overlapMm);
		}
	}
});
test('pages end on grid lines when asked', () => { const l = L.layoutMap(base, 2100, 1400); near(l.stepX / 25.4 % 1, 0); near(l.stepY / 25.4 % 1, 0); });
test('names: columns and grid sizes', () => {
	assert.deepEqual([0, 25, 26, 51, 52, 701, 702].map(L.columnName), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
	assert.equal(L.squaresFromName('crypt 30x20', 2100, 1400), 30); assert.equal(L.squaresFromName('inn_[22x34]', 3400, 2200), 34);
	assert.equal(L.squaresFromName('map 1920x1080', 1920, 1080), null); assert.equal(L.squaresFromName('cave', 100, 100), null); assert.equal(L.squaresFromName('a 10x40', 1000, 1000), null);
});
test('bad settings are refused in words', () => { for (const x of [{ squares: 0 }, { squares: NaN }, { squares: 9999 }, { squareMm: 1 }, { marginMm: 99 }, { overlapMm: -1 }]) assert.throws(() => L.layoutMap({ ...base, ...x }, 10, 10), /./); });
test('minis stay on the page and never overlap', () => {
	for (const style of ['standee', 'flat']) { const o = { style, squareMm: 25.4, paper: 'a4', marginMm: 8, gapMm: 3, baseMm: 8 };
		const minis = Array.from({ length: 60 }, (_, i) => ({ image: 0, squares: [0.5, 1, 1, 2, 3][i % 5], label: '', color: '' }));
		const r = L.layoutMinis(minis, o); assert.equal(r.pages.flat().length, 60);
		for (const p of r.pages) for (const a of p) { assert.ok(a.x >= 8 - 1e-6 && a.x + a.w <= r.pageW - 8 + 1e-6 && a.y >= 8 - 1e-6 && a.y + a.h <= r.pageH - 8 + 1e-6);
			for (const b of p) if (a !== b) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y); } }
	assert.throws(() => L.layoutMinis([{ image: 0, squares: 9, label: '', color: '' }], { style: 'standee', squareMm: 25.4, paper: 'a4', marginMm: 8, gapMm: 3, baseMm: 8 }), /does not fit/);
});
test('phone photo rotation is read', () => { assert.equal(I.jpegOrientation(new Uint8Array(readFileSync('/tmp/tp-img/turned.jpg'))), 6); assert.equal(I.jpegOrientation(new Uint8Array(readFileSync('/tmp/tp-img/crypt 30x20.jpg'))), 1); assert.equal(I.jpegOrientation(new Uint8Array(5)), 1); });
test('PDF samples', async () => {
	mkdirSync('/tmp/tp-pdf', { recursive: true });
	const pic = (f, type, width, height) => ({ bytes: new Uint8Array(readFileSync('/tmp/tp-img/' + f)), type, width, height });
	const m = pic('crypt 30x20.jpg', 'jpg', 2100, 1400), l = L.layoutMap(base, 2100, 1400);
	writeFileSync('/tmp/tp-pdf/map.pdf', await P.mapPdf(m, l, { grid: 'none', squareMm: 25.4, labels: true, plan: true, skip: new Set(['B2']), title: 'Crypt Склеп' }));
	const h = [1, 2, 3].map(i => pic(`hero${i}.png`, 'png', 400, 520));
	for (const style of ['standee', 'flat']) { const o = { style, squareMm: 25.4, paper: 'a4', marginMm: 8, gapMm: 3, baseMm: 8, title: 'm' };
		const minis = Array.from({ length: 14 }, (_, i) => ({ image: i % 3, squares: i < 2 ? 2 : 1, label: i === 3 ? 'Captain' : 'G' + (i + 1), color: style === 'flat' ? '' : L.BASE_COLORS[i % 7][0] }));
		writeFileSync(`/tmp/tp-pdf/${style}.pdf`, await P.miniPdf(h, L.layoutMinis(minis, o), o)); }
});
test('squares across and down follow each other, and odd counts are pointed out', () => {
	assert.equal(L.otherSide(30, 2100, 1400), 20); assert.equal(L.otherSide(20, 1400, 2100), 30);
	assert.match(L.countNote(null, 0, 2100, 1400), /No grid was found/); assert.match(L.countNote('name', 30, 2100, 1400), /file name/);
	assert.match(L.countNote('picture', 29, 2100, 1400), /whole squares/); assert.equal(L.countNote(null, 30, 2100, 1400), '');
});
test('labels, first numbers and colors belong to Pro', () => {
	const row = { ...L.newRow(), image: 0, copies: 3, label: 'G', first: 5, color: '#b3261e' };
	assert.deepEqual(L.expandMinis([row], true, true).map(m => m.label), ['G5', 'G6', 'G7']);
	assert.deepEqual(L.expandMinis([row], false, true).map(m => m.label), ['G', 'G', 'G']);
	assert.deepEqual(L.expandMinis([row], true, false).map(m => m.label + m.color), ['', '', '']);
	assert.deepEqual([1, 7].map(first => L.expandMinis([{ ...row, copies: 1, first, label: 'Sir Bram' }], true, true)[0].label), ['Sir Bram', 'Sir Bram7']);
	assert.throws(() => L.expandMinis([{ ...row, label: 'Гоблин' }], true, true), /Latin/);
});
test('a damaged saved set cannot break the list', () => {
	assert.deepEqual(L.cleanRow({}), { squares: 1, copies: 0, first: 1, label: '', color: '' });
	assert.deepEqual(L.cleanRow({ squares: '2', copies: 1e9, first: -4, label: { a: 1 }, color: 'url(x)' }), { squares: 1, copies: 99, first: 0, label: '', color: '' });
});
test('minis use no more paper than before, and 500 fit', () => {
	const shelves = (minis, o, W, H) => { let pages = 1, x = 8, y = 8, high = 0; for (const s of minis.map(m => L.miniSize(m, o)).sort((a, b) => b.h - a.h)) { if (x + s.w > W - 8 + 1e-6) { x = 8; y += high + o.gapMm; high = 0; } if (y + s.h > H - 8 + 1e-6) { pages++; x = 8; y = 8; high = 0; } x += s.w + o.gapMm; high = Math.max(high, s.h); } return pages; };
	let before = 0, after = 0;
	for (const mix of [[1], [2], [1, 2], [0.5, 1, 1, 2, 3], [0.5, 1, 1, 1, 1, 2]]) for (const style of ['standee', 'flat']) for (const n of [8, 40, 500]) {
		const o = { style, squareMm: 25.4, paper: 'a4', marginMm: 8, gapMm: 2, baseMm: 8 }, minis = Array.from({ length: n }, (_, i) => ({ image: 0, squares: mix[i % mix.length], label: '', color: '' }));
		const now = L.layoutMinis(minis, o); assert.equal(now.pages.flat().length, n);
		const old = shelves(minis, o, 210, 297); assert.ok(now.pages.length <= old, `${mix} ${style} ${n}: ${now.pages.length} vs ${old}`); before += old; after += now.pages.length;
	}
	console.log('sheets before', before, 'now', after);
});
