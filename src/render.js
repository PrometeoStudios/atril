import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { getFile } from './db.js';
import { layoutText, drawText, TW, TH } from './text.js';
import { cfg } from './db.js';
let lib; const pdfs = new Map(), imgs = new Map();
export async function openPdf(buf) {
  lib ??= await import('pdfjs-dist/legacy/build/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = workerUrl;
  const b = new URL('./pdf/', document.baseURI).href;
  return lib.getDocument({ data: new Uint8Array(buf.slice(0)), cMapUrl: b + 'cmaps/', cMapPacked: true, standardFontDataUrl: b + 'standard_fonts/', wasmUrl: b + 'wasm/', iccUrl: b + 'iccs/' }).promise;
}
function lru(map, key, max, make, kill) {
  if (map.has(key)) { const v = map.get(key); map.delete(key); map.set(key, v); return v; }
  const v = make(); map.set(key, v); v.catch(() => map.delete(key));
  if (map.size > max) { const [k, old] = map.entries().next().value; map.delete(k); if (kill) setTimeout(() => old.then(kill, () => {}), 5000); }
  return v;
}
const need = async id => { const f = await getFile(id); if (!f) throw Error('Falta el archivo de esta página'); return f; };
const pdf = id => lru(pdfs, id, 4, async () => openPdf((await need(id)).buf), d => d.loadingTask.destroy());
export function loadImg(blob) {
  return new Promise((ok, no) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); no(Error('No se puede leer la imagen')); }; i.src = u; });
}
const img = id => lru(imgs, id, 5, async () => { const f = await need(id); return loadImg(new Blob([f.buf], { type: f.type })); });

export const FULL = { x: 0, y: 0, w: 1, h: 1 };
export const crop = p => p.crop || FULL;
const odd = p => (p.rot || 0) % 180 !== 0;
export const dims = p => odd(p) ? [p.h, p.w] : [p.w, p.h];
export const aspect = p => { const [w, h] = dims(p), c = crop(p); return w * c.w / (h * c.h); };
// Coordenadas: la anotación se guarda sobre la página original (0..1), así sobrevive a giros y recortes.
export function toPage(p, u, v) {
  const c = crop(p), x = c.x + u * c.w, y = c.y + v * c.h;
  return p.rot === 90 ? [y, 1 - x] : p.rot === 180 ? [1 - x, 1 - y] : p.rot === 270 ? [1 - y, x] : [x, y];
}
export function toView(p, x, y) {
  const c = crop(p), [a, b] = p.rot === 90 ? [1 - y, x] : p.rot === 180 ? [1 - x, 1 - y] : p.rot === 270 ? [y, 1 - x] : [x, y];
  return [(a - c.x) / c.w, (b - c.y) / c.h];
}
export const unit = (p, W, H) => { const c = crop(p); return Math.max(W / c.w, H / c.h); };
export const textOpts = s => ({ size: s.size || 46, transpose: s.transpose || 0, latin: cfg.latin });

