import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { join } from 'node:path'; import T from './tools.cjs';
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
test('phone photo rotation is read', () => { assert.equal(I.jpegOrientation(new Uint8Array(readFileSync(join(T.images, 'turned.jpg')))), 6); assert.equal(I.jpegOrientation(new Uint8Array(readFileSync(join(T.images, 'crypt 30x20.jpg')))), 1); assert.equal(I.jpegOrientation(new Uint8Array(5)), 1); });
test('PDF samples', async () => {
	const pic = (f, type, width, height) => ({ bytes: new Uint8Array(readFileSync(join(T.images, f))), type, width, height });
	const m = pic('crypt 30x20.jpg', 'jpg', 2100, 1400), l = L.layoutMap(base, 2100, 1400);
	writeFileSync(join(T.out, 'map.pdf'), await P.mapPdf(m, l, { grid: 'none', squareMm: 25.4, labels: true, plan: true, skip: new Set(['B2']), title: 'Crypt Склеп' }));
	const h = [1, 2, 3].map(i => pic(`hero${i}.png`, 'png', 400, 520));
	for (const style of ['standee', 'flat']) { const o = { style, squareMm: 25.4, paper: 'a4', marginMm: 8, gapMm: 3, baseMm: 8, title: 'm' };
		const minis = Array.from({ length: 14 }, (_, i) => ({ image: i % 3, squares: i < 2 ? 2 : 1, label: i === 3 ? 'Captain' : 'G' + (i + 1), color: style === 'flat' ? '' : L.BASE_COLORS[i % 7][0] }));
		writeFileSync(join(T.out, style + '.pdf'), await P.miniPdf(h, L.layoutMinis(minis, o), o)); }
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
test('too many pages are refused before any page is made', () => {
	const huge = { ...base, squares: 500, squareMm: 100, marginMm: 30, overlapMm: 30 }, t = performance.now();
	for (const orientation of ['auto', 'portrait', 'landscape']) for (const tall of [1, 8, 1e6, 1e300, Infinity]) assert.throws(() => L.layoutMap({ ...huge, orientation }, 1, tall), /One PDF holds up to 400/);
	assert.ok(performance.now() - t < 100, 'refusing took too long');
	// 20 by 20 pages is the last size that fits; one more row is not.
	const edge = { ...base, squares: 140, orientation: 'portrait', overlapMm: 0, marginMm: 15 };
	assert.equal(L.layoutMap(edge, 140, 200).tiles.length, L.MOST_PAGES); assert.throws(() => L.layoutMap(edge, 140, 201), /makes 420 pages/);
});
test('too many minis are refused before any is made', () => { const row = { ...L.newRow(), image: 0, copies: 99 }; assert.throws(() => L.expandMinis(Array(1e5).fill(row), true, true), /9900000 minis. One PDF holds up to 500/); });
test('every paper: page size, map scale and the line to measure are exact', async () => {
	const pic = { bytes: new Uint8Array(readFileSync(join(T.images, 'crypt 30x20.jpg'))), type: 'jpg', width: 2100, height: 1400 }, PT = 72 / 25.4;
	for (const paper of Object.keys(L.PAPERS)) for (const orientation of ['portrait', 'landscape']) for (const squareMm of [25.4, 20]) {
		const l = L.layoutMap({ ...base, paper, orientation, squareMm }, 2100, 1400), f = join(T.out, 'scale.pdf');
		writeFileSync(f, await P.mapPdf(pic, l, { grid: 'none', squareMm, labels: true, plan: true, skip: new Set(), title: 'Scale' }));
		const [w, h] = [L.PAPERS[paper].w * PT, L.PAPERS[paper].h * PT], doc = await T.open(f), draw = await T.drawing(f);
		assert.equal(doc.getPageCount(), l.tiles.length + 1);
		for (const [i, p] of doc.getPages().entries()) {
			near(p.getWidth(), orientation === 'portrait' ? w : h, 0.01); near(p.getHeight(), orientation === 'portrait' ? h : w, 0.01);
			if (!i) continue;
			const size = draw[i].match(/([\d.]+) 0 0 ([\d.]+) \S+ \S+ cm/); near(Number(size[1]), 30 * squareMm * PT, 0.01); near(Number(size[2]), 20 * squareMm * PT, 0.01);
			const long = l.metric ? 100 : 101.6, lines = [...draw[i].matchAll(/([\d.]+) ([\d.]+) m\s+([\d.]+) ([\d.]+) l/g)].map(m => m.slice(1).map(Number)).filter(m => m[1] === m[3]).map(m => (m[2] - m[0]) / PT);
			assert.ok(lines.some(n => Math.abs(n - long) < 0.01), `${paper} ${orientation}: no line of ${long} mm in ${lines}`);
		}
	}
});
test('the key that buyers get is in no file of the repository or the build', () => {
	const files = execFileSync('git', ['ls-files', '-z'], { cwd: T.root }).toString().split('\0').filter(Boolean);
	for (const f of [...files, 'main.js']) assert.ok(!T.hasRealKey(readFileSync(join(T.root, f), 'latin1')), f);
});
