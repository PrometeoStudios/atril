import { saveSong, uid } from './db.js';
import { h, btn, ibtn, dialog, menu, toast, ocupado, confirmar } from './ui.js';
import { flat, renderPage, aspect, autoCrop, thumb, FULL } from './render.js';
import { staffPage } from './importer.js';
export function pagesView(root, song, { back, addFiles }) {
  const grid = h('div.grid'); let q = Promise.resolve(), dead = false;
  const commit = async (redraw = true) => { song.rev = (song.rev || 0) + 1; song.thumb = await thumb(song).catch(() => song.thumb); await saveSong(song); if (redraw) draw(); };
  const turn = async p => { const c = p.crop; if (c) p.crop = { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w }; p.rot = ((p.rot || 0) + 90) % 360; await commit(); };
  function draw() {
    grid.replaceChildren(...song.pages.map((p, i) => {
      const pic = h('div.pic', {}, h('div.spin')); q = q.then(async () => { if (dead || !pic.isConnected) return; try { pic.replaceChildren(await flat(song, p, 300)); } catch { pic.replaceChildren('No se puede mostrar'); } });
      const mv = d => { const [x] = song.pages.splice(i, 1); song.pages.splice(i + d, 0, x); commit(); };
      return h('div.pcard', {}, h('b', {}, 'Página ' + (i + 1)), pic, h('div.row', {}, i > 0 && ibtn('left', 'Mover antes', () => mv(-1)), ibtn('more', 'Opciones de la página ' + (i + 1), () => menu('Página ' + (i + 1), [
        ['rot', 'Girar', () => turn(p)], ['crop', 'Recortar', () => recortar(song, p, commit)], p.kind === 'img' && ['star', p.clean ? 'Volver a la foto original' : 'Quitar sombras de la foto', () => { p.clean = !p.clean; commit(); }],
        p.kind !== 'text' && ['copy', 'Repetir esta página', () => { song.pages.splice(i + 1, 0, { ...structuredClone(p), id: uid() }); commit(); }],
        song.pages.length > 1 && p.kind !== 'text' && ['trash', 'Quitar esta página', async () => { if (await confirmar('Quitar página', `¿Quitar la página ${i + 1} de «${song.title}»? También se pierden sus anotaciones.`, 'Quitar')) { song.pages.splice(i, 1); commit(); } }]])), i < song.pages.length - 1 && ibtn('right', 'Mover después', () => mv(1))));
    }));
  }
  root.append(h('header.top', {}, ibtn('back', 'Volver', back), h('h1', {}, song.title)), h('div.row.pad', {}, btn('plus', 'Añadir páginas', async () => { const p = await addFiles(); if (p?.length) { song.pages.push(...p); await commit(); toast('Páginas añadidas al final'); } }), btn('note', 'Añadir pentagrama vacío', () => { song.pages.push(staffPage()); commit(); }),
    btn('crop', 'Quitar márgenes a todas', () => ocupado('Quitando márgenes…', async () => { for (const p of song.pages) p.crop = await autoCrop(song, p) || p.crop; await commit(); }))), grid); draw();
  return () => { dead = true; };
}
async function recortar(song, p, commit) {
  const r = { ...(p.crop || FULL) }, base = await renderPage(song, { ...p, crop: null }, 700, 700 / aspect({ ...p, crop: null }));
  await dialog('Recortar', close => {
    const box = h('div.cbox'), sel = h('div.csel'), upd = () => { sel.style.cssText = `left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%`; };
    for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const k = h('i', { style: `left:${cx * 100}%;top:${cy * 100}%` }); sel.append(k);
      k.onpointerdown = e => { k.setPointerCapture(e.pointerId); e.preventDefault(); };
      k.onpointermove = e => { if (!k.hasPointerCapture(e.pointerId)) return; const b = box.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y = Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)); let x1 = r.x + r.w, y1 = r.y + r.h; if (cx) x1 = Math.max(r.x + .1, x); else r.x = Math.min(x1 - .1, x); if (cy) y1 = Math.max(r.y + .1, y); else r.y = Math.min(y1 - .1, y); r.w = x1 - r.x; r.h = y1 - r.y; upd(); };
    }
    upd(); box.append(base, sel); const ok = all => { const c = r.w > .995 && r.h > .995 ? null : { ...r }; for (const x of all ? song.pages : [p]) x.crop = c && { ...c }; close(); commit(); };
    return [h('p', {}, 'Arrastra las esquinas.'), box, h('div.row', {}, btn(null, 'Automático', async () => { Object.assign(r, await autoCrop(song, p) || FULL); upd(); }), btn(null, 'Página entera', () => { Object.assign(r, FULL); upd(); })), h('div.row', {}, btn(null, 'Igual en todas', () => ok(true)), btn(null, 'Guardar', () => ok(false), '.primary'))];
  });
}