export async function renderPage(song, p, W, H) {
  W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: !!p.clean }), c = crop(p), rot = p.rot || 0; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const FW = W / c.w, FH = H / c.h;
  if (p.kind === 'pdf') {
    const pg = await (await pdf(p.file)).getPage(p.n), scale = FW / dims(p)[0];
    await pg.render({ canvas: cv, viewport: pg.getViewport({ scale, rotation: (pg.rotate + rot) % 360, offsetX: -c.x * FW, offsetY: -c.y * FH }) }).promise;
  } else {
    const im = p.kind === 'img' ? await img(p.file) : null;
    ctx.save(); ctx.translate(-c.x * FW, -c.y * FH);
    if (rot === 90) { ctx.translate(FW, 0); ctx.rotate(Math.PI / 2); } else if (rot === 180) { ctx.translate(FW, FH); ctx.rotate(Math.PI); } else if (rot === 270) { ctx.translate(0, FH); ctx.rotate(-Math.PI / 2); }
    const [w, h] = odd(p) ? [FH, FW] : [FW, FH]; ctx.imageSmoothingQuality = 'high';
    if (im) ctx.drawImage(im, 0, 0, w, h);
    else if (p.kind === 'text') { ctx.scale(w / TW, h / TH); drawText(ctx, layoutText(song.text, textOpts(song))[p.n]); }
    else if (p.kind === 'staff') { ctx.fillStyle = '#333'; const g = w * .009; for (let y = h * .07; y < h * .95; y += g * 12) for (let i = 0; i < 5; i++) ctx.fillRect(w * .06, y + i * g, w * .88, Math.max(1, w * .001)); }
    ctx.restore();
  }
  if (p.clean) limpiar(ctx, W, H);
  return cv;
}
// Quita sombras de una foto: divide cada punto por el brillo del papel a su alrededor.
function limpiar(ctx, W, H) {
  const N = 24, gw = Math.ceil(W / N) + 1, gh = Math.ceil(H / N) + 1, im = ctx.getImageData(0, 0, W, H), d = im.data, g = new Float32Array(gw * gh);
  const L = i => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const k = (y / N | 0) * gw + (x / N | 0); g[k] = Math.max(g[k], L((y * W + x) * 4)); }
  let b = g; for (let r = 0; r < 2; r++) { const o = new Float32Array(b.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const v = b[(y + j) * gw + x + i]; if (y + j >= 0 && y + j < gh && x + i >= 0 && x + i < gw && v) { s += v; n++; } } o[y * gw + x] = n ? s / n : 0; } b = o; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = Math.min(gw - 1.01, Math.max(0, x / N - .5)), fy = Math.min(gh - 1.01, Math.max(0, y / N - .5)), a = fx | 0, e = fy | 0, u = fx - a, v = fy - e, k = e * gw + a;
    const bg = (b[k] * (1 - u) + b[k + 1] * u) * (1 - v) + (b[k + gw] * (1 - u) + b[k + gw + 1] * u) * v || 255, i = (y * W + x) * 4;
    const t = Math.min(1, Math.max(0, (L(i) / Math.max(60, bg) - .35) / .5)); d[i] = d[i + 1] = d[i + 2] = t * 255;
  }
  ctx.putImageData(im, 0, 0);
}
export function drawAnn(ctx, p, W, H, extra) {
  const U = unit(p, W, H); ctx.lineCap = ctx.lineJoin = 'round';
  for (const a of [...(p.ann || []), ...(extra ? [extra] : [])]) {
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = a.c;
    if (a.t === 'pen') {
      if (a.hl) { ctx.globalAlpha = .38; ctx.lineCap = 'butt'; } ctx.lineWidth = Math.max(1, a.w * U); ctx.beginPath();
      const q = []; for (let i = 0; i < a.p.length; i += 2) { const [u, v] = toView(p, a.p[i], a.p[i + 1]); q.push([u * W, v * H]); }
      ctx.moveTo(...q[0]); if (q.length === 1) ctx.lineTo(q[0][0] + .1, q[0][1]);
      for (let i = 1; i < q.length - 1; i++) ctx.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
      if (q.length > 1) ctx.lineTo(...q.at(-1)); ctx.stroke();
    } else {
      const [u, v] = toView(p, a.x, a.y), s = a.s * U, x = u * W, y = v * H;
      if (a.str === 'calderon') { ctx.lineWidth = s * .09; ctx.beginPath(); ctx.arc(x, y + s * .25, s * .5, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y + s * .15, s * .09, 0, 7); ctx.fill(); }
      else { ctx.font = `${a.it ? 'italic bold ' : 'bold '}${s}px ${a.it ? 'Georgia,"Times New Roman",serif' : 'system-ui,Roboto,Arial,sans-serif'}`; ctx.textBaseline = 'middle'; ctx.textAlign = a.it ? 'center' : 'left'; a.str.split('\n').forEach((l, i) => ctx.fillText(l, x, y + i * s * 1.2)); }
    }
    ctx.restore();
  }
}
export async function flat(song, p, W) {
  const H = Math.round(W / aspect(p)), cv = await renderPage(song, p, W, H); drawAnn(cv.getContext('2d'), p, cv.width, cv.height); return cv;
}
export async function thumb(song) { const p = song.pages[0]; if (!p) return null; return (await flat(song, p, 150)).toDataURL('image/jpeg', .7); }
export async function autoCrop(song, p) {
  const q = { ...p, crop: null }, W = 500, H = Math.round(W / aspect(q)), cv = await renderPage(song, q, W, H), d = cv.getContext('2d').getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0; const col = new Uint16Array(W), row = new Uint16Array(H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 480) { col[x]++; row[y]++; } }
  col.forEach((n, x) => { if (n > 1) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }); row.forEach((n, y) => { if (n > 1) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  if (x1 - x0 < W * .2 || y1 - y0 < H * .05) return null;
  const m = .015, X = Math.max(0, x0 / W - m), Y = Math.max(0, y0 / H - m); return { x: X, y: Y, w: Math.min(1, x1 / W + m) - X, h: Math.min(1, y1 / H + m) - Y };
}
