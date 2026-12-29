import { songs, lists, getFile, putFile, saveSong, saveList } from './db.js';
import { flat, aspect } from './render.js';
export async function backup() {
  const { zip, strToU8 } = await import('fflate'), z = { 'atril.json': strToU8(JSON.stringify({ app: 'atril', v: 1, songs: [...songs.values()], lists: [...lists.values()] })) }, types = {};
  for (const s of songs.values()) for (const p of s.pages) if (p.file && !types[p.file]) { const f = await getFile(p.file); if (f) { types[p.file] = f.type; z['archivos/' + p.file] = [new Uint8Array(f.buf), { level: 0 }]; } }
  z['tipos.json'] = strToU8(JSON.stringify(types));
  return new Blob([await new Promise((ok, no) => zip(z, (e, d) => e ? no(e) : ok(d)))], { type: 'application/zip' });
}
const str = (v, n = 500) => typeof v === 'string' ? v.slice(0, n) : '', num = (v, a, b, d) => Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
export async function restore(z) {
  const { strFromU8 } = await import('fflate'), j = JSON.parse(strFromU8(z['atril.json'])), types = JSON.parse(strFromU8(z['tipos.json'] || new Uint8Array([123, 125])));
  if (j.app !== 'atril' || !Array.isArray(j.songs)) throw Error('no es una copia de Atril');
  for (const [k, d] of Object.entries(z)) if (k.startsWith('archivos/')) { const id = k.slice(9); await putFile(d.slice().buffer, str(types[id]) || 'application/pdf', id); }
  let n = 0;
  for (const s of j.songs) {
    if (!str(s?.id) || !Array.isArray(s.pages)) continue;
    await saveSong({ ...s, title: str(s.title) || 'Sin título', composer: str(s.composer), genre: str(s.genre), key: str(s.key), notes: str(s.notes, 5000), bpm: num(s.bpm, 30, 260, 90), beats: num(s.beats, 1, 12, 4), thumb: /^data:image\/jpeg;/.test(s.thumb) ? s.thumb : null,
      pages: s.pages.filter(p => ['pdf', 'img', 'text', 'staff'].includes(p?.kind) && p.w > 0 && p.h > 0).map(p => ({ ...p, ann: Array.isArray(p.ann) ? p.ann.filter(a => a?.t === 'pen' ? Array.isArray(a.p) && a.p.length > 1 : typeof a?.str === 'string') : [] })) }); n++;
  }
  for (const l of j.lists || []) if (str(l?.id) && Array.isArray(l.items)) await saveList({ id: l.id, name: str(l.name) || 'Lista', items: l.items.filter(i => songs.has(i)) });
  return n;
}
export async function songPdf(list, say) {
  const { PDFDocument } = await import('pdf-lib'), d = await PDFDocument.create(), total = list.reduce((n, s) => n + s.pages.length, 0); let i = 0;
  for (const s of list) for (const p of s.pages) {
    say(`Preparando página ${++i} de ${total}…`); const a = aspect(p), cv = await flat(s, p, a > 1 ? 2300 : 1650);
    const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .88)), im = await d.embedJpg(await b.arrayBuffer()), [W, H] = a > 1 ? [842, 842 / a] : [595, 595 / a];
    d.addPage([W, H]).drawImage(im, { x: 0, y: 0, width: W, height: H });
  }
  return new Blob([await d.save()], { type: 'application/pdf' });
}
