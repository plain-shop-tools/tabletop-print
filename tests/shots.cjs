// Takes the README pictures: node tests/shots.cjs "<path to the Obsidian program>"
const fs = require('fs'), { start, V, close } = require('./obsidian.cjs'), { root, TEST_KEY } = require('./tools.cjs');
fs.mkdirSync(V + '/Cave', { recursive: true });
for (const f of fs.readdirSync(root + '/web/samples')) fs.copyFileSync(`${root}/web/samples/${f}`, `${V}/Cave/${f}`);
(async () => {
	const { p } = await start(process.argv[2], { key: TEST_KEY }), s = await p.context().newCDPSession(p);
	await s.send('Emulation.setDeviceMetricsOverride', { width: 1040, height: 860, deviceScaleFactor: 2, mobile: false });
	await p.evaluate(async () => { const a = window.app; a.workspace.detachLeavesOfType('pdf'); a.workspace.detachLeavesOfType('empty'); a.workspace.leftSplit.collapse(); await a.workspace.getLeaf().openFile(a.vault.getAbstractFileByPath('Test.md')); });
	await p.reload(); await p.waitForFunction(() => window.app?.plugins?.plugins['tabletop-print']?.pro && window.app.vault.getAbstractFileByPath('Cave/Wizard.png'));
	await p.waitForTimeout(1500);
	const modal = p.locator('.ttp-modal'), shot = async f => { await p.waitForTimeout(600); await modal.screenshot({ path: `${root}/docs/${f}.png` }); };
	await p.evaluate(() => { const a = window.app; return a.plugins.plugins['tabletop-print'].printMap(a.vault.getAbstractFileByPath('Cave/Sunken vault 24x16.jpg')); });
	await shot('map'); await p.keyboard.press('Escape');
	await p.evaluate(() => { const a = window.app; a.plugins.plugins['tabletop-print'].printMinis(['Goblin', 'Knight', 'Skeleton', 'Wizard'].map(n => a.vault.getAbstractFileByPath(`Cave/${n}.png`))); });
	await modal.locator('.ttp-minis input[max="99"]').nth(0).fill('7'); await modal.locator('.ttp-minis input[max="99"]').nth(2).fill('4');
	for (const [i, label, color] of [[0, 'Gob', '#1e6b3a'], [1, 'Sir Bram', '#1f4e9e'], [2, 'Bones', '#222222'], [3, 'Ora', '#5b2a86']]) { await modal.locator('.ttp-extras input[type=text]').nth(i).fill(label); await modal.locator('.ttp-extras select:not([aria-hidden])').nth(i).selectOption(color); }
	await p.locator('.ttp-modal .ttp-options').evaluate(e => { for (let x = e; x; x = x.parentElement) x.scrollTop = 0; }); await shot('minis');
	await modal.getByPlaceholder(/Goblin ambush/).fill('Cave ambush'); await modal.getByRole('button', { name: 'Save set' }).click(); await p.locator('.notice').evaluateAll(all => all.forEach(n => n.remove())); await p.locator('.ttp-modal .ttp-options').evaluate(e => { for (let x = e; x; x = x.parentElement) x.scrollTop = 0; }); await shot('set'); await p.keyboard.press('Escape'); await s.send('Emulation.clearDeviceMetricsOverride'); await close(); process.exit();
})().catch(async e => { console.log(e.message); await close(); process.exit(1); });
