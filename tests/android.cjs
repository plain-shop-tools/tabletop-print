// Runs the plugin in the Android app of Obsidian, in an emulator that is already on: node tests/android.cjs <Obsidian.apk>
const fs = require('fs'), path = require('path'), assert = require('assert'), { _android } = require('playwright'), { PDFDocument } = require('pdf-lib'), { root, out, images, TEST_KEY, withTestKey } = require('./tools.cjs');
const APP = 'md.obsidian', wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
	const [phone] = await _android.devices(); assert(phone, 'no emulator');
	const shot = async n => phone.screenshot().then(b => fs.writeFileSync(path.join(out, `android-${n}.png`), b)).catch(() => console.log('     no screenshot'));
	await phone.installApk(process.argv[2]); await phone.shell(`appops set --uid ${APP} MANAGE_EXTERNAL_STORAGE allow`); await phone.shell(`monkey -p ${APP} -c android.intent.category.LAUNCHER 1`);
	const find = async () => { const w = await phone.webView({ pkg: APP }, { timeout: 120000 }); return w.page(); };
	let p = await find();
	// The first start asks a few questions. Answer them until a vault is open.
	const answers = [/^app storage/i, /^create( a)? (new )?vault$/i, /without sync|skip|not now|maybe later/i, /^(device|app|internal) storage/i, /^allow file access/i, /^use this folder/i, /^create/i, /^continue/i, /^get started/i];
	const ready = () => p.evaluate(() => !!window.app?.workspace?.layoutReady).catch(() => false);
	let before = '';
	for (let i = 0; i < 15 && !await ready(); i++) {
		await wait(3000);
		if (p.isClosed()) p = await find();
		const seen = await p.evaluate(list => {
			const field = [...document.querySelectorAll('input[type=text]')].find(e => e.offsetParent && !e.value);
			if (field) { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'Test'); field.dispatchEvent(new Event('input', { bubbles: true })); }
			const all = [...document.querySelectorAll('button, [role=button], .clickable-icon, .setting-item, a')].filter(e => e.offsetParent && !e.disabled && e.innerText.trim()), text = e => e.innerText.trim().split('\n')[0];
			for (const [source, flags] of list) { const hit = all.find(e => new RegExp(source, flags).test(text(e))); if (hit) { const t = text(hit); hit.click(); return 'pressed: ' + t; } }
			return 'nothing to press in: ' + document.body.innerText.replace(/\s+/g, ' ').slice(0, 400);
		}, answers.map(r => [r.source, r.flags])).catch(e => 'page changed: ' + e.message.split('\n')[0]);
		const native = await phone.shell('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; cat /sdcard/ui.xml').then(x => [...x.toString().matchAll(/text="([^"]+)"[^>]*?package="([^"]+)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].filter(m => m[2] !== APP)).catch(() => []);
		const tap = native.find(m => /^(use this folder|allow)$/i.test(m[1])); if (tap) await phone.shell(`input tap ${(+tap[3] + +tap[5]) / 2 | 0} ${(+tap[4] + +tap[6]) / 2 | 0}`);
		const now = seen + ' | ' + await p.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 500) + ' | ' + [...document.querySelectorAll('input, select')].map(e => `${e.type} "${e.value}" ${e.placeholder}`).join(', ')).catch(() => '') + (native.length ? ' | system: ' + native.map(m => m[1]).join(', ') : '');
		if (now !== before) console.log('  ', now); before = now;
	}
	if (!await ready()) { await shot('stuck'); throw new Error('No vault was opened.'); }
	console.log('Obsidian for Android', await p.evaluate(() => navigator.userAgent));
	const put = (name, bytes) => p.evaluate(async ([name, b64]) => { const a = window.app.vault.adapter, dir = name.split('/').slice(0, -1); for (let i = 1; i <= dir.length; i++) { const d = dir.slice(0, i).join('/'); if (!await a.exists(d)) await a.mkdir(d); } await a.writeBinary(name, Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer); }, [name, Buffer.from(bytes).toString('base64')]);
	const D = '.obsidian/plugins/tabletop-print/';
	await put(D + 'main.js', withTestKey(fs.readFileSync(path.join(root, 'main.js'), 'utf8'))); for (const f of ['manifest.json', 'styles.css']) await put(D + f, fs.readFileSync(path.join(root, f)));
	for (const f of ['crypt 30x20.jpg', 'tower.png', 'turned.jpg', 'hero1.png', 'hero2.png']) await put('maps/' + f, fs.readFileSync(path.join(images, f))); await put('maps/broken.png', 'not a picture');
	await p.evaluate(async () => { const { plugins } = window.app; await plugins.setEnable(true); await plugins.loadManifests(); await plugins.enablePluginAndSave('tabletop-print'); });
	await p.waitForFunction(() => window.app.plugins.plugins['tabletop-print'] && window.app.vault.getAbstractFileByPath('maps/broken.png'), null, { timeout: 60000 });
	const plug = f => p.evaluate(f => { const a = window.app; return a.plugins.plugins['tabletop-print'].printMap(a.vault.getAbstractFileByPath(f)); }, f);
	const modal = p.locator('.ttp-modal'), sum = () => modal.locator('.ttp-summary').innerText();
	const save = async f => { await modal.getByRole('button', { name: 'Save PDF' }).evaluate(b => b.click()); await p.waitForFunction(f => window.app.vault.getAbstractFileByPath(f), f, { timeout: 60000 }); const b64 = await p.evaluate(async f => { const b = new Uint8Array(await window.app.vault.adapter.readBinary(f)); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, f); return PDFDocument.load(Buffer.from(b64, 'base64')); };
	// Closes a window as a person does: a tap on the cross, and the Back button if that did nothing.
	const shut = async () => { for (let i = 0; i < 3 && await p.locator('.modal').count(); i++) { const box = await p.locator('.modal').last().locator('.modal-close-button, .modal-header .clickable-icon').first().boundingBox().catch(() => null); if (box && !i) { await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2).catch(e => console.log('     no tap:', e.message.slice(0, 200))); await wait(1000); console.log('     closed by the cross:', !await p.locator('.modal').count()); } else { await phone.shell('input keyevent 4'); await wait(1000); console.log('     closed by Back:', !await p.locator('.modal').count()); } } };
	const step = async (n, f) => { try { await f(); console.log('ok  ', n); } catch (e) { console.log('FAIL', n, e.message.slice(0, 300)); process.exitCode = 1; console.log('     on screen:', JSON.stringify(await p.evaluate(() => ({ notices: [...document.querySelectorAll('.notice')].map(e => e.innerText), windows: [...document.querySelectorAll('.modal')].map(e => [e.className, e.offsetWidth, e.innerText.slice(0, 200)]), files: window.app.vault.getFiles().map(f => f.path), on: [...window.app.plugins.enabledPlugins] })).catch(e => e.message))); await shot('fail'); } await shut(); };
	p.on('pageerror', e => console.log('     error:', e.message)); p.on('console', m => m.type() === 'error' && console.log('     console:', m.text().slice(0, 300)));
	p.setDefaultTimeout(20000);
	await step('map: size from the name, nine pages and a plan', async () => { await plug('maps/crypt 30x20.jpg'); await modal.waitFor(); await wait(1000); await shot('map'); assert.match(await sum(), /^9 pages/); assert(await modal.evaluate(m => [...m.querySelectorAll('input, select:not([aria-hidden]), button, canvas')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= 0 && r.right <= innerWidth + 1); })), 'something is wider than the screen'); assert.equal((await save('maps/crypt 30x20 - print.pdf')).getPageCount(), 10); });
	await step('more than 400 pages refused', async () => { await plug('maps/tower.png'); await modal.waitFor(); await modal.locator('.ttp-squares').first().fill('400'); assert.match(await sum(), /One PDF holds up to 400/); });
	await step('rotated photo', async () => { await plug('maps/turned.jpg'); await modal.waitFor(); await modal.locator('.ttp-squares').first().fill('12'); assert((await save('maps/turned - print.pdf')).getPageCount() > 1); });
	await step('damaged picture', async () => { await plug('maps/broken.png'); await p.locator('.notice', { hasText: "can't be opened" }).first().waitFor({ state: 'attached' }); });
	await step('Pro: labels and a saved set that is there after a restart', async () => {
		await p.evaluate(async key => { const t = window.app.plugins.plugins['tabletop-print']; t.saved.key = key; await t.store(); await window.app.plugins.disablePlugin('tabletop-print'); await window.app.plugins.enablePlugin('tabletop-print'); }, TEST_KEY);
		await p.evaluate(() => { const a = window.app; a.plugins.plugins['tabletop-print'].printMinis(['hero1', 'hero2'].map(n => a.vault.getAbstractFileByPath(`maps/${n}.png`))); }); await modal.waitFor();
		await modal.locator('.ttp-minis input[max="99"]').first().fill('19'); await modal.locator('.ttp-extras input[type=text]').first().fill('Orc'); await modal.getByPlaceholder(/Goblin ambush/).fill('Raid'); await modal.getByRole('button', { name: 'Save set' }).evaluate(b => b.click()); await wait(1000); await shot('minis'); assert.match(await sum(), /^20 minis/); await save('maps/Paper minis - Raid.pdf');
		await phone.shell(`am force-stop ${APP}`); await wait(2000); await phone.shell(`monkey -p ${APP} -c android.intent.category.LAUNCHER 1`); await wait(8000); p = await find();
		for (let i = 0; i < 30 && !await p.evaluate(() => window.app?.plugins?.plugins['tabletop-print']?.saved.sets.length === 1).catch(() => false); i++) await wait(1000);
		assert.deepEqual(await p.evaluate(() => { const t = window.app.plugins.plugins['tabletop-print']; return [t.pro, t.saved.sets[0].name, t.saved.sets[0].rows[0].label]; }), [true, 'Raid', 'Orc']); });
	await phone.close(); process.exit();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
