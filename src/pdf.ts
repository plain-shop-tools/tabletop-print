// Draws the page plans from layout.ts into PDF files.
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, clip, concatTransformationMatrix, degrees, drawObject, endPath, popGraphicsState, pushGraphicsState, rectangle, rgb, appendBezierCurve, moveTo, closePath, PrintScaling } from 'pdf-lib';
import { INCH, MapLayout, MiniOptions, PlacedMini } from './layout';

const PT = 72 / INCH;
export interface Picture { bytes: Uint8Array; type: 'jpg' | 'png'; width: number; height: number }
export interface MapPdfOptions { grid: 'none' | 'square'; squareMm: number; labels: boolean; plan: boolean; skip: Set<string>; title: string }

const ink = rgb(0.1, 0.1, 0.1), soft = rgb(0.55, 0.55, 0.55);

async function start(title: string): Promise<{ doc: PDFDocument; font: PDFFont }> {
	const doc = await PDFDocument.create();
	doc.setTitle(title);
	doc.setProducer('Tabletop Print');
	doc.setCreator('Tabletop Print');
	// Asks PDF readers not to shrink the page, which would break the scale.
	doc.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
	return { doc, font: await doc.embedFont(StandardFonts.Helvetica) };
}
const embed = (doc: PDFDocument, p: Picture): Promise<PDFImage> => p.type === 'jpg' ? doc.embedJpg(p.bytes) : doc.embedPng(p.bytes);
/** Built-in PDF fonts hold Latin letters only. */
const latin = (s: string): string => s.replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();

/** Millimetres from the top left, as in the layout, to PDF points. */
class Sheet {
	readonly page: PDFPage;
	constructor(doc: PDFDocument, readonly w: number, readonly h: number) { this.page = doc.addPage([w * PT, h * PT]); }
	line(x1: number, y1: number, x2: number, y2: number, width = 0.15, color = ink, dash?: number[]): void {
		this.page.drawLine({ start: { x: x1 * PT, y: (this.h - y1) * PT }, end: { x: x2 * PT, y: (this.h - y2) * PT }, thickness: width * PT, color, dashArray: dash?.map(d => d * PT) });
	}
	text(s: string, x: number, y: number, size: number, font: PDFFont, color = ink): void {
		this.page.drawText(s, { x: x * PT, y: (this.h - y) * PT, size, font, color });
	}
	box(x: number, y: number, w: number, h: number, o: { fill?: ReturnType<typeof rgb>; line?: ReturnType<typeof rgb>; width?: number }): void {
		this.page.drawRectangle({ x: x * PT, y: (this.h - y - h) * PT, width: w * PT, height: h * PT, color: o.fill, borderColor: o.line, borderWidth: o.line ? (o.width ?? 0.15) * PT : undefined });
	}
	/** Draws a picture at x, y with size w, h, showing only the given window. */
	picture(img: PDFImage, x: number, y: number, w: number, h: number, win: { x: number; y: number; w: number; h: number; round?: boolean }, flip = false): void {
		const name = this.page.node.newXObject('Im', img.ref);
		const X = win.x * PT, Y = (this.h - win.y - win.h) * PT, W = win.w * PT, H = win.h * PT;
		const area = win.round ? ellipse(X + W / 2, Y + H / 2, W / 2) : [rectangle(X, Y, W, H)];
		const matrix = flip
			? concatTransformationMatrix(w * PT, 0, 0, -h * PT, x * PT, (this.h - y) * PT)
			: concatTransformationMatrix(w * PT, 0, 0, h * PT, x * PT, (this.h - y - h) * PT);
		this.page.pushOperators(pushGraphicsState(), ...area, clip(), endPath(), matrix, drawObject(name), popGraphicsState());
	}
}
function ellipse(cx: number, cy: number, r: number) {
	const k = r * 0.5523;
	return [moveTo(cx - r, cy), appendBezierCurve(cx - r, cy + k, cx - k, cy + r, cx, cy + r), appendBezierCurve(cx + k, cy + r, cx + r, cy + k, cx + r, cy),
		appendBezierCurve(cx + r, cy - k, cx + k, cy - r, cx, cy - r), appendBezierCurve(cx - k, cy - r, cx - r, cy - k, cx - r, cy), closePath()];
}

