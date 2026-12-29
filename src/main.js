import './style.css';
import { songs, lists, loadAll, saveSong, saveList, delList, delSong, cleanFiles, uid, cfg, saveCfg } from './db.js';
import { h, icon, btn, ibtn, dialog, menu, pedir, confirmar, toast, ocupado, guardarArchivo } from './ui.js';
import { read, makeSong, repaginate } from './importer.js';
import { thumb } from './render.js';
import { viewer } from './viewer.js';
import { pagesView } from './pages.js';
import { backup, restore, songPdf } from './backup.js';
const app = document.getElementById('app'), cmp = (a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' }), norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let off = null, depth = 0, q = '', sort = 'title', fav = false, installEv = null; const pos = {};
const nav = u => { depth++; location.hash = u; }, back = () => { if (depth > 0) { depth--; history.back(); } else location.replace('#/'); };
const guard = f => async (...a) => { try { return await f(...a); } catch (e) { console.error(e); toast(e.name === 'QuotaExceededError' ? 'No queda espacio en el teléfono.' : 'Algo ha fallado: ' + (e.message || e), 7000); } };

// Importar
const pick = o => new Promise(res => { const i = h('input', { type: 'file', hidden: true, multiple: !o?.camera, ...(o?.camera ? { accept: 'image/*', capture: 'environment' } : {}) }); i.onchange = () => { res([...i.files]); i.remove(); }; i.oncancel = () => { res([]); i.remove(); }; document.body.append(i); i.click(); });
async function readAll(files, say) {
  const ok = [], bad = [];
  for (const [n, f] of files.entries()) { say(`Leyendo ${n + 1} de ${files.length}: ${f.name}`); try { ok.push(await read(f, say)); } catch (e) { console.warn(f.name, e); bad.push([f.name, e.name === 'QuotaExceededError' ? 'no queda espacio en el teléfono' : e.message]); } }
  return { ok, bad };
}
const problemas = bad => bad.length && dialog('No se han podido añadir', () => bad.map(([n, m]) => h('p', {}, h('b', {}, n), ': ' + m + '.')));
async function unzip(files) {
  const out = [];
  for (const f of files) {
    if (!/\.zip$/i.test(f.name) && !/zip/.test(f.type)) { out.push(f); continue; }
    const { unzipSync } = await import('fflate'); let z; try { z = unzipSync(new Uint8Array(await f.arrayBuffer())); } catch { out.push(f); continue; }
    if (z['atril.json']) { const n = await restore(z); toast(`Copia recuperada: ${n} partituras`); continue; }
    if (z['word/document.xml'] || z['META-INF/container.xml']) { out.push(f); continue; }
    for (const [k, d] of Object.entries(z)) if (d.length && !/(^|\/)(__MACOSX|\.)/.test(k)) out.push(new File([d], k.split('/').pop()));
  }
  return out;
}
const importar = guard(async files => {
  if (!files.length) return []; files.sort((a, b) => cmp(a.name, b.name)); navigator.storage?.persist?.(); let juntas = false; const isImg = f => (f.type || '').startsWith('image/') || /\.(png|jpe?g|webp|heic)$/i.test(f.name);
  if (files.length > 1 && files.every(isImg)) { const r = await dialog(`${files.length} fotos`, c => h('div.menu', {}, h('p', {}, '¿Son páginas de la misma partitura?'), btn('copy', 'Sí, una sola partitura', () => c('una')), btn('note', 'No, son partituras distintas', () => c('varias')))); if (!r) return []; juntas = r === 'una'; }
  const made = [], { bad } = await ocupado('Leyendo…', async say => { const r = await readAll(await unzip(files), say); if (juntas && r.ok.length) r.ok = [{ ...r.ok[0], pages: r.ok.flatMap(x => x.pages) }]; for (const x of r.ok) try { made.push(await makeSong(x)); } catch (e) { r.bad.push([x.title, e.message]); } return r; });
  await cleanFiles(); if (made.length) toast(made.length === 1 ? `«${made[0].title}» añadida` : `${made.length} partituras añadidas`); await problemas(bad); route(); return made;
});
const camara = guard(async () => {
  const fotos = []; for (;;) { const f = await pick({ camera: true }); if (!f.length) break; fotos.push(...f); if (!await dialog(fotos.length + (fotos.length === 1 ? ' página' : ' páginas'), c => h('div.menu', {}, btn('camera', 'Hacer foto de otra página', () => c(true)), btn('star', 'Ya están todas', () => c(false), '.primary')))) break; }
  if (!fotos.length) return; const t = await pedir('¿Cómo se llama?', 'Título de la partitura');
  const s = await ocupado('Guardando fotos…', async say => { const r = await readAll(fotos, say); if (!r.ok.length) throw Error(r.bad[0][1]); return makeSong({ title: t || 'Partitura del ' + new Date().toLocaleDateString('es'), pages: r.ok.flatMap(x => x.pages).map(p => ({ ...p, clean: true })) }); }); nav('#/tocar/' + s.id);
});
const anadir = () => menu('Añadir partitura', [['file', 'Elegir archivos del teléfono', async () => importar(await pick())], ['camera', 'Hacer una foto', camara], ['text', 'Escribir letra y acordes', guard(async () => { const t = await pedir('Nueva letra', 'Título de la canción', '', 'Seguir'); if (!t) return; const s = await makeSong({ title: t, text: `{title: ${t.replace(/[{}]/g, '')}}\n\n` }); nav('#/letra/' + s.id); })]]);
const ejemplo = () => importar([new File([`X:1\nT:Himno de la alegría\nC:L. van Beethoven\nM:4/4\nL:1/4\nQ:1/4=100\nK:D\nF F G A|A G F E|D D E F|F3/2 E/2 E2|\nF F G A|A G F E|D D E F|E3/2 D/2 D2|\nE E F D|E F/2G/2 F D|E F/2G/2 F E|D E A,2|\nF F G A|A G F E|D D E F|E3/2 D/2 D2|]\n`], 'ejemplo.abc')]);
const exportar = guard(async (l, name) => guardarArchivo(await ocupado('Preparando PDF…', say => songPdf(l, say)), name.replace(/[\\/:*?"<>|]/g, ' ').trim() + '.pdf'));

// Datos de la partitura
const datos = (s, done) => dialog('Título y datos', c => {
  const F = (k, l, extra = {}) => [k, h('input', { value: s[k] || '', id: 'f-' + k, ...extra }), l], fs = [F('title', 'Título'), F('composer', 'Compositor o artista', { list: 'dl-c' }), F('genre', 'Género', { list: 'dl-g' }), F('key', 'Tonalidad'), F('notes', 'Notas')], dl = (id, k) => h('datalist', { id }, [...new Set([...songs.values()].map(x => x[k]).filter(Boolean))].map(v => h('option', { value: v })));
  return h('form.form', { onsubmit: guard(async e => { e.preventDefault(); for (const [k, i] of fs) s[k] = i.value.trim(); s.title ||= 'Sin título'; await saveSong(s); c(); done?.(); }) }, fs.map(([k, i, l]) => [h('label', { for: 'f-' + k }, l), i]), dl('dl-c', 'composer'), dl('dl-g', 'genre'), h('div.row', {}, h('button.primary', {}, 'Guardar')));
});
const aLista = s => dialog('Añadir a una lista', c => h('div.menu', {}, [...lists.values()].sort((a, b) => cmp(a.name, b.name)).map(l => btn('list', l.name, guard(async () => { l.items.push(s.id); await saveList(l); c(); toast(`Añadida a «${l.name}»`); }))), btn('plus', 'Lista nueva', guard(async () => { c(); const n = await pedir('Lista nueva', 'Nombre de la lista'); if (n) { await saveList({ id: uid(), name: n, items: [s.id] }); toast(`Añadida a «${n}»`); } }))));
const opciones = s => menu(s.title, [['star', s.fav ? 'Quitar de favoritas' : 'Marcar como favorita', guard(async () => { s.fav = !s.fav; await saveSong(s); route(); })], ['list', 'Añadir a una lista', () => aLista(s)], ['gear', 'Título y datos', () => datos(s, route)], ['copy', 'Páginas: ordenar, girar, recortar', () => nav('#/paginas/' + s.id)], s.text != null && ['text', 'Cambiar letra, acordes y tono', () => nav('#/letra/' + s.id)], ['share', 'Enviar como PDF', () => exportar([s], s.title)],
  ['trash', 'Borrar partitura', guard(async () => { if (await confirmar('Borrar partitura', `¿Borrar «${s.title}» y sus anotaciones? No se puede recuperar.`, 'Borrar')) { await delSong(s.id); route(); } })]]);
const mini = s => s.thumb ? h('img.th', { src: s.thumb, alt: '' }) : h('span.th', {}, icon('note')), sub = s => [s.composer, s.genre, s.key].filter(Boolean).join(' · ') || (s.pages.length === 1 ? '1 página' : s.pages.length + ' páginas');
function buscar() {
  const w = norm(q).split(/\s+/).filter(Boolean); return [...songs.values()].filter(s => (!fav || s.fav) && w.every(x => norm([s.title, s.composer, s.genre, s.key, s.notes].join(' ')).includes(x))).sort((a, b) => sort === 'added' ? b.added - a.added : sort === 'composer' ? cmp(a.composer || '\uffff', b.composer || '\uffff') || cmp(a.title, b.title) : cmp(a.title, b.title));
}
const barraNav = a => h('nav.nav', {}, [['#/', 'note', 'Partituras'], ['#/listas', 'list', 'Listas'], ['#/ajustes', 'gear', 'Ajustes']].map(([u, i, l]) => h('a', { href: u, 'aria-current': a === u ? 'page' : null, onclick: () => depth++ }, icon(i), l)));

// Pantallas
function biblioteca() {
  const ul = h('ul.list'), cnt = h('p.cnt', { 'aria-live': 'polite' }), fill = () => { const r = buscar(); cnt.textContent = r.length === 1 ? '1 partitura' : r.length + ' partituras'; ul.replaceChildren(...r.map(s => h('li', {}, h('a.item', { href: '#/tocar/' + s.id, onclick: () => depth++ }, mini(s), h('span.tt', {}, h('b', {}, s.title), h('small', {}, sub(s))), s.fav && icon('star')), ibtn('more', 'Opciones de ' + s.title, () => opciones(s))))); if (!r.length) ul.append(h('li.none', {}, fav && !q ? 'Aún no hay favoritas.' : 'No hay ninguna con ese nombre.')); };
  app.append(h('header.top', {}, h('h1', {}, 'Partituras'), btn('plus', 'Añadir', anadir, '.primary')));
  if (!songs.size) app.append(h('div.empty', {}, h('h2', {}, 'Añade tu primera partitura'), h('p', {}, 'Puede ser un PDF, una foto, un documento de Word o un archivo de música.'), h('div.menu', {}, btn('file', 'Elegir archivos del teléfono', async () => importar(await pick()), '.primary'), btn('camera', 'Hacer una foto', camara), btn('note', 'Probar con un ejemplo', ejemplo))));
  else { app.append(h('div.filt', {}, h('input', { type: 'search', placeholder: 'Buscar por título o compositor', 'aria-label': 'Buscar', value: q, oninput: e => { q = e.target.value; fill(); } }), h('div.row', {}, h('select', { 'aria-label': 'Ordenar', onchange: e => { sort = e.target.value; fill(); } }, [['title', 'Por título'], ['composer', 'Por compositor'], ['added', 'Últimas añadidas']].map(([v, l]) => h('option', { value: v, selected: v === sort }, l))), h('button' + (fav ? '.on' : ''), { type: 'button', 'aria-pressed': String(fav), onclick: e => { fav = !fav; const b = e.currentTarget; b.classList.toggle('on', fav); b.setAttribute('aria-pressed', fav); fill(); } }, icon('star'), 'Favoritas'))), cnt, ul); fill(); }
  app.append(barraNav('#/'));
}
function listas() {
  app.append(h('header.top', {}, h('h1', {}, 'Listas'), btn('plus', 'Lista nueva', guard(async () => { const n = await pedir('Lista nueva', 'Nombre, por ejemplo: Ensayo del martes'); if (!n) return; const l = { id: uid(), name: n, items: [] }; await saveList(l); nav('#/lista/' + l.id); }), '.primary')),
    lists.size ? h('ul.list', {}, [...lists.values()].sort((a, b) => cmp(a.name, b.name)).map(l => h('li', {}, h('a.item', { href: '#/lista/' + l.id, onclick: () => depth++ }, h('span.th', {}, icon('list')), h('span.tt', {}, h('b', {}, l.name), h('small', {}, l.items.length === 1 ? '1 partitura' : l.items.length + ' partituras')))))) : h('div.empty', {}, h('h2', {}, 'Prepara un ensayo o un concierto'), h('p', {}, 'Una lista guarda las partituras en el orden en que las vas a tocar.')), barraNav('#/listas'));
}
function lista(id) {
  const l = lists.get(id); if (!l) return nav('#/listas'); const ul = h('ol.list'), play = btn('play', 'Tocar la lista', () => nav('#/tocarlista/' + id), '.primary');
  const fill = () => { play.disabled = !l.items.length; ul.replaceChildren(...l.items.map((sid, i) => { const s = songs.get(sid), mv = guard(async d => { l.items.splice(i, 1); l.items.splice(i + d, 0, sid); await saveList(l); fill(); }); return h('li', {}, h('a.item', { href: `#/tocarlista/${id}/${i}`, onclick: () => depth++ }, h('span.num', {}, i + 1), h('span.tt', {}, h('b', {}, s.title), h('small', {}, sub(s)))), i > 0 && ibtn('up', 'Subir ' + s.title, () => mv(-1)), i < l.items.length - 1 && ibtn('down', 'Bajar ' + s.title, () => mv(1)), ibtn('x', 'Quitar ' + s.title + ' de la lista', guard(async () => { l.items.splice(i, 1); await saveList(l); fill(); }))); })); if (!l.items.length) ul.append(h('li.none', {}, 'La lista está vacía.')); };
  const elegir = () => dialog('Añadir a la lista', c => { let w = ''; const u = h('div.menu.pick'), f = () => u.replaceChildren(...[...songs.values()].filter(s => norm(s.title + ' ' + s.composer).includes(norm(w))).sort((a, b) => cmp(a.title, b.title)).map(s => { const b = btn('plus', s.title, guard(async () => { l.items.push(s.id); await saveList(l); fill(); b.classList.add('on'); b.lastChild.textContent = s.title + ' (añadida)'; })); return b; })); f(); return [h('input', { type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar', oninput: e => { w = e.target.value; f(); } }), songs.size ? u : h('p', {}, 'Primero añade alguna partitura.'), h('div.row', {}, btn(null, 'Listo', () => c(), '.primary'))]; });
  app.append(h('header.top', {}, ibtn('back', 'Volver', back), h('h1', {}, l.name), ibtn('more', 'Opciones de la lista', () => menu(l.name, [['text', 'Cambiar nombre', guard(async () => { const n = await pedir('Cambiar nombre', 'Nombre', l.name); if (n) { l.name = n; await saveList(l); route(); } })], ['copy', 'Duplicar lista', guard(async () => { const n = { id: uid(), name: l.name + ' (copia)', items: [...l.items] }; await saveList(n); toast('Lista duplicada'); })], l.items.length && ['share', 'Enviar como PDF', () => exportar(l.items.map(i => songs.get(i)), l.name)], ['trash', 'Borrar lista', guard(async () => { if (await confirmar('Borrar lista', `¿Borrar la lista «${l.name}»? Las partituras no se borran.`, 'Borrar')) { await delList(id); back(); } })]]))), h('div.row.pad', {}, play, btn('plus', 'Añadir partituras', elegir)), ul); fill();
}
function letra(id) {
  const s = songs.get(id); if (!s || s.text == null) return location.replace('#/'); let t = s.transpose || 0, z = s.size || 46;
  const ta = h('textarea', { spellcheck: 'false', 'aria-label': 'Letra y acordes', value: s.text }), tv = h('output'), zv = h('output'), upd = () => { tv.textContent = t > 0 ? '+' + t : t; zv.textContent = Math.round(z / 46 * 100) + '%'; }; upd();
  const guardar = guard(async () => { const a = [s.text, s.transpose, s.size, s.pages]; Object.assign(s, { text: ta.value, transpose: t, size: z }); try { repaginate(s); s.thumb = await thumb(s); await saveSong(s); } catch (e) { [s.text, s.transpose, s.size, s.pages] = a; throw e; } toast('Guardado'); location.replace('#/tocar/' + id); });
  app.append(h('header.top', {}, ibtn('back', 'Volver', async () => { if ((ta.value === s.text && t === (s.transpose || 0) && z === (s.size || 46)) || await confirmar('Hay cambios sin guardar', '¿Salir sin guardar los cambios?', 'Salir sin guardar')) back(); }), h('h1', {}, s.title), btn(null, 'Guardar', guardar, '.primary')),
    h('div.ctl', {}, h('div', {}, 'Subir o bajar tono', h('div.row', {}, btn(null, '−', () => { t = Math.max(-11, t - 1); upd(); }), tv, btn(null, '+', () => { t = Math.min(11, t + 1); upd(); }))), h('div', {}, 'Tamaño de letra', h('div.row', {}, btn(null, '−', () => { z = Math.max(22, z - 4); upd(); }), zv, btn(null, '+', () => { z = Math.min(70, z + 4); upd(); })))), h('p.hint', {}, 'Escribe cada acorde entre corchetes delante de su sílaba, por ejemplo: [Do]Texto de la [Sol7]canción'), ta);
}
function ajustes() {
  const sw = (k, l, f) => h('label.sw', {}, h('span', {}, l), h('input', { type: 'checkbox', checked: cfg[k], onchange: guard(async e => { cfg[k] = e.target.checked; saveCfg(); await f?.(); }) })), esp = h('p');
  navigator.storage?.estimate?.().then(e => { esp.textContent = `Las partituras ocupan ${(e.usage / 1048576).toFixed(0)} MB.`; });
  app.append(h('header.top', {}, h('h1', {}, 'Ajustes')), h('main.set', {},
    installEv && h('section', {}, h('h2', {}, 'Instalar'), btn('down', 'Poner Atril en la pantalla de inicio', async () => { installEv.prompt(); await installEv.userChoice; installEv = null; route(); }, '.primary')),
    h('section', {}, h('h2', {}, 'Copia de seguridad'), h('p', {}, 'Las partituras solo están en este teléfono. Guarda una copia de vez en cuando, por ejemplo en Drive o en un correo.'), esp, h('div.row', {}, btn('down', 'Guardar copia', guard(async () => { if (!songs.size) return toast('Aún no hay partituras'); await guardarArchivo(await ocupado('Preparando copia…', backup), `Atril ${new Date().toISOString().slice(0, 10)}.zip`); }), '.primary'), btn('up', 'Recuperar copia', async () => importar(await pick())))),
    h('section', {}, h('h2', {}, 'Lectura'), sw('two', 'Dos páginas con el teléfono tumbado'), sw('night', 'Fondo oscuro'), sw('latin', 'Acordes en Do, Re, Mi (si no, C, D, E)', () => ocupado('Cambiando acordes…', async () => { for (const s of songs.values()) if (s.text != null) { repaginate(s); s.thumb = await thumb(s).catch(() => s.thumb); await saveSong(s); } }))),
    h('section', {}, h('h2', {}, 'Cómo se usa'), h('ul.help', {}, ['Toca el lado derecho para pasar página y el izquierdo para volver.', 'Toca el centro para esconder o mostrar los botones.', 'Separa dos dedos para acercar. Dos toques seguidos vuelven al tamaño normal.', 'Un pedal Bluetooth que funcione como teclado pasa las páginas.', 'La pantalla no se apaga mientras lees una partitura.'].map(t => h('li', {}, t)))),
    h('section', {}, h('h2', {}, 'Formatos'), h('p', {}, 'PDF, fotos (JPG, PNG, HEIC, WebP), MusicXML, MXL, ABC, ChordPro, texto, Word (.docx) y ZIP. Los de MuseScore, Sibelius, Finale o Guitar Pro hay que exportarlos antes como PDF.'))), barraNav('#/ajustes'));
}
async function compartido() {
  const c = await caches.open('compartidos'), files = []; for (const r of await c.keys()) { const x = await c.match(r); files.push(new File([await x.blob()], decodeURIComponent(x.headers.get('x-name')), { type: x.headers.get('content-type') || '' })); await c.delete(r); }
  history.replaceState(null, '', '#/'); route(); if (files.length) importar(files);
}
function route() {
  off?.(); off = null; app.replaceChildren(); const [, a = '', id, n] = location.hash.split('/'); scrollTo(0, 0); document.body.classList.toggle('full', a.startsWith('tocar'));
  const opts = { back, edit: datos, openPages: s => nav('#/paginas/' + s.id), openText: s => nav('#/letra/' + s.id), exportar };
  if (a === 'tocar') { const s = songs.get(id); if (!s?.pages.length) return location.replace('#/'); off = viewer(app, [s], { ...opts, at: pos[id] || 0, onpos: i => { pos[id] = i; } }); }
  else if (a === 'tocarlista') { const l = lists.get(id), ss = l?.items.map(i => songs.get(i)).filter(Boolean); if (!ss?.length) return location.replace('#/listas'); const k = id + '/' + (n || 0), at = pos[k] ?? ss.slice(0, +n || 0).reduce((t, s) => t + s.pages.length, 0); off = viewer(app, ss, { ...opts, title: l.name, at, onpos: i => { pos[k] = i; }, back: () => { delete pos[k]; back(); } }); }
  else if (a === 'paginas') { const s = songs.get(id); if (!s) return location.replace('#/'); off = pagesView(app, s, { back, addFiles: guard(async () => { const f = await pick(); if (!f.length) return; const r = await ocupado('Leyendo…', say => readAll(f, say)); const t = r.ok.filter(x => x.text != null && !x.pages.length); await problemas([...r.bad, ...t.map(x => [x.title, 'un texto no se puede añadir como página; añádelo como partitura nueva'])]); return r.ok.flatMap(x => x.pages); }) }); }
  else if (a === 'letra') letra(id); else if (a === 'listas') listas(); else if (a === 'lista') lista(id); else if (a === 'ajustes') ajustes(); else if (a === 'compartido') compartido(); else biblioteca();
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; if (location.hash === '#/ajustes') route(); });
addEventListener('hashchange', route);
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(e => console.warn(e));
loadAll().then(route, e => { console.error(e); app.append(h('div.empty', {}, h('h2', {}, 'No se pueden abrir las partituras'), h('p', {}, 'El navegador no deja guardar datos. Si estás en modo incógnito, abre Atril en una ventana normal.'))); });
