// Opens pictures in the browser and prepares them for the PDF. Mirrors src/pictures.ts, which needs Obsidian.
import { detectGrid, isJpeg, jpegOrientation } from '../src/image';
import { squaresFromName } from '../src/layout';
import type { Picture } from '../src/pdf';

// iPhones and iPads leave a canvas blank above about 16 million pixels.
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
const LONGEST = 16000, LARGEST = ios ? 16e6 : 150e6, PREVIEW = 1600;
export interface Art { name: string; bytes: Uint8Array; bitmap: ImageBitmap; preview: HTMLCanvasElement; thumb: string }

export function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
	const c = canvas.getContext('2d');
	if (!c) throw new Error('This picture is too large for the memory available.');
	return [canvas, c];
}
function draw(source: ImageBitmap, longest: number): HTMLCanvasElement {
	const k = Math.min(1, longest / Math.max(source.width, source.height), Math.sqrt(LARGEST / (source.width * source.height)));
	const [canvas, c] = canvasOf(source.width * k, source.height * k);
	c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
	c.imageSmoothingQuality = 'high'; c.drawImage(source, 0, 0, canvas.width, canvas.height);
	return canvas;
}

export async function open(name: string, bytes: Uint8Array): Promise<Art> {
	let bitmap: ImageBitmap;
	try { bitmap = await createImageBitmap(new Blob([bytes.slice().buffer])); } catch { throw new Error(`"${name}" can't be opened as a picture. Use PNG, JPEG or WebP.`); }
	const preview = draw(bitmap, PREVIEW);
	return { name: name.replace(/\.[^.]+$/, ''), bytes, bitmap, preview, thumb: draw(bitmap, 96).toDataURL('image/jpeg', 0.8) };
}

/** JPEG files go into the PDF untouched; everything else is drawn on white first. */
export async function forPdf(p: Art, longest = LONGEST): Promise<Picture> {
	const { width, height } = p.bitmap;
	if (isJpeg(p.bytes) && jpegOrientation(p.bytes) === 1 && Math.max(width, height) <= longest) return { bytes: p.bytes, type: 'jpg', width, height };
	const canvas = draw(p.bitmap, longest);
	const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.94));
	if (!blob) throw new Error('This picture is too large for the memory available.');
	return { bytes: new Uint8Array(await blob.arrayBuffer()), type: 'jpg', width: canvas.width, height: canvas.height };
}

export interface GridGuess { squares: number; from: 'name' | 'picture' }
/** Looks at the file name first, then for grid lines in the middle of the picture. */
export function guessGrid(p: Art): GridGuess | null {
	const { width, height } = p.bitmap, named = squaresFromName(p.name, width, height);
	if (named) return { squares: named, from: 'name' };
	const w = Math.min(width, 2400), h = Math.min(height, 2400), [, c] = canvasOf(w, h);
	c.drawImage(p.bitmap, -Math.floor((width - w) / 2), -Math.floor((height - h) / 2));
	const size = detectGrid(c.getImageData(0, 0, w, h).data, w, h);
	if (!size) return null;
	const n = width / size;
	return { squares: Math.abs(n - Math.round(n)) < 0.12 ? Math.round(n) : Math.round(n * 100) / 100, from: 'picture' };
}
