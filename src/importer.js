import { uid, putFile, saveSong } from './db.js';
import { openPdf, loadImg, thumb, textOpts } from './render.js';
import { layoutText, meta, TW, TH } from './text.js';
import { h } from './ui.js';
const ext = n => (n.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
const stem = n => n.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').trim() || 'Sin título';
const pg = o => ({ id: uid(), rot: 0, crop: null, ann: [], ...o });
export const staffPage = () => pg({ kind: 'staff', w: TW, h: TH });
export const newSong = o => ({ id: uid(), title: 'Sin título', composer: '', genre: '', key: '', notes: '', fav: false, bpm: 90, beats: 4, added: Date.now(), pages: [], ...o });
export function repaginate(song) {
  const n = layoutText(song.text, textOpts(song)).length, keep = song.pages.filter(p => p.kind !== 'text' || p.n < n);
  const have = new Set(keep.filter(p => p.kind === 'text').map(p => p.n)); let at = keep.findLastIndex(p => p.kind === 'text') + 1;
  for (let i = 0; i < n; i++) if (!have.has(i)) keep.splice(at++, 0, pg({ kind: 'text', n: i, w: TW, h: TH }));
  song.pages = keep; song.rev = (song.rev || 0) + 1;
}
const toBlob = (cv, t = 'image/png', q) => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(Error('Imagen demasiado grande')), t, q));
async function imgPage(blob) {
  let im = await loadImg(blob), W = im.naturalWidth || 1200, H = im.naturalHeight || 1600; const k = Math.min(1, 2600 / Math.max(W, H));
  if (k < 1 || !/png|jpe?g|webp/.test(blob.type)) {
    const cv = h('canvas'); cv.width = W = Math.round(W * k); cv.height = H = Math.round(H * k);
    const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.drawImage(im, 0, 0, W, H); blob = await toBlob(cv, 'image/jpeg', .9);
  }
  return pg({ kind: 'img', file: await putFile(await blob.arrayBuffer(), blob.type), w: W, h: H });
}
async function svgPages(svgs) { // reparte los pentagramas de ABC en páginas A4
  const M = 60, W = TW - 2 * M, pages = []; let cv, c, y = TH;
  for (const s of svgs) {
    const vb = s.viewBox.baseVal, w = vb?.width || +s.getAttribute('width') || 800, hh = vb?.height || +s.getAttribute('height') || 100;
    s.setAttribute('width', w * 2); s.setAttribute('height', hh * 2); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.style.color = '#000';
    if (!s.getAttribute('viewBox')) s.setAttribute('viewBox', `0 0 ${w} ${hh}`);
    const im = await loadImg(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' })), dh = Math.min(hh * W / w, TH - 2 * M);
    if (y + dh > TH - M) { cv = h('canvas'); cv.width = TW; cv.height = TH; c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, TW, TH); pages.push(cv); y = M; }
    c.drawImage(im, M, y, W, dh); y += dh;
  }
  return Promise.all(pages.map(async p => imgPage(await toBlob(p))));
}
const offscreen = () => { const d = h('div', { style: 'position:absolute;left:-9999px;top:0;width:1000px;background:#fff', 'aria-hidden': 'true' }); document.body.append(d); return d; };
async function musicXml(data) {
  const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay'), box = offscreen();
  try {
    const o = new OpenSheetMusicDisplay(box, { backend: 'svg', autoResize: false, pageFormat: 'A4_P', pageBackgroundColor: '#FFFFFF', drawingParameters: 'default' });
    await o.load(data); o.zoom = .8; o.render(); const pages = [];
    for (const s of box.querySelectorAll('svg')) {
      const r = s.getBoundingClientRect(); if (r.width < 50) continue; if (!s.getAttribute('viewBox')) s.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`);
      s.setAttribute('width', 1700); s.setAttribute('height', Math.round(1700 * r.height / r.width)); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.removeAttribute('style');
      pages.push(await imgPage(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' })));
    }
    return pages;
  } finally { box.remove(); }
}
async function abc(text) {
  const abcjs = (await import('abcjs')).default, box = offscreen();
  try { abcjs.renderAbc(box, text, { oneSvgPerLine: true, staffwidth: 900, add_classes: false, wrap: undefined }); return await svgPages([...box.querySelectorAll('svg')]); } finally { box.remove(); }
}
const decode = b => { const u = new Uint8Array(b); if (u[0] === 255 && u[1] === 254) return new TextDecoder('utf-16le').decode(b); if (u[0] === 254 && u[1] === 255) return new TextDecoder('utf-16be').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1252').decode(b); } };
const AYUDA = { mscz: 'MuseScore', mscx: 'MuseScore', sib: 'Sibelius', musx: 'Finale', mus: 'Finale', gp: 'Guitar Pro', gp3: 'Guitar Pro', gp4: 'Guitar Pro', gp5: 'Guitar Pro', gpx: 'Guitar Pro', mid: 'MIDI', midi: 'MIDI', enc: 'Encore', doc: 'Word antiguo', odt: 'LibreOffice', rtf: 'RTF', pages: 'Pages' };

/** Devuelve {pages, text?, ...metadatos}; los archivos quedan guardados. */
export async function read(file, say = () => {}) {
  const buf = await file.arrayBuffer(), u = new Uint8Array(buf), e = ext(file.name), head = new TextDecoder('latin1').decode(u.slice(0, 1024)), out = { title: stem(file.name), pages: [] };
  if (!u.length) throw Error('el archivo está vacío');
  if (head.includes('%PDF-')) {
    let d; try { d = await openPdf(buf); } catch (x) { throw Error(x.name === 'PasswordException' ? 'el PDF tiene contraseña' : 'el PDF está dañado'); }
    const id = await putFile(buf, 'application/pdf');
    for (let n = 1; n <= d.numPages; n++) { if (n % 20 === 0) say(`Leyendo página ${n} de ${d.numPages}…`); const v = (await d.getPage(n)).getViewport({ scale: 1 }); out.pages.push(pg({ kind: 'pdf', file: id, n, w: v.width, h: v.height })); }
    d.loadingTask.destroy(); return out;
  }
  if (/ftyp(hei|hev|mif1|msf1)/.test(head.slice(0, 16)) || /^hei[cf]$/.test(e)) {
    say('Convirtiendo foto…'); let b = new Blob([buf], { type: 'image/heic' });
    try { await loadImg(b); } catch { b = await (await import('heic2any')).default({ blob: b, toType: 'image/jpeg', quality: .9 }); }
    out.pages = [await imgPage(Array.isArray(b) ? b[0] : b)]; return out;
  }
  if (AYUDA[e]) throw Error(`es un archivo de ${AYUDA[e]}. Ábrelo en ese programa y expórtalo como PDF${/mscz|sib|musx|enc|gp/.test(e) ? ' o MusicXML' : ''}`);
  if (/^(png|jpe?g|gif|webp|bmp|avif|svg|tiff?)$/.test(e) || (file.type || '').startsWith('image/')) {
    const type = e === 'svg' ? 'image/svg+xml' : /jpe?g/.test(e) ? 'image/jpeg' : file.type || 'image/' + e;
    try { out.pages = [await imgPage(new Blob([buf], { type }))]; } catch { throw Error('este teléfono no puede leer esa imagen. Guárdala como JPG o PDF'); } return out;
  }
  if (e === 'docx') {
    const m = await import('mammoth/mammoth.browser.js'), { unzipSync } = await import('fflate');
    out.text = (await (m.default || m).extractRawText({ arrayBuffer: buf })).value.replace(/\n\n/g, '\n').trim();
    const z = unzipSync(u, { filter: f => /^word\/media\/.+\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name) });
    for (const k of Object.keys(z).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))) try { out.pages.push(await imgPage(new Blob([z[k]], { type: 'image/' + ext(k).replace('jpg', 'jpeg') }))); } catch {}
    if (!out.text) delete out.text; if (!out.text && !out.pages.length) throw Error('el documento no tiene contenido'); return out;
  }
  const zip = u[0] === 80 && u[1] === 75;
  if (e === 'mxl' || (zip && head.includes('META-INF/container.xml')) || (!zip && /<score-(partwise|timewise)/.test(head + decode(buf.slice(0, 4000))))) {
    say('Dibujando partitura…'); let xml;
    if (zip) { const { unzipSync, strFromU8 } = await import('fflate'), z = unzipSync(u), k = strFromU8(z['META-INF/container.xml'] || new Uint8Array()).match(/full-path="([^"]+)"/)?.[1] || Object.keys(z).find(n => /\.(musicxml|xml)$/i.test(n) && !n.startsWith('META')); if (!z[k]) throw Error('el MusicXML está dañado'); xml = decode(z[k].slice().buffer); } else xml = decode(buf);
    const d = new DOMParser().parseFromString(xml, 'text/xml'); if (d.querySelector('parsererror')) throw Error('el MusicXML está dañado');
    out.title = (d.querySelector('work-title') || d.querySelector('movement-title'))?.textContent.trim() || out.title; out.composer = d.querySelector('creator[type=composer]')?.textContent.trim() || '';
    out.bpm = Math.round(+d.querySelector('sound[tempo]')?.getAttribute('tempo')) || undefined; out.pages = await musicXml(xml); if (!out.pages.length) throw Error('no se pudo dibujar'); return out;
  }
  if (zip || head.includes('\0')) throw Error('formato no compatible. Prueba a convertirlo en PDF');
  const t = decode(buf);
  if (e === 'abc' || (/^X:\s*\d+/m.test(t) && /^K:/m.test(t))) {
    say('Dibujando partitura…'); out.title = t.match(/^T:\s*(.+)$/m)?.[1].trim() || out.title; out.composer = t.match(/^C:\s*(.+)$/m)?.[1].trim() || ''; out.key = t.match(/^K:\s*([A-G][#b]?\s*m?)/m)?.[1].trim() || '';
    out.pages = await abc(t); if (!out.pages.length) throw Error('no se pudo dibujar'); return out;
  }
  const m = meta(t); return { ...out, ...Object.fromEntries(Object.entries(m).filter(([, v]) => v)), text: t };
}
export async function makeSong(r) {
  const s = newSong(Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined))); if (s.text != null) repaginate(s);
  if (!s.pages.length) throw Error('no tiene páginas'); s.thumb = await thumb(s).catch(() => null); await saveSong(s); return s;
}
