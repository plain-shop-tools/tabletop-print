// Draws docs/web/map-to-pdf.png from the sample map and the pages of its PDF: pdftoppm -r 80 -png <the saved PDF> build/test/pg, then node web/map-to-pdf.cjs
const { chromium } = require('playwright'), fs = require('fs');
const u = (f, t = 'png') => `data:image/${t};base64,${fs.readFileSync(f).toString('base64')}`, w = __dirname + '/';
const font = n => `data:font/woff2;base64,${fs.readFileSync(w + `fonts/barlow-latin-${n}-normal.woff2`).toString('base64')}`;
const map = fs.readdirSync(w + 'samples').find(f => /vault/i.test(f));
const { out } = require('../tests/tools.cjs'), pg = n => `${out}/pg-${fs.existsSync(out + '/pg-1.png') ? n : String(n).padStart(2, '0')}.png`;
(async () => { const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 620 }, deviceScaleFactor: 1.5 });
await p.setContent(`<style>@font-face{font-family:B;font-weight:600;src:url(${font(600)})}@font-face{font-family:B;font-weight:400;src:url(${font(400)})}body{margin:0;width:1200px;height:620px;background:#1c5e52;color:#fff;font-family:B;position:relative}b{font-weight:600;font-size:30px;position:absolute}img{position:absolute;display:block}.s{background:#fff;box-shadow:0 10px 24px -6px #0008}</style>
<b style="left:50px;top:34px">A map from your folder, 24 by 16 squares</b><img src="${u(w + 'samples/' + map, 'jpeg')}" style="left:50px;top:90px;width:540px">
<div style="position:absolute;left:50px;top:475px;width:540px;font-size:25px;line-height:1.35">Each square prints one inch wide. The first page shows how the sheets fit together, and a dashed line on each sheet marks where to glue.</div>
<b style="left:640px;top:34px">The PDF: a plan and eight sheets</b><img class="s" src="${u(pg(1))}" style="left:640px;top:90px;width:255px">${[2, 3, 4, 5, 6, 7, 8, 9].map((n, i) => `<img class="s" src="${u(pg(n))}" style="left:${925 + (i % 2) * 110}px;top:${90 + (i >> 1) * 126}px;width:88px">`).join('')}`);
await p.waitForTimeout(300); await p.screenshot({ path: w + '../docs/web/map-to-pdf.png' }); await b.close(); })();
