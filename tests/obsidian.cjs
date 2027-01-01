// Starts Obsidian on its own: a new vault and a new profile in the temporary folder, so your vaults and settings are never touched.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), { root, TEST_KEY, withTestKey } = require('./tools.cjs');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tabletop-print-')), V = path.join(home, 'vault'), profile = path.join(home, 'profile'), PORT = 9333;
let app, link;

/** from: the folder with the plugin's files, for tests with an older version. */
async function start(program, settings, from = root) {
	if (!program || !fs.existsSync(program)) throw new Error('Give the path to the Obsidian program.');
	const D = path.join(V, '.obsidian/plugins/tabletop-print');
	fs.mkdirSync(D, { recursive: true }); fs.mkdirSync(profile, { recursive: true });
	for (const f of ['manifest.json', 'styles.css']) fs.copyFileSync(path.join(from, f), path.join(D, f));
	// The tests open Pro with a key of their own.
	fs.writeFileSync(path.join(D, 'main.js'), withTestKey(fs.readFileSync(path.join(from, 'main.js'), 'utf8')));
	if (settings) fs.writeFileSync(path.join(D, 'data.json'), JSON.stringify(settings));
	fs.writeFileSync(path.join(V, 'Test.md'), 'Test vault.\n');
	fs.writeFileSync(path.join(V, '.obsidian/community-plugins.json'), '["tabletop-print"]');
	fs.writeFileSync(path.join(profile, 'obsidian.json'), JSON.stringify({ updateDisabled: true, vaults: { test: { path: V, ts: Date.now(), open: true } } }));
	app = spawn(program, [`--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], { stdio: 'ignore' });
	let b, p;
	for (let i = 0; i < 120 && !p; i++) {
		await new Promise(r => setTimeout(r, 500));
		try { b ??= await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); } catch { continue; }
		for (const q of b.contexts()[0].pages()) if (await q.evaluate(() => !!window.app?.workspace?.layoutReady).catch(() => false)) p = q;
	}
	link = b;
	if (!p) throw new Error('Obsidian did not open the vault.');
	const where = await p.evaluate(() => window.app.vault.adapter.getBasePath());
	if (fs.realpathSync(where) !== fs.realpathSync(V)) throw new Error(`Obsidian opened another vault: ${where}`);
	// A new vault starts with community plugins off.
	await p.evaluate(() => window.app.plugins.setEnable(true));
	return { b, p };
}
/** Closes the Obsidian that start() opened and deletes its vault and profile. */
async function close() {
	// Let go first: Obsidian may ask something while it closes.
	await link?.close().catch(() => {});
	if (app && app.exitCode === null) { const gone = new Promise(r => app.once('exit', r)); app.kill(); await Promise.race([gone, new Promise(r => setTimeout(r, 5000))]); }
	fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
module.exports = { start, close, V, TEST_KEY };
