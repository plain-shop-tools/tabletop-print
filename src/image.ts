// Picture helpers that work on plain bytes and pixels.

/** EXIF orientation of a JPEG, 1 when there is none. */
export function jpegOrientation(b: Uint8Array): number {
	const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
	if (b.length < 4 || v.getUint16(0) !== 0xffd8) return 1;
	let p = 2;
	while (p + 10 < b.length && b[p] === 0xff) {
		const marker = b[p + 1], len = v.getUint16(p + 2);
		if (marker === 0xda) break;
		if (marker === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
			const t = p + 10;
			if (t + 8 > b.length) return 1;
			const le = v.getUint16(t) === 0x4949, d = t + v.getUint32(t + 4, le);
			if (d + 2 > b.length) return 1;
			for (let i = 0, n = v.getUint16(d, le); i < n && d + 14 + i * 12 <= b.length; i++)
				if (v.getUint16(d + 2 + i * 12, le) === 0x0112) return v.getUint16(d + 10 + i * 12, le);
			return 1;
		}
		p += 2 + len;
	}
	return 1;
}
export const isJpeg = (b: Uint8Array): boolean => b[0] === 0xff && b[1] === 0xd8;

/** True when nearly every place where a grid line belongs has one. A few walls or crates also repeat, but leave gaps. */
function regular(e: Float64Array, size: number): boolean {
	const n = e.length, usual = Array.from(e).sort((a, b) => a - b)[Math.floor(n / 2)];
	if (size < 12) return false;
	let best = 0;
	for (let start = 1; start <= size; start++) {
		const seen: number[] = [];
		for (let x = start; x < n - 1; x += size) { const i = Math.round(x); seen.push(Math.max(e[i - 1] ?? 0, e[i] ?? 0, e[i + 1] ?? 0)); }
		if (seen.length < 4) return false;
		seen.sort((a, b) => a - b);
		best = Math.max(best, seen[Math.floor(seen.length * 0.12)]);
	}
	return best > 4 * usual + 0.5;
}

/** Finds evenly spaced lines. Returns the spacing in pixels, or null when no clear grid is seen. */
function period(line: Float64Array): { size: number; score: number } | null {
	const n = line.length;
	// Sharp lines only: compare each position with its close surroundings.
	const e = new Float64Array(n);
	for (let i = 2; i < n - 2; i++) e[i] = Math.abs(line[i] - (line[i - 2] + line[i + 2]) / 2);
	const raw = e.slice();
	let mean = 0;
	for (const x of e) mean += x / n;
	let power = 0;
	for (let i = 0; i < n; i++) { e[i] -= mean; power += e[i] * e[i]; }
	if (power < 1e-6) return null;
	const max = Math.floor(n / 3), ac = new Float64Array(max + 2);
	for (let lag = 6; lag <= max + 1; lag++) {
		let s = 0;
		for (let i = 0; i + lag < n; i++) s += e[i] * e[i + lag];
		ac[lag] = (s / (n - lag)) / (power / n);
	}
	let best = 0;
	for (let lag = 8; lag <= max; lag++) if (ac[lag] > best) best = ac[lag];
	if (best < 0.25) return null;
	// The smallest strong peak is the square; later ones are its multiples.
	for (let lag = 8; lag <= max; lag++) if (ac[lag] >= best * 0.7 && ac[lag] >= ac[lag - 1] && ac[lag] >= ac[lag + 1]) {
		let size = lag;
		// Sharpen the estimate on the furthest multiple that still matches.
		for (let k = 2; k * size <= max; k++) {
			let at = 0, top = 0;
			for (let q = Math.max(8, Math.round(k * size) - 2); q <= Math.min(max, Math.round(k * size) + 2); q++) if (ac[q] > top) { top = ac[q]; at = q; }
			if (top < best * 0.4) break;
			size = at / k;
		}
		// A square that isn't a whole number of pixels can peak at a multiple first.
		for (const part of [3, 2]) if (regular(raw, size / part)) return { size: size / part, score: ac[lag] };
		return regular(raw, size) ? { size, score: ac[lag] } : null;
	}
	return null;
}

/** Looks for a square grid in RGBA pixels. Returns the square's size in pixels. */
export function detectGrid(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): number | null {
	const cols = new Float64Array(w), rows = new Float64Array(h);
	for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
		const g = 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2];
		cols[x] += g / h; rows[y] += g / w;
	}
	const a = period(cols), b = period(rows);
	if (!a || !b) return null;
	if (Math.abs(a.size / b.size - 1) > 0.03) return null;
	return (a.size + b.size) / 2;
}