export async function mapPdf(pic: Picture, l: MapLayout, o: MapPdfOptions): Promise<Uint8Array> {
	const { doc, font } = await start(o.title);
	const img = await embed(doc, pic);
	const wanted = l.tiles.filter(t => !o.skip.has(t.label));
	if (!wanted.length) throw new Error('Every page is switched off.');
	if (o.plan && l.tiles.length > 1) drawPlan(new Sheet(doc, l.pageW, l.pageH), img, l, o, font);
	for (const t of wanted) {
		const s = new Sheet(doc, l.pageW, l.pageH), m = l.margin;
		s.picture(img, m - t.x, m - t.y, l.mapW, l.mapH, { x: m, y: m, w: t.w, h: t.h });
		if (o.grid === 'square') {
			for (let i = Math.ceil(t.x / o.squareMm - 1e-6); i * o.squareMm <= t.x + t.w + 1e-6; i++) { const x = m + i * o.squareMm - t.x; s.line(x, m, x, m + t.h, 0.2, ink); }
			for (let i = Math.ceil(t.y / o.squareMm - 1e-6); i * o.squareMm <= t.y + t.h + 1e-6; i++) { const y = m + i * o.squareMm - t.y; s.line(m, y, m + t.w, y, 0.2, ink); }
		}
		// Where the next page is glued on: short marks in the margin and a faint dashed line over the strip.
		const mark = Math.min(4, m);
		if (t.col < l.cols - 1) { const x = m + l.stepX; s.line(x, m - mark, x, m); s.line(x, m + t.h, x, m + t.h + mark); if (l.overlap) s.line(x, m, x, m + t.h, 0.15, soft, [2, 2]); }
		if (t.row < l.rows - 1) { const y = m + l.stepY; s.line(m - mark, y, m, y); s.line(m + t.w, y, m + t.w + mark, y); if (l.overlap) s.line(m, y, m + t.w, y, 0.15, soft, [2, 2]); }
		if (o.labels && l.tiles.length > 1 && m >= 5) s.text(t.label, m, m - 1.2, 8, font);
	}
	return doc.save();
}

function drawPlan(s: Sheet, img: PDFImage, l: MapLayout, o: MapPdfOptions, font: PDFFont): void {
	const m = Math.max(12, l.margin), title = latin(o.title);
	let y = m + 6;
	if (title) { s.text(title.slice(0, 70), m, y, 16, font); y += 9; }
	s.text('Print at 100% or "Actual size". Turn off "Fit to page".', m, y, 10, font); y += 5;
	s.text(`Measure the box: each side is ${Number((o.squareMm / INCH).toFixed(2))} inch (${Number(o.squareMm.toFixed(1))} mm).`, m, y, 10, font); y += 4;
	s.box(m, y, o.squareMm, o.squareMm, { line: ink, width: 0.25 }); y += o.squareMm + 6;
	if (l.overlap) { s.text('Trim the left and top white edges, then lay each page over the dashed line of the one before it.', m, y, 9, font); y += 6; }
	const k = Math.min((l.pageW - 2 * m) / l.mapW, (l.pageH - m - y) / l.mapH), W = l.mapW * k, H = l.mapH * k;
	s.picture(img, m, y, W, H, { x: m, y, w: W, h: H });
	for (const t of l.tiles) {
		const right = t.col === l.cols - 1 ? l.mapW : t.x + l.stepX, low = t.row === l.rows - 1 ? l.mapH : t.y + l.stepY;
		const x = m + t.x * k, ty = y + t.y * k, w = (right - t.x) * k, h = (low - t.y) * k;
		s.box(x, ty, w, h, { line: ink, width: 0.3 });
		const off = o.skip.has(t.label), size = Math.max(5, Math.min(14, h * 1.1, w * 0.9));
		const text = off ? 'skip' : t.label, tw = font.widthOfTextAtSize(text, size) / PT, th = size / PT;
		if (tw + 2 > w) continue;
		s.box(x + w / 2 - tw / 2 - 1, ty + h / 2 - th * 0.6, tw + 2, th * 1.15, { fill: rgb(1, 1, 1) });
		s.text(text, x + w / 2 - tw / 2, ty + h / 2 + th * 0.3, size, font, off ? soft : ink);
	}
}

