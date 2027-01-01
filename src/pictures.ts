import { App, Platform, TFile } from 'obsidian';
import { detectGrid, isJpeg, jpegOrientation } from './image';
import { squaresFromName } from './layout';
import type { Picture } from './pdf';

export const PICTURE_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'];
export const isPicture = (f: unknown): f is TFile => f instanceof TFile && PICTURE_TYPES.includes(f.extension.toLowerCase());
// iPhones and iPads leave a canvas blank above about 16 million pixels.
const LONGEST = 16000, LARGEST = Platform.isIosApp ? 16e6 : 150e6;

export interface Loaded { file: TFile; bytes: Uint8Array; bitmap: ImageBitmap }
export async function load(app: App, file: TFile): Promise<Loaded> {
	const buffer = await app.vault.readBinary(file);
	try {
		return { file, bytes: new Uint8Array(buffer), bitmap: await createImageBitmap(new Blob([buffer])) };
	} catch {
		throw new Error(`"${file.name}" can't be opened as a picture.`);
	}
}

export function draw(source: ImageBitmap, longest: number): HTMLCanvasElement {
	const k = Math.min(1, longest / Math.max(source.width, source.height), Math.sqrt(LARGEST / (source.width * source.height)));
	const canvas = createEl('canvas');
	canvas.width = Math.max(1, Math.round(source.width * k)); canvas.height = Math.max(1, Math.round(source.height * k));
	const c = canvas.getContext('2d');
	if (!c) throw new Error('This picture is too large for the memory available.');
	c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
	c.imageSmoothingQuality = 'high'; c.drawImage(source, 0, 0, canvas.width, canvas.height);
	return canvas;
}

/** JPEG files go into the PDF untouched; everything else is drawn on white first. */
export async function forPdf(p: Loaded, longest = LONGEST): Promise<Picture> {
	const { width, height } = p.bitmap;
	if (isJpeg(p.bytes) && jpegOrientation(p.bytes) === 1 && Math.max(width, height) <= longest) return { bytes: p.bytes, type: 'jpg', width, height };
	const canvas = draw(p.bitmap, longest);
	const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.94));
	if (!blob) throw new Error('This picture is too large for the memory available.');
	return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'jpg', width: canvas.width, height: canvas.height };
}

export interface GridGuess { squares: number; from: 'name' | 'picture' }
/** Looks at the file name first, then for grid lines in the middle of the picture. */
export function guessGrid(p: Loaded): GridGuess | null {
	const { width, height } = p.bitmap, named = squaresFromName(p.file.basename, width, height);
	if (named) return { squares: named, from: 'name' };
	const w = Math.min(width, 2400), h = Math.min(height, 2400);
	const canvas = createEl('canvas'); canvas.width = w; canvas.height = h;
	const c = canvas.getContext('2d', { willReadFrequently: true });
	if (!c) return null;
	c.drawImage(p.bitmap, -Math.floor((width - w) / 2), -Math.floor((height - h) / 2));
	const size = detectGrid(c.getImageData(0, 0, w, h).data, w, h);
	if (!size) return null;
	const n = width / size;
	return { squares: Math.abs(n - Math.round(n)) < 0.12 ? Math.round(n) : Math.round(n * 100) / 100, from: 'picture' };
}

/** Saves next to the picture under a free name. */
export async function savePdf(app: App, near: TFile, name: string, bytes: Uint8Array): Promise<TFile> {
	const folder = near.parent && near.parent.path !== '/' ? near.parent.path + '/' : '';
	// Windows and macOS take "Map.pdf" and "MAP.pdf" for the same file.
	const there = new Set(near.parent?.children.map(f => f.path.toLowerCase()));
	let path = `${folder}${name}.pdf`;
	for (let i = 2; there.has(path.toLowerCase()); i++) path = `${folder}${name} ${i}.pdf`;
	return app.vault.createBinary(path, bytes.slice().buffer);
}
