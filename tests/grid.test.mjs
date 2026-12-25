import test from 'node:test'; import assert from 'node:assert/strict'; import { detectGrid } from '../build/image.js';
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function picture(w, h, size, { off = 0, strength = 40, boxes = 12, seed = 7 } = {}) {
	const r = rnd(seed), a = new Uint8ClampedArray(w * h * 4).fill(255);
	for (let i = 0; i < w * h; i++) { const v = 110 + r() * 40; a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; }
	const px = (x, y, d) => { const i = (y * w + x) * 4; for (let k = 0; k < 3; k++) a[i + k] += d; };
	for (let b = 0; b < boxes; b++) { const x0 = Math.floor(r() * (w - 210)), y0 = Math.floor(r() * (h - 210)), s = 60 + Math.floor(r() * 140); for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) px(x, y, x - x0 < 4 || y - y0 < 4 ? -80 : -30); }
	if (size) { for (let g = off; g < w; g += size) for (let y = 0; y < h; y++) px(Math.min(w - 1, Math.round(g)), y, -strength); for (let g = off; g < h; g += size) for (let x = 0; x < w; x++) px(x, Math.min(h - 1, Math.round(g)), -strength); }
	return [a, w, h];
}
for (const [size, o] of [[50, {}], [70, { off: 33 }], [36.4, {}], [100, { strength: 25 }], [140, { off: 11 }], [25, { seed: 99 }]])
	test(`grid of ${size} px is found`, () => { const g = detectGrid(...picture(1400, 900, size, o)); assert.ok(g && Math.abs(g / size - 1) < 0.01, `got ${g}`); });
for (let seed = 1; seed <= 12; seed++) test(`no grid is invented ${seed}`, () => assert.equal(detectGrid(...picture(1280, 1000, 0, { seed: seed * 977, boxes: 6 + seed })), null));
test('boxes that sit on a grid without lines', () => { const p = picture(1280, 1280, 0, { boxes: 0 }); for (const [cx, cy] of [[1, 2], [5, 3], [9, 8], [13, 14], [4, 11], [16, 6]]) for (let y = cy * 64; y < cy * 64 + 192; y++) for (let x = cx * 64; x < cx * 64 + 192; x++) { const i = (y * 1280 + x) * 4; if (i < p[0].length && x < 1280) p[0][i] = p[0][i + 1] = p[0][i + 2] = 50; } assert.equal(detectGrid(...p), null); });
