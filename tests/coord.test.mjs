// toPage y toView deben ser inversas para cualquier giro y recorte
import fs from 'node:fs'; import assert from 'node:assert';
const s = fs.readFileSync('src/render.js', 'utf8'), g = n => s.match(new RegExp(`export (?:function|const) ${n}\\b[\\s\\S]*?\\n(?=export|//|const)`))[0].replace('export ', '');
const { toPage, toView } = new Function(`const FULL={x:0,y:0,w:1,h:1};const crop=p=>p.crop||FULL;${g('toPage')};${g('toView')};return {toPage,toView}`)();
for (const rot of [0, 90, 180, 270]) for (const crop of [null, { x: .1, y: .2, w: .5, h: .7 }]) for (const [u, v] of [[.1, .9], [.33, .5]]) { const r = toView({ rot, crop }, ...toPage({ rot, crop }, u, v)); assert(Math.hypot(r[0] - u, r[1] - v) < 1e-9); }
console.log('coordenadas ok');
