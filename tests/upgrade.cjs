// Updates an older version inside Obsidian and checks that nothing the owner set is lost:
// node tests/upgrade.cjs "<path to the Obsidian program>" 0.1.0 (or 0.2.0). Downloads that release from GitHub.
const fs = require('fs'), path = require('path'), assert = require('assert'), { start, V, close } = require('./obsidian.cjs'), { root, out, images, TEST_KEY, withTestKey, pages } = require('./tools.cjs');
const old = process.argv[3], repo = 'plain-shop-tools/tabletop-print', D = V + '/.obsidian/plugins/tabletop-print', from = path.join(root, 'build/old', old);
(async () => {
	fs.mkdirSync(from, { recursive: true }); fs.mkdirSync(V + '/maps', { recursive: true });
	for (const f of ['main.js', 'manifest.json', 'styles.css']) if (!fs.existsSync(`${from}/${f}`)) { const r = await fetch(`https://github.com/${repo}/releases/download/${old}/${f}`); assert(r.ok, f); fs.writeFileSync(`${from}/${f}`, Buffer.from(await r.arrayBuffer())); }
	for (const f of ['tower.png', 'hero1.png', 'hero2.png']) fs.copyFileSync(path.join(images, f), `${V}/maps/${f}`);
	const { p } = await start(process.argv[2], undefined, from), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(20000);
	const ready = () => p.waitForFunction(() => window.app?.workspace?.layoutReady && window.app.plugins?.plugins['tabletop-print'] && window.app.vault.getAbstractFileByPath('maps/tower.png'), null, { timeout: 60000 });
	await ready(); const version = () => p.evaluate(() => [window.app.plugins.manifests['tabletop-print'].version, window.app.plugins.plugins['tabletop-print'].manifest.version]), modal = p.locator('.ttp-modal');
	assert.deepEqual(await version(), [old, old]);
	const map = async () => { await p.evaluate(() => { const a = window.app; a.plugins.plugins['tabletop-print'].printMap(a.vault.getAbstractFileByPath('maps/tower.png')); }); await modal.waitFor(); }, save = async f => { await modal.getByRole('button', { name: 'Save PDF' }).click(); for (let i = 0; i < 150 && !fs.existsSync(V + f); i++) await p.waitForTimeout(100); await p.waitForTimeout(300); assert(fs.existsSync(V + f), f); };
	// The owner's choices, made in the old version's own windows where it has them.
	await p.evaluate(async key => { const t = window.app.plugins.plugins['tabletop-print']; Object.assign(t.saved, { squareMm: 20, marginMm: 12, overlapMm: 10, wholeSquares: false, plan: false, key }); await t.store(); }, TEST_KEY);
	await p.evaluate(() => window.app.plugins.disablePlugin('tabletop-print').then(() => window.app.plugins.enablePlugin('tabletop-print'))); await ready(); assert.equal(await p.evaluate(() => window.app.plugins.plugins['tabletop-print'].pro), true, 'Pro in the old version');
	await map(); const pick = modal.locator('.ttp-options select:not([aria-hidden])'), selects = await pick.count(); for (let i = 0; i < selects; i++) for (const v of ['a3', 'landscape']) if (await pick.nth(i).locator(`option[value=${v}]`).count()) await pick.nth(i).selectOption(v);
	await save('/maps/tower - print.pdf'); const printed = await pages(V + '/maps/tower - print.pdf');
	if (old !== '0.1.0') { await p.evaluate(() => { const a = window.app; a.plugins.plugins['tabletop-print'].printMinis(['maps/hero1.png', 'maps/hero2.png'].map(f => a.vault.getAbstractFileByPath(f))); }); await modal.waitFor(); await modal.locator('.ttp-minis input[max="99"]').first().fill('12'); await modal.locator('.ttp-extras input[type=text]').first().fill('Orc'); await modal.locator('.ttp-extras select').first().selectOption('#1f4e9e'); await modal.getByPlaceholder(/Goblin ambush/).fill('Orc raid'); await modal.getByRole('button', { name: 'Save set' }).click(); await p.waitForTimeout(500); await p.keyboard.press('Escape'); }
	const before = fs.readFileSync(D + '/data.json', 'utf8'), settings = JSON.parse(before); assert.equal(settings.paper, 'a3'); console.log('ok   set up in', old, before.length, 'bytes of settings', settings.sets?.length ?? 'no', 'sets');

	// First the way Obsidian's own Update button does it, from the live release.
	const put = await p.evaluate(async repo => { const { plugins } = window.app, m = await (await fetch(`https://raw.githubusercontent.com/${repo}/main/manifest.json`)).json(); await plugins.installPlugin(repo, m.version, m); return m.version; }, repo); await ready();
	assert.deepEqual(await version(), [put, put]); assert.equal(fs.readFileSync(D + '/data.json', 'utf8'), before); console.log('ok   updated to the live', put, 'and the settings file is the same');
	// Then the build in this folder with the key of the tests, to see that Pro and the sets still work.
	const now = JSON.parse(fs.readFileSync(root + '/manifest.json', 'utf8')).version; for (const f of ['manifest.json', 'styles.css']) fs.copyFileSync(path.join(root, f), `${D}/${f}`); fs.writeFileSync(D + '/main.js', withTestKey(fs.readFileSync(root + '/main.js', 'utf8')));
	await p.reload(); await ready(); assert.deepEqual(await version(), [now, now]);
	assert.deepEqual(await p.evaluate(() => { const t = window.app.plugins.plugins['tabletop-print']; return [t.pro, t.saved]; }), [true, { sets: [], ...settings }]); console.log('ok   Pro is on and every setting is there in', now);
	await map(); assert.deepEqual([await pick.nth(1).inputValue(), await pick.nth(2).inputValue()], ['a3', 'landscape']); await save('/maps/tower - print 2.pdf'); assert.equal(await pages(V + '/maps/tower - print 2.pdf'), printed); console.log('ok   the same map prints on', printed, 'pages, the first PDF is still there');
	if (settings.sets?.length) { await p.evaluate(() => window.app.plugins.plugins['tabletop-print'].printMinis([])); await modal.waitFor(); await modal.getByText('Open a set…').locator('xpath=ancestor::select[not(@aria-hidden)]').selectOption('0'); assert.match(await modal.locator('.ttp-summary').innerText(), /^13 minis/); assert.equal(await modal.locator('.ttp-extras input[type=text]').first().inputValue(), 'Orc'); assert.equal(await modal.locator('.ttp-extras select').first().inputValue(), '#1f4e9e'); await p.screenshot({ path: `${out}/upgrade-${old}.png` }); await p.keyboard.press('Escape'); console.log('ok   the saved set opens with its copies, label and color'); }
	console.log('errors in the app:', errors); assert.equal(errors.length, 0); await close(); process.exit();
})().catch(async e => { console.log('FAIL', e.message); await close(); process.exit(1); });
