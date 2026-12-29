// Todo el contenido del usuario entra como texto (nunca como HTML).
export function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'); const e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v; else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e;
}
const P = {
  back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', note: 'M9 18V5l11-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0zM20 16a3 3 0 11-6 0 3 3 0 016 0z',
  list: 'M4 6h11M4 12h11M4 18h7M19 9v9M19 18a2 2 0 11-4 0 2 2 0 014 0zM19 9l3 1.5', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.5v-5M8 19.500v-5',
  star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z', pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  view: 'M3 5h8v14H3zM13 5h8v14h-8z', metro: 'M8 3h8l4 18H4zM12 15l6-9M5.500 15h13', more: 'M5 11v2M12 11v2M19 11v2M4 12h2M11 12h2M18 12h2', x: 'M6 6l12 12M18 6L6 18',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6',
  undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 010 12', erase: 'M8 20h12M5 14l9-9 6 6-9 9H8zM10 9l6 6', text: 'M5 6V4h14v2M12 4v16M9 20h6', mark: 'M5 20h14M8 16l-1-4 8-8 4 4-8 8z',
  camera: 'M3 8h4l2-3h6l2 3h4v11H3zM16 13a4 4 0 11-8 0 4 4 0 018 0z', file: 'M6 3h8l5 5v13H6zM14 3v5h5', play: 'M7 4l13 8-13 8z', rot: 'M19 12a7 7 0 11-2-5M19 3v5h-5', crop: 'M7 2v15h15M2 7h15v15', copy: 'M8 8h12v12H8zM4 16V4h12', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14', share: 'M12 15V3M8 7l4-4 4 4M5 12v9h14v-9'
};
export function icon(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ic');
  const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[n]); s.append(p); return s;
}
export const btn = (ic, label, onclick, cls = '') => h('button' + cls, { type: 'button', onclick }, ic && icon(ic), h('span', {}, label));
export const ibtn = (ic, label, onclick, cls = '') => h('button.ib' + cls, { type: 'button', onclick, 'aria-label': label, title: label }, icon(ic));

export function toast(msg, ms = 4000) { document.querySelector('.toast')?.remove(); const t = h('div.toast', { role: 'status' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms); }
// build(close) devuelve el contenido; la promesa se resuelve al cerrar.
export function dialog(title, build) {
  return new Promise(res => {
    let val; const d = h('dialog', { 'aria-label': title });
    const close = v => { val = v; d.close(); };
    d.append(h('div.dh', {}, h('h2', {}, title), ibtn('x', 'Cerrar', () => close())), h('div.db', {}, build(close)));
    d.addEventListener('close', () => { d.remove(); res(val); });
    d.addEventListener('click', e => { if (e.target === d) close(); });
    document.body.append(d); d.showModal();
  });
}
export const confirmar = (title, msg, yes) => dialog(title, c => [h('p', {}, msg), h('div.row', {}, btn(null, 'Cancelar', () => c(false)), btn(null, yes, () => c(true), '.danger'))]);
export const menu = (title, items) => dialog(title, c => h('div.menu', {}, items.filter(Boolean).map(([ic, l, f]) => btn(ic, l, () => { c(); setTimeout(f); }))));
export const pedir = (title, label, value = '', ok = 'Guardar') => dialog(title, c => {
  const i = h('input', { value, 'aria-label': label, placeholder: label, enterkeyhint: 'done' });
  return h('form', { onsubmit: e => { e.preventDefault(); c(i.value.trim()); } }, i, h('div.row', {}, h('button.primary', {}, ok)));
});
export async function ocupado(msg, fn) {
  const m = h('p', {}, msg), o = h('div.busy', { role: 'alert' }, h('div.spin'), m); document.body.append(o);
  try { return await fn(t => { m.textContent = t; }); } finally { o.remove(); }
}
export function guardarArchivo(blob, name) {
  const f = new File([blob], name, { type: blob.type });
  const bajar = () => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
  // Compartir exige un toque reciente, por eso se pregunta cuando el archivo ya está listo.
  if (!navigator.canShare?.({ files: [f] })) return bajar();
  return menu('Listo: ' + name, [['share', 'Enviar o compartir', () => navigator.share({ files: [f], title: name }).catch(e => { if (e.name !== 'AbortError') bajar(); })], ['down', 'Guardar en el teléfono', bajar]]);
}
