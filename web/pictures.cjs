// Draws the itch.io cover and screenshots from the running tool: node web/pictures.cjs
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const out = path.join(__dirname, '../docs/web'), art = n => `data:image/png;base64,${fs.readFileSync(path.join(__dirname, `samples/${n}.png`)).toString('base64')}`;
const font = w => `data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, `fonts/barlow-latin-${w}-normal.woff2`)).toString('base64')}`;
const { out: temp, TEST_KEY: KEY, withTestKey } = require('../tests/tools.cjs'), page = path.join(temp, 'page.html'); fs.writeFileSync(page, withTestKey(fs.readFileSync(path.join(__dirname, 'dist/index.html'), 'utf8')));
const stand = (n, x, y, w, turn) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;transform:rotate(${turn}deg)"><div style="position:absolute;left:7%;bottom:-14px;width:104%;height:46px;background:#0b2f28;opacity:.55;filter:blur(9px)"></div><div style="position:relative;background:#fff;border:2px solid #222;height:${w * 1.3}px;display:flex;align-items:flex-end;justify-content:center;box-sizing:border-box"><img src="${art(n)}" style="height:92%"></div><div style="position:relative;height:${w * .26}px;background:#ededed;border:2px solid #222;border-top:0;box-sizing:border-box;transform:perspective(420px) rotateX(38deg);transform-origin:top"></div></div>`;
(async () => {
	fs.mkdirSync(out, { recursive: true });
	const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1180, height: 760 }, deviceScaleFactor: 2, locale: 'en-GB' }), p = await c.newPage();
	await p.goto(require('url').pathToFileURL(page).href); await p.waitForSelector('#pages button'); await p.waitForTimeout(500);
	await p.screenshot({ path: out + '/screen-map.png' });
	const first = await p.locator('#pages canvas').evaluateAll(all => all.slice(0, 3).map(x => x.toDataURL()));
	await p.getByText('Paper minis', { exact: true }).click(); await p.waitForTimeout(400); await p.screenshot({ path: out + '/screen-minis.png' });
	await p.fill('#key', KEY); await p.click('#key-form button'); await p.waitForFunction(() => !document.querySelector('#pro-tools').hidden);
	await p.locator('#list .set input').first().fill('9'); await p.locator('#list .set input').nth(2).fill('5'); for (const [i, label, color] of [[0, 'Gob', '#1e6b3a'], [1, 'Sir Bram', '#1f4e9e'], [2, 'Bones', '#222222'], [3, 'Ora', '#5b2a86']]) { await p.locator('.extras input[type=text]').nth(i).fill(label); await p.locator('.extras select').nth(i).selectOption(color); } await p.evaluate(() => { document.activeElement.blur(); document.querySelector('.scroll').scrollTop = 0; }); await p.waitForTimeout(400);
	if ((await p.textContent('body')).includes(KEY)) throw new Error('the key shows'); await p.screenshot({ path: out + '/screen-pro.png' });
	const q = await b.newPage({ viewport: { width: 630, height: 500 }, deviceScaleFactor: 2 });
	const lines = 'repeating-linear-gradient(90deg,#6fb3a2 0 1px,transparent 1px 120px),repeating-linear-gradient(#6fb3a2 0 1px,transparent 1px 120px),repeating-linear-gradient(90deg,#2f7567 0 1px,transparent 1px 24px),repeating-linear-gradient(#2f7567 0 1px,transparent 1px 24px),#1c5e52';
	const sheet = (i, x, y, t) => `<img src="${first[i]}" style="position:absolute;left:${x}px;top:${y}px;width:222px;transform:rotate(${t}deg)">`;
	await q.setContent(`<style>@font-face{font-family:B;font-weight:600;src:url(${font(600)})}</style><body style="margin:0;width:630px;height:500px;overflow:hidden;position:relative;background:${lines};font-family:B;font-weight:600">${sheet(0, -14, 176, -3)}${sheet(1, 216, 186, 1)}${sheet(2, 446, 172, 4)}${stand('Goblin', 62, 262, 112, -2)}${stand('Knight', 262, 282, 112, 1)}${stand('Wizard', 462, 258, 112, 3)}<div style="position:absolute;left:0;top:0;width:100%;padding:24px 28px 20px;box-sizing:border-box;background:#ffcc33;color:#16262b"><div style="font-size:66px;line-height:1;letter-spacing:-.02em">Tabletop Print</div><div style="font-size:25px;margin-top:8px">Battle maps and paper minis at true scale</div></div>`);
	await q.waitForTimeout(400); await q.screenshot({ path: out + '/cover.png' }); await b.close();
})();
