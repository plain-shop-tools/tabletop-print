// Draws the pages on screen the way pdf.ts draws them in the file. Lengths are millimetres from the top left of a sheet.
import { MapLayout, MiniLayout, MiniOptions, PlacedMini, Tile, dark } from './layout';

type Pen = CanvasRenderingContext2D;
const INK = '#1a1a1a', SOFT = '#8c8c8c';

function text(c: Pen, s: string, x: number, y: number, size: number, color: string, turned = false): void {
	c.save(); c.translate(x, y); if (turned) c.rotate(Math.PI);
	// Canvas text is laid out at whole pixel sizes, so draw it large and scale it down.
	c.scale(size / 100, size / 100); c.font = '100px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, 0, 6); c.restore();
}
const width = (c: Pen, s: string): number => { c.save(); c.font = '100px Helvetica, Arial, sans-serif'; const w = c.measureText(s).width / 100; c.restore(); return w; };

/** One sheet of a map. `px` is the size of a screen pixel in millimetres; `grid` is the square to draw, or 0. */
export function mapSheet(c: Pen, p: HTMLCanvasElement, l: MapLayout, t: Tile, grid: number, px: number): void {
	const m = l.margin, k = p.width / l.mapW;
	c.fillStyle = '#fff'; c.fillRect(0, 0, l.pageW, l.pageH); c.imageSmoothingQuality = 'high';
	c.drawImage(p, t.x * k, t.y * k, t.w * k, t.h * k, m, m, t.w, t.h);
	if (grid) {
		c.strokeStyle = INK; c.lineWidth = Math.max(0.2, 0.7 * px); c.beginPath();
		for (let i = Math.ceil(t.x / grid - 1e-6); i * grid <= t.x + t.w + 1e-6; i++) { const x = m + i * grid - t.x; c.moveTo(x, m); c.lineTo(x, m + t.h); }
		for (let i = Math.ceil(t.y / grid - 1e-6); i * grid <= t.y + t.h + 1e-6; i++) { const y = m + i * grid - t.y; c.moveTo(m, y); c.lineTo(m + t.w, y); }
		c.stroke();
	}
	// The glue strip, which the next page covers.
	c.fillStyle = 'rgba(255, 204, 51, .38)'; c.strokeStyle = INK; c.lineWidth = Math.max(0.2, px); c.setLineDash([4 * px, 3 * px]); c.beginPath();
	const right = t.col < l.cols - 1 && l.overlap > 0, below = t.row < l.rows - 1 && l.overlap > 0;
	if (right) { const x = m + l.stepX; c.fillRect(x, m, t.w - l.stepX, t.h); c.moveTo(x, m); c.lineTo(x, m + t.h); }
	if (below) { const y = m + l.stepY; c.fillRect(m, y, right ? l.stepX : t.w, t.h - l.stepY); c.moveTo(m, y); c.lineTo(m + t.w, y); }
	c.stroke(); c.setLineDash([]);
}

export function miniSheet(c: Pen, pics: HTMLCanvasElement[], minis: PlacedMini[], l: MiniLayout, o: MiniOptions, px: number): void {
	const hair = Math.max(0.15, 0.6 * px);
	c.fillStyle = '#fff'; c.fillRect(0, 0, l.pageW, l.pageH); c.imageSmoothingQuality = 'high'; c.lineWidth = hair;
	for (const m of minis) {
		const p = pics[m.image], color = m.color || '#ededed';
		if (o.style === 'flat') {
			const k = Math.max(m.w / p.width, m.h / p.height), r = m.w / 2;
			c.save(); c.beginPath(); c.arc(m.x + r, m.y + r, r, 0, 7); c.clip();
			c.drawImage(p, m.x + (m.w - p.width * k) / 2, m.y + (m.h - p.height * k) * 0.1, p.width * k, p.height * k); c.restore();
			c.strokeStyle = m.color || INK; c.lineWidth = m.color ? 1 : Math.max(0.25, hair); c.beginPath(); c.arc(m.x + r, m.y + r, r - 0.15, 0, 7); c.stroke(); c.lineWidth = hair;
			if (m.label) {
				const R = Math.max(2.2, m.w * 0.13), long = m.label.length > 3, x = m.x + m.w * (long ? 0.5 : 0.84), y = m.y + m.h * (long ? 0.86 : 0.84);
				const one = width(c, m.label), size = Math.min(R * 1.15, (long ? m.w * 0.8 : 1.7 * R) / one), w = one * size;
				c.fillStyle = '#fff'; c.strokeStyle = INK; c.beginPath();
				if (long) c.rect(x - w / 2 - 0.8, y - R * 0.75, w + 1.6, R * 1.5); else c.arc(x, y, R, 0, 7);
				c.fill(); c.stroke(); text(c, m.label, x, y, size, INK);
			}
			continue;
		}
		const artH = (m.h - 2 * o.baseMm) / 2, mid = m.y + m.h / 2, k = Math.min((m.w - 1.2) / p.width, (artH - 1.2) / p.height), w = p.width * k, h = p.height * k, x = m.x + (m.w - w) / 2;
		c.drawImage(p, x, mid + artH - h, w, h);
		c.save(); c.translate(0, mid * 2); c.scale(1, -1); c.drawImage(p, x, mid + artH - h, w, h); c.restore();
		c.fillStyle = color; c.fillRect(m.x, m.y, m.w, o.baseMm); c.fillRect(m.x, m.y + m.h - o.baseMm, m.w, o.baseMm);
		c.strokeStyle = INK; c.strokeRect(m.x, m.y, m.w, m.h);
		c.strokeStyle = SOFT; c.setLineDash([1.5, 1.5]); c.beginPath();
		for (const y of [mid - artH, mid, mid + artH]) { c.moveTo(m.x, y); c.lineTo(m.x + m.w, y); }
		c.stroke(); c.setLineDash([]);
		if (m.label) {
			const size = Math.min(14 * 25.4 / 72, o.baseMm * 0.75, 0.9 * m.w / width(c, m.label)), ink = m.color && dark(m.color) ? '#fff' : INK;
			text(c, m.label, m.x + m.w / 2, m.y + m.h - o.baseMm / 2, size, ink); text(c, m.label, m.x + m.w / 2, m.y + o.baseMm / 2, size, ink, true);
		}
	}
}
