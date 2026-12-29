import { chromium, devices } from 'playwright'; import assert from 'node:assert'; import fs from 'node:fs';
const b = await chromium.launch({ channel: 'chrome' }), cx = await b.newContext({ ...devices['Pixel 7'] }), p = await cx.newPage(); p.setDefaultTimeout(8000); await p.addInitScript(() => { navigator.canShare = () => false; });
const url = 'http://localhost:4179/', R = n => p.getByRole('button', { name: n }); await p.goto(url);
await p.route('**/*', r => r.continue());
let [fc] = await Promise.all([p.waitForEvent('filechooser'), R('Elegir archivos').click()]); await fc.setFiles('tests/fx/Vals de prueba.pdf'); await p.locator('.item').click(); await p.waitForSelector('canvas.pg');
for (let i = 0; i < 6; i++) { const t = Date.now(); await R('Más').click(); const [d] = await Promise.all([p.waitForEvent('download'), R('Enviar como PDF').click()]); await d.path(); console.log('exportación', i + 1, Date.now() - t, 'ms'); }
// zoom con dos dedos
const cdp = await cx.newCDPSession(p), tch = (type, a) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: a.map(([x, y], id) => ({ x, y, id })) });
await tch('touchStart', [[180, 400], [230, 400]]); for (let i = 1; i <= 8; i++) await tch('touchMove', [[180 - i * 10, 400], [230 + i * 10, 400]]); await tch('touchEnd', []); await p.waitForTimeout(200);
const tr = await p.evaluate(() => document.querySelector('.wrap').style.transform); assert.match(tr, /scale\((4|3)\./); console.log('zoom', tr); assert.match(await p.locator('.vt span').innerText(), /página 1/);
await p.touchscreen.tap(200, 400); await p.waitForTimeout(100); await p.touchscreen.tap(200, 400); assert.equal(await p.evaluate(() => document.querySelector('.wrap').style.transform), ''); console.log('doble toque ok');
// foto con cámara, limpieza de sombras
await p.goto(url + '#/'); await R('Añadir').click(); [fc] = await Promise.all([p.waitForEvent('filechooser'), R('Hacer una foto').click()]); await fc.setFiles('tests/fx/foto1.png'); await R('Ya están todas').click(); await p.getByRole('textbox').fill('De cámara'); await R('Guardar').click(); await p.waitForSelector('canvas.pg'); await p.waitForTimeout(400); await p.screenshot({ path: 'tests/shots/20-camara.png' });
await b.close();
