import { saveSong, cfg, saveCfg } from './db.js';
import { h, btn, ibtn, icon, dialog, menu, pedir, toast } from './ui.js';
import { renderPage, drawAnn, aspect, toPage, toView, unit } from './render.js';
import { metro, start, stop } from './metro.js';
const COL = [['#111111', 'Negro'], ['#c4161c', 'Rojo'], ['#1450c8', 'Azul'], ['#0b7a3b', 'Verde'], ['#f5b800', 'Amarillo']];
const SIM = ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz', 'cresc.', 'dim.', 'rit.', '♯', '♭', '♮', '1', '2', '3', '4', '5', 'calderon', '✓', '✗', '×2', '>', 'V', ','];
/** songs: partituras en orden. Devuelve una función que lo desmonta todo. */
export function viewer(root, songs, { at = 0, title, back, onpos, edit, openPages, openText, exportar }) {
  const P = songs.flatMap((s, k) => s.pages.map((p, n) => ({ s, p, k, n }))); let i = Math.min(at, P.length - 1), half = false, editing = false, bars = true, dead = false, gen = 0;
  const ac = new AbortController(), sig = { signal: ac.signal }, cache = new Map(), undo = [];
  const stage = h('div.stage'), wrap = h('div.wrap'), beat = h('div.beat', { hidden: true }), tTitle = h('strong'), tPos = h('span');
  let tool = 'pen', color = '#c4161c', stamp = 'f', thick = 1, live = null, z = 1, px = 0, py = 0, lock = null, auto = 0;
  const top = h('header.vtop', {}, ibtn('back', 'Volver', () => back()), h('div.vt', {}, tTitle, tPos));
  const bottom = h('nav.vbot', {}, btn('pen', 'Anotar', () => setEdit(true)), btn('view', 'Vista', vista), btn('metro', 'Ritmo', ritmo), btn('more', 'Más', mas));
  const tools = h('div.tools', { hidden: true }); stage.append(wrap); root.append(h('div.viewer', {}, stage, top, bottom, tools, beat)); const V = root.lastChild;
  const scroll = () => cfg.mode === 'scroll' && !editing;
  const two = () => !editing && cfg.mode === 'page' && cfg.two && stage.clientWidth > stage.clientHeight * 1.15 && P.length > 1 && aspect(P[i].p) < 1.05;
  const step = () => two() ? 2 : 1, dpr = () => Math.min(2.5, Math.max(1.5, devicePixelRatio || 1));
  function get(o, w, hh) {
    const k = [o.p.id, o.s.rev, w | 0, hh | 0].join(); if (cache.has(k)) { const v = cache.get(k); cache.delete(k); cache.set(k, v); return v; }
    const r = Math.min(dpr(), 3000 / Math.max(w, hh)), v = renderPage(o.s, o.p, w * r, hh * r); cache.set(k, v); v.catch(() => cache.delete(k)); if (cache.size > 7) cache.delete(cache.keys().next().value); return v;
  }
  function slot(o, w, hh) {
    const ov = h('canvas.ov'), e = h('div.slot', { style: `width:${w}px;height:${hh}px` }, h('div.spin'), ov); const r = dpr(); ov.width = w * r; ov.height = hh * r; e.o = o; e.ov = ov; paint(e);
    e.load = () => get(o, w, hh).then(cv => { if (dead) return; const c = h('canvas.pg'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); e.firstChild.replaceWith(c); }, x => { if (!dead) e.firstChild.replaceWith(h('p.err', {}, 'No se puede mostrar esta página. ' + (x.message || ''))); });
    return e;
  }
  const paint = e => { const c = e.ov.getContext('2d'); c.clearRect(0, 0, e.ov.width, e.ov.height); drawAnn(c, e.o.p, e.ov.width, e.ov.height, live); };
  const fit = (o, W, H) => { const a = aspect(o.p), w = Math.min(W, H * a); return [w, w / a]; };
  const area = () => { const eb = editing ? tools.offsetHeight : 0, et = editing ? top.offsetHeight : 0; return [stage.clientWidth, stage.clientHeight - eb - et, et]; };
  let io;
  function draw() {
    if (dead) return; gen++; io?.disconnect(); wrap.replaceChildren(); V.classList.toggle('night', cfg.night); V.classList.toggle('scroll', scroll()); const [W, H, off] = area(); wrap.style.paddingTop = off + 'px'; if (!P.length) return;
    if (scroll()) {
      z = 1; px = py = 0; move(); io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !e.target.done) { e.target.done = true; e.target.load(); } }), { root: stage, rootMargin: '800px' });
      P.forEach((o, n) => { if (o.n === 0 && songs.length > 1) wrap.append(h('div.sep', {}, o.s.title)); const e = slot(o, W, W / aspect(o.p)); e.i = n; wrap.append(e); io.observe(e); });
      const t = wrap.querySelectorAll('.slot')[i]; stage.scrollTop = i ? t.offsetTop : 0;
    } else {
      stage.scrollTop = 0; const st = step(), show = P.slice(i, i + st), row = h('div.pair', { style: `height:${H}px` });
      show.forEach(o => { const e = slot(o, ...fit(o, W / st - (st > 1 ? 4 : 0), H)); row.append(e); e.load(); });
      if (half && P[i + 1]) { const n = slot(P[i + 1], ...fit(P[i + 1], W, H)); n.load(); wrap.append(row, h('div.half', { style: `height:${H}px` }, n)); } else wrap.append(row);
      const g = gen; setTimeout(() => { if (g !== gen || dead) return; for (const o of [...P.slice(i + st, i + 2 * st), ...P.slice(Math.max(0, i - st), i)]) get(o, ...fit(o, W / st - (st > 1 ? 4 : 0), H)).catch(() => {}); }, 250);
    }
    info();
  }
  function info() { const o = P[i]; tTitle.textContent = o.s.title; tPos.textContent = `${title ? title + ' · ' + (o.k + 1) + ' de ' + songs.length + ' · ' : ''}página ${o.n + 1} de ${o.s.pages.length}`; onpos?.(i); if (!metro.on) { metro.bpm = o.s.bpm || 90; metro.beats = o.s.beats || 4; } }
  function go(d) {
    if (scroll()) return stage.scrollBy({ top: d * stage.clientHeight * .85, behavior: 'smooth' });
    const s = step(), h2 = cfg.mode === 'half' && !editing;
    if (d > 0) { if (i + s >= P.length) return toast(songs.length > 1 ? 'Fin de la lista' : 'Última página', 1500); if (h2 && !half) half = true; else { half = false; i += s; } }
    else if (half) half = false; else if (i === 0) return toast('Primera página', 1500); else i = Math.max(0, i - s);
    zoom0(); undo.length = 0; draw(); if (editing) barra();
  }
  // Zoom y desplazamiento
  const move = () => { wrap.style.transform = z === 1 ? '' : `translate(${px}px,${py}px) scale(${z})`; };
  const zoom0 = () => { z = 1; px = py = 0; move(); };
  const limit = () => { const W = stage.clientWidth, H = stage.clientHeight; px = Math.min(0, Math.max(W - W * z, px)); py = Math.min(0, Math.max(H - H * z, py)); };
  const pts = new Map(); let g0 = null, down = null, tap = null;
  const onSlot = (x, y) => { const e = wrap.querySelector('.slot'); if (!e) return null; const r = e.getBoundingClientRect(), u = (x - r.left) / r.width, v = (y - r.top) / r.height; return { e, u, v, in: u >= 0 && u <= 1 && v >= 0 && v <= 1 }; };
  stage.addEventListener('pointerdown', e => {
    if (e.button > 0) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (!scroll()) try { stage.setPointerCapture(e.pointerId); } catch {}
    if (pts.size === 2 && !scroll()) { live = null; down = null; const s = wrap.querySelector('.slot'); if (s) paint(s); const [a, b] = [...pts.values()]; g0 = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z, px, py }; return; }
    if (pts.size > 1) return; down = { x: e.clientX, y: e.clientY, t: Date.now(), px, py }; if (editing) drawStart(e);
  }, sig);
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (g0 && pts.size === 2) { const [a, b] = [...pts.values()], x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; z = Math.min(5, Math.max(1, g0.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / g0.d)); px = x - (g0.x - g0.px) * z / g0.z; py = y - (g0.y - g0.py) * z / g0.z; limit(); move(); return; }
    if (!down) return; if (editing) return drawMove(e); if (z > 1) { px = down.px + e.clientX - down.x; py = down.py + e.clientY - down.y; limit(); move(); }
  }, sig);
  const up = e => {
    if (!pts.delete(e.pointerId)) return; if (g0) { if (!pts.size) { g0 = null; if (z < 1.05) zoom0(); } return; } if (!down) return; const d = down, dx = e.clientX - d.x, dy = e.clientY - d.y; down = null;
    if (e.type === 'pointercancel') { live = null; return; } if (editing) return drawEnd(e);
    if (Math.hypot(dx, dy) < 14 && Date.now() - d.t < 600) {
      const x = e.clientX / innerWidth; if (z > 1) { if (tap && Date.now() - tap < 350) { zoom0(); tap = null; } else tap = Date.now(); return; }
      if (x > .62) go(1); else if (x < .33) go(-1); else setBars(!bars);
    } else if (z === 1 && !scroll() && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };
  stage.addEventListener('pointerup', up, sig); stage.addEventListener('pointercancel', up, sig);
  stage.addEventListener('scroll', () => { if (!scroll()) return; const y = stage.scrollTop + stage.clientHeight * .3; let n = i; for (const s of wrap.querySelectorAll('.slot')) if (s.offsetTop <= y) n = s.i; if (n !== i) { i = n; info(); } }, { ...sig, passive: true });
  function setBars(v) { bars = v; V.classList.toggle('nobars', !v); }
  // Anotar
  const page = () => P[i].p, snap = () => { undo.push([page(), JSON.stringify(page().ann || [])]); if (undo.length > 40) undo.shift(); };
  const save = () => saveSong(P[i].s).catch(() => toast('No se ha podido guardar: el teléfono no tiene espacio.')), re = () => { const s = wrap.querySelector('.slot'); if (s) paint(s); };
  function drawStart(e) {
    const q = onSlot(e.clientX, e.clientY); if (!q?.in) { down = null; return; } const [x, y] = toPage(page(), q.u, q.v);
    if (tool === 'pen' || tool === 'mark') live = { t: 'pen', c: color, hl: tool === 'mark', w: (tool === 'mark' ? .016 : .0028) * thick, p: [x, y] };
    else if (tool === 'erase') { snap(); down.er = 0; erase(q); }
  }
  function drawMove(e) {
    for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const q = onSlot(c.clientX, c.clientY); if (!q) return; if (live) { const [x, y] = toPage(page(), q.u, q.v), n = live.p; if (Math.hypot(x - n.at(-2), y - n.at(-1)) > .0008) n.push(+x.toFixed(5), +y.toFixed(5)); } else if (tool === 'erase') erase(q); }
    if (live) re();
  }
  async function drawEnd(e) {
    if (live) { snap(); page().ann = [...(page().ann || []), live]; live = null; re(); return save(); }
    if (tool === 'erase') { re(); return save(); }
    const q = onSlot(e.clientX, e.clientY); if (!q?.in) return; const pg = page(), [x, y] = toPage(pg, q.u, q.v); let a;
    if (tool === 'sim') a = { t: 'text', x, y, s: .032 * thick, c: color, str: stamp, it: /^[a-z.]+$/.test(stamp) };
    else { const s = await pedir('Escribir en la partitura', 'Texto', '', 'Poner'); if (!s) return; a = { t: 'text', x, y, s: .027 * thick, c: color, str: s }; }
    if (pg !== page()) return; snap(); pg.ann = [...(pg.ann || []), a]; re(); save();
  }
  function erase(q) {
    const p = page(), r = q.e.getBoundingClientRect(), W = r.width, H = r.height, U = unit(p, W, H), X = q.u * W, Y = q.v * H, n = p.ann?.length || 0;
    p.ann = (p.ann || []).filter(a => {
      if (a.t === 'pen') { let b = null; for (let k = 0; k < a.p.length; k += 2) { const [u, v] = toView(p, a.p[k], a.p[k + 1]), c = [u * W, v * H]; b ??= c; const dx = c[0] - b[0], dy = c[1] - b[1], t = Math.max(0, Math.min(1, ((X - b[0]) * dx + (Y - b[1]) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(X - b[0] - t * dx, Y - b[1] - t * dy) < 14 + a.w * U / 2) return false; b = c; } return true; }
      const [u, v] = toView(p, a.x, a.y), w = a.s * U * (a.str === 'calderon' ? 1 : a.str.length * .55), dx = X - u * W; return !(Math.abs(Y - v * H) < a.s * U * .7 + 8 && (a.it || a.str === 'calderon' ? Math.abs(dx) < w / 2 + 10 : dx > -10 && dx < w + 10));
    }); if (p.ann.length !== n) re();
  }
  function barra() {
    const T = (id, ic, l) => btn(ic, l, () => { tool = id; if (id === 'mark') color = '#f5b800'; else if (color === '#f5b800') color = '#c4161c'; barra(); if (id === 'sim') simbolos(); }, tool === id ? '.on' : '');
    tools.replaceChildren(
      h('div.tr', {}, COL.map(([c, l]) => h('button.col' + (c === color ? '.on' : ''), { type: 'button', style: `--c:${c}`, 'aria-label': l, 'aria-pressed': String(c === color), onclick: () => { color = c; barra(); } })),
        h('button.gr', { type: 'button', onclick: () => { thick = thick >= 2.2 ? .7 : thick * 1.5; barra(); } }, 'Tamaño ' + (thick < .8 ? 1 : thick < 1.1 ? 2 : thick < 1.6 ? 3 : 4))),
      h('div.tr', {}, T('pen', 'pen', 'Lápiz'), T('mark', 'mark', 'Marcar'), T('sim', 'note', 'Símbolo'), T('text', 'text', 'Texto'), T('erase', 'erase', 'Goma')),
      h('div.tr', {}, ibtn('left', 'Página anterior', () => go(-1)), btn('undo', 'Deshacer', () => { const u = undo.pop(); if (!u) return toast('Nada que deshacer', 1500); u[0].ann = JSON.parse(u[1]); re(); save(); }), btn(null, 'Terminar', () => setEdit(false), '.primary'), ibtn('right', 'Página siguiente', () => go(1))));
  }
  const simbolos = () => dialog('Elige un símbolo', c => [h('div.sims', {}, SIM.map(s => h('button', { type: 'button', 'aria-label': s === 'calderon' ? 'Calderón' : s, onclick: () => { stamp = s; c(); toast('Toca la partitura donde lo quieras', 2500); } }, s === 'calderon' ? 'Calderón' : s)))]);
  function setEdit(v) { editing = v; half = false; undo.length = 0; setAuto(0); setBars(true); tools.hidden = !v; bottom.hidden = v; if (v) barra(); V.classList.toggle('editing', v); zoom0(); draw(); }
  // Menús
  function vista() {
    const set = m => { cfg.mode = m; saveCfg(); half = false; setAuto(0); draw(); };
    const M = (m, l) => [cfg.mode === m ? 'star' : 'view', l + (cfg.mode === m ? ' (puesta)' : ''), () => set(m)];
    menu('Cómo ver la partitura', [M('page', 'Página entera'), M('half', 'Pasar media página'), M('scroll', 'Seguida, a todo el ancho'),
      ['down', auto ? 'Parar avance automático' : 'Avance automático', avance], ['view', cfg.two ? 'Tumbado: ver una página' : 'Tumbado: ver dos páginas', () => { cfg.two = !cfg.two; saveCfg(); draw(); }], ['star', cfg.night ? 'Fondo claro' : 'Fondo oscuro', () => { cfg.night = !cfg.night; saveCfg(); draw(); }]]);
  }
  let raf, acc = 0, lastT;
  function setAuto(v) { auto = v; cancelAnimationFrame(raf); V.classList.toggle('auto', !!v); if (v) { lastT = 0; acc = stage.scrollTop; raf = requestAnimationFrame(tick); } }
  function tick(t) { if (!auto || dead) return; if (lastT) { if (Math.abs(stage.scrollTop - acc) > 3) acc = stage.scrollTop; acc += cfg.speed * Math.min(.1, (t - lastT) / 1000); stage.scrollTop = acc; if (stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 1) { setAuto(0); return toast('Fin'); } } lastT = t; raf = requestAnimationFrame(tick); }
  function avance() {
    if (auto) return setAuto(0); if (cfg.mode !== 'scroll') { cfg.mode = 'scroll'; saveCfg(); draw(); }
    dialog('Avance automático', c => { const r = h('input', { type: 'range', min: 5, max: 120, value: cfg.speed, 'aria-label': 'Velocidad', oninput: e => { cfg.speed = +e.target.value; saveCfg(); } }); return [h('div.lr', {}, h('span', {}, 'Despacio'), h('span', {}, 'Deprisa')), r, h('div.row', {}, btn('play', 'Empezar', () => { c(); setAuto(1); setBars(false); }, '.primary'))]; });
  }
  function ritmo() {
    const s = P[i].s, keep = () => { s.bpm = metro.bpm; s.beats = metro.beats; saveSong(s); }; let taps = [];
    dialog('Metrónomo', () => {
      const n = h('output.bpm'), sl = h('input', { type: 'range', min: 30, max: 240, 'aria-label': 'Pulsaciones por minuto', oninput: e => set(+e.target.value) }), b = btn('play', '', () => { metro.on ? stop() : start(); upd(); }, '.primary');
      const upd = () => { n.textContent = metro.bpm; sl.value = metro.bpm; b.lastChild.textContent = metro.on ? 'Parar' : 'Empezar'; }, set = v => { metro.bpm = Math.min(240, Math.max(30, Math.round(v))); upd(); keep(); };
      const sel = h('select', { 'aria-label': 'Tiempos por compás', onchange: e => { metro.beats = +e.target.value; keep(); } }, [1, 2, 3, 4, 5, 6, 7, 9, 12].map(k => h('option', { value: k }, k === 1 ? 'Sin acento' : k + ' tiempos'))); sel.value = metro.beats; upd();
      return [h('div.row.mid', {}, btn(null, '−', () => set(metro.bpm - 1)), n, btn(null, '+', () => set(metro.bpm + 1))), sl, sel, h('div.row', {}, btn(null, 'Marcar a toques', () => { const t = performance.now(); taps = taps.filter(x => t - x < 3000); taps.push(t); if (taps.length > 1) set(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1))); }), b)];
    });
  }
  function mas() {
    const s = P[i].s, isText = s.text != null;
    menu(s.title, [['gear', 'Título y datos', () => edit(s, info)], ['copy', 'Páginas: ordenar, girar, recortar', () => openPages(s)], isText && ['text', 'Cambiar letra, acordes y tono', () => openText(s)], ['share', 'Enviar como PDF', () => exportar([s], s.title)]]);
  }
  metro.cb = b => { beat.hidden = b < 0; if (b < 0) return; beat.textContent = b + 1; beat.className = 'beat' + (b === 0 ? ' one' : ''); beat.animate([{ opacity: 1 }, { opacity: .35 }], 250); };
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { if (e.target.tagName === 'BUTTON' && /^( |Enter)$/.test(e.key)) return; e.preventDefault(); if (!e.repeat) go(1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); if (!e.repeat) go(-1); } else if (e.key === 'Escape') editing ? setEdit(false) : back();
  }, sig);
  let rt; const ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { zoom0(); draw(); }, 120); }); ro.observe(stage);
  const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); if (dead) lock?.release(); } catch {} }; wake(); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }, sig);
  return () => { dead = true; ac.abort(); ro.disconnect(); io?.disconnect(); cancelAnimationFrame(raf); lock?.release(); stop(); metro.cb = null; cache.clear(); V.remove(); };
}
