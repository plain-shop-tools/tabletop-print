// Draws the pages on screen the way src/pdf.ts draws them in the file. Lengths are millimetres.
import type { MapLayout, MiniStyle, PlacedMini, Tile } from '../src/layout';
import { Art, canvasOf } from './pictures';

function sheet(w: number, h: number, px: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
	const dpr = Math.min(2, window.devicePixelRatio || 1), k = px * dpr / w, [canvas, c] = canvasOf(w * k, h * k);
	c.scale(k, k); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.imageSmoothingQuality = 'high';
	return [canvas, c];
}

export function mapPage(art: Art, l: MapLayout, t: Tile, grid: number, px: number): HTMLCanvasElement {
	const [canvas, c] = sheet(l.pageW, l.pageH, px), m = l.margin, p = art.preview, k = p.width / l.mapW;
	c.drawImage(p, t.x * k, t.y * k, t.w * k, t.h * k, m, m, t.w, t.h);
	if (grid) {
		c.strokeStyle = '#1a1a1a'; c.lineWidth = Math.max(0.2, 0.7 * l.pageW / px); c.beginPath();
		for (let i = Math.ceil(t.x / grid - 1e-6); i * grid <= t.x + t.w + 1e-6; i++) { const x = m + i * grid - t.x; c.moveTo(x, m); c.lineTo(x, m + t.h); }
		for (let i = Math.ceil(t.y / grid - 1e-6); i * grid <= t.y + t.h + 1e-6; i++) { const y = m + i * grid - t.y; c.moveTo(m, y); c.lineTo(m + t.w, y); }
		c.stroke();
	}
	return canvas;
}

export interface MiniLook { style: MiniStyle; baseMm: number; color: string }
export function miniPage(arts: Art[], minis: PlacedMini[], pageW: number, pageH: number, o: MiniLook, px: number): HTMLCanvasElement {
	const [canvas, c] = sheet(pageW, pageH, px), hair = Math.max(0.15, 0.6 * pageW / px), fill = o.color || '#ededed';
	const rgb = [1, 3, 5].map(i => parseInt(fill.slice(i, i + 2), 16)), dark = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2] < 128;
	const label = (s: string, x: number, y: number, size: number, color: string, turned = false): void => {
		c.save(); c.translate(x, y); if (turned) c.rotate(Math.PI);
		c.font = `${size}px Helvetica, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, 0, size * 0.06); c.restore();
	};
	c.lineWidth = hair;
	for (const m of minis) {
		const p = arts[m.image].preview, num = m.number === null ? '' : String(m.number);
		if (o.style === 'flat') {
			const k = Math.max(m.w / p.width, m.h / p.height), r = m.w / 2;
			c.save(); c.beginPath(); c.arc(m.x + r, m.y + r, r, 0, 7); c.clip();
			c.drawImage(p, m.x + (m.w - p.width * k) / 2, m.y + (m.h - p.height * k) * 0.1, p.width * k, p.height * k); c.restore();
			c.strokeStyle = o.color || '#1a1a1a'; c.lineWidth = o.color ? 1 : Math.max(0.25, hair); c.beginPath(); c.arc(m.x + r, m.y + r, r - 0.15, 0, 7); c.stroke(); c.lineWidth = hair;
			if (num) {
				const R = Math.max(2.2, m.w * 0.13), x = m.x + m.w * 0.84, y = m.y + m.h * 0.84;
				c.fillStyle = '#fff'; c.strokeStyle = '#1a1a1a'; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.stroke();
				label(num, x, y, R * (num.length > 2 ? 0.8 : 1.15), '#1a1a1a');
			}
			continue;
		}
		const artH = (m.h - 2 * o.baseMm) / 2, mid = m.y + m.h / 2, k = Math.min((m.w - 1.2) / p.width, (artH - 1.2) / p.height), w = p.width * k, h = p.height * k, x = m.x + (m.w - w) / 2;
		c.drawImage(p, x, mid + artH - h, w, h);
		c.save(); c.translate(0, mid * 2); c.scale(1, -1); c.drawImage(p, x, mid + artH - h, w, h); c.restore();
		c.fillStyle = fill; c.fillRect(m.x, m.y, m.w, o.baseMm); c.fillRect(m.x, m.y + m.h - o.baseMm, m.w, o.baseMm);
		c.strokeStyle = '#1a1a1a'; c.strokeRect(m.x, m.y, m.w, m.h);
		c.strokeStyle = '#8c8c8c'; c.setLineDash([1.5, 1.5]); c.beginPath();
		for (const y of [mid - artH, mid, mid + artH]) { c.moveTo(m.x, y); c.lineTo(m.x + m.w, y); }
		c.stroke(); c.setLineDash([]);
		if (num) { const size = Math.min(14 * 25.4 / 72, o.baseMm * 0.75), ink = o.color && dark ? '#fff' : '#1a1a1a'; label(num, m.x + m.w / 2, m.y + m.h - o.baseMm / 2, size, ink); label(num, m.x + m.w / 2, m.y + o.baseMm / 2, size, ink, true); }
	}
	return canvas;
}
