// Shared by the tests. Everything they write goes to build/test, which git ignores.
const fs = require('fs'), path = require('path'), { createHash } = require('crypto'), { PDFDocument, PDFRawStream, decodePDFRawStream } = require('pdf-lib');
const root = path.join(__dirname, '..'), out = path.join(root, 'build', 'test'), images = path.join(__dirname, 'images');
fs.mkdirSync(out, { recursive: true });
const sha = s => createHash('sha256').update(s).digest('hex');
const HASH = /KEY_HASH = '([0-9a-f]{64})'/.exec(fs.readFileSync(path.join(root, 'src/key.ts'), 'utf8'))[1];
/** Opens Pro in the copies that the tests run, and nowhere else. The key that buyers get is never needed here. */
const TEST_KEY = 'TTP-TEST-ONLY';
const withTestKey = code => { if (!code.includes(HASH)) throw new Error('The key check is missing from the build.'); return code.replaceAll(HASH, sha(TEST_KEY)); };
/** True when a text holds the real key in readable form. */
const hasRealKey = text => (text.toUpperCase().match(/TTP-[A-Z0-9-]{4,60}/g) ?? []).some(k => { for (let n = k.length; n > 4; n--) if (sha(k.slice(0, n)) === HASH) return true; return false; });

const open = f => PDFDocument.load(fs.readFileSync(f), { updateMetadata: false });
const pages = async f => (await open(f)).getPageCount();
/** The drawing commands of each page. */
async function drawing(f) {
	const doc = await open(f);
	return doc.getPages().map(p => p.node.normalizedEntries().Contents.asArray().map(r => doc.context.lookup(r)).filter(s => s instanceof PDFRawStream).map(s => Buffer.from(decodePDFRawStream(s).decode()).toString('latin1')).join('\n'));
}
/** The words on all pages. */
const text = async f => [...(await drawing(f)).join('\n').matchAll(/<([0-9A-Fa-f]*)> Tj/g)].map(m => Buffer.from(m[1], 'hex').toString('latin1')).join('\n');
module.exports = { root, out, images, TEST_KEY, withTestKey, hasRealKey, pages, open, drawing, text };
