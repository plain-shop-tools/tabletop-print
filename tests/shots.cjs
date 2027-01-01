// Takes the README pictures from a running Obsidian (remote debugging on port 9333, after live.cjs).
const { chromium } = require('/opt/node-tools/node_modules/playwright'), fs = require('fs'), path = require('path'), V = '/tmp/testvault', root = path.join(__dirname, '..');
fs.mkdirSync(V + '/Cave', { recursive: true });
for (const f of fs.readdirSync(root + '/web/samples')) fs.copyFileSync(`${root}/web/samples/${f}`, `${V}/Cave/${f}`);
(async () => {
	const b = await chromium.connectOverCDP('http://127.0.0.1:9333'), p = b.contexts()[0].pages()[0], s = await p.context().newCDPSession(p);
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
	await p.locator('.ttp-modal .ttp-options').evaluate(e => { for (let x = e; x; x = x.parentElement) x.scrollTop = 0; }); await shot('minis'); await p.keyboard.press('Escape'); await s.send('Emulation.clearDeviceMetricsOverride'); process.exit();
})().catch(e => { console.log(e.message); process.exit(1); });