export interface MiniPdfOptions extends MiniOptions { title: string; baseColor: [number, number, number] | null }
export async function miniPdf(pics: Picture[], plan: { pageW: number; pageH: number; pages: PlacedMini[][] }, o: MiniPdfOptions): Promise<Uint8Array> {
	const { doc, font } = await start(o.title);
	const imgs: PDFImage[] = [];
	for (const p of pics) imgs.push(await embed(doc, p));
	const fill = o.baseColor ? rgb(...o.baseColor) : rgb(0.93, 0.93, 0.93);
	const dark = o.baseColor ? 0.3 * o.baseColor[0] + 0.59 * o.baseColor[1] + 0.11 * o.baseColor[2] < 0.5 : false;
	for (const minis of plan.pages) {
		const s = new Sheet(doc, plan.pageW, plan.pageH);
		for (const m of minis) {
			const p = pics[m.image], img = imgs[m.image], num = m.number === null ? '' : String(m.number);
			if (o.style === 'flat') {
				// Fill the circle. Tall art keeps its upper part, where the face is.
				const k = Math.max(m.w / p.width, m.h / p.height), w = p.width * k, h = p.height * k;
				s.picture(img, m.x + (m.w - w) / 2, m.y + (m.h - h) * 0.1, w, h, { x: m.x, y: m.y, w: m.w, h: m.h, round: true });
				s.page.drawCircle({ x: (m.x + m.w / 2) * PT, y: (plan.pageH - m.y - m.h / 2) * PT, size: (m.w / 2) * PT - 0.4, borderColor: o.baseColor ? fill : ink, borderWidth: (o.baseColor ? 1 : 0.25) * PT });
				if (num) badge(s, num, m.x + m.w * 0.84, m.y + m.h * 0.84, Math.max(2.2, m.w * 0.13), font);
				continue;
			}
			const artH = (m.h - 2 * o.baseMm) / 2, mid = m.y + m.h / 2, pad = 0.6;
			const k = Math.min((m.w - 2 * pad) / p.width, (artH - 2 * pad) / p.height), w = p.width * k, h = p.height * k, x = m.x + (m.w - w) / 2;
			// Front stands on its base below the fold; the back is its mirror above the fold.
			s.picture(img, x, mid + artH - h, w, h, { x: m.x, y: mid, w: m.w, h: artH });
			s.picture(img, x, mid - artH, w, h, { x: m.x, y: mid - artH, w: m.w, h: artH }, true);
			s.box(m.x, m.y, m.w, o.baseMm, { fill }); s.box(m.x, m.y + m.h - o.baseMm, m.w, o.baseMm, { fill });
			s.box(m.x, m.y, m.w, m.h, { line: ink });
			s.line(m.x, mid, m.x + m.w, mid, 0.15, soft, [1.5, 1.5]);
			for (const y of [mid - artH, mid + artH]) s.line(m.x, y, m.x + m.w, y, 0.15, soft, [1.5, 1.5]);
			if (num) {
				const size = Math.min(14, o.baseMm * PT * 0.75), tw = font.widthOfTextAtSize(num, size), c = dark ? rgb(1, 1, 1) : ink;
				const cx = (m.x + m.w / 2) * PT, cap = size * 0.36;
				s.page.drawText(num, { x: cx - tw / 2, y: (plan.pageH - m.y - m.h + o.baseMm / 2) * PT - cap, size, font, color: c });
				s.page.drawText(num, { x: cx + tw / 2, y: (plan.pageH - m.y - o.baseMm / 2) * PT + cap, size, font, color: c, rotate: degrees(180) });
			}
		}
	}
	return doc.save();
}
function badge(s: Sheet, text: string, x: number, y: number, r: number, font: PDFFont): void {
	const size = r * PT * (text.length > 2 ? 0.8 : 1.15);
	s.page.drawCircle({ x: x * PT, y: (s.h - y) * PT, size: r * PT, color: rgb(1, 1, 1), borderColor: ink, borderWidth: 0.5 });
	s.page.drawText(text, { x: x * PT - font.widthOfTextAtSize(text, size) / 2, y: (s.h - y) * PT - size * 0.36, size, font, color: ink });
}
