// Letra y acordes: ChordPro o texto normal, dibujado en páginas A4.
export const TW = 1240, TH = 1754;
const EN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], ES = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si'];
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, Do: 0, Re: 2, Mi: 4, Fa: 5, Sol: 7, La: 9, Si: 11 };
const ROOT = /^(Do|Re|Mi|Fa|Sol|La|Si|[A-G])([#b♯♭]?)/, REST = /^(?:maj|min|dim|aug|sus|add|m|M|[0-9#b♯♭+\-°ø()])*$/;
const root = (s, n, es) => s.replace(ROOT, (_, r, a) => (es ? ES : EN)[(BASE[r] + (/[#♯]/.test(a) ? 1 : a ? -1 : 0) + n + 120) % 12]);
export const chord = (c, n, es) => c.split('/').map(p => root(p, n, es)).join('/');
export const isChord = c => c.split('/').every((p, i) => { const m = p.match(ROOT); return m ? REST.test(p.slice(m[0].length)) : i > 0 && /^\d+$/.test(p); });
const EXTRA = /^(\||-|%|N\.?C\.?|x\d+|\(x?\d+\))$/i;
export function chordLine(l) {
  const t = l.trim().split(/\s+/).filter(Boolean), c = t.filter(x => !EXTRA.test(x));
  return c.length > 0 && c.every(isChord) && (c.length > 1 || !/^(Do|Re|Mi|Fa|Sol|La|Si|A)$/.test(c[0]) || /^\s/.test(l));
}
export function meta(text) {
  const m = {}; for (const [, k, v] of text.matchAll(/^\s*\{\s*(title|t|artist|subtitle|st|composer|key|tempo)\s*:\s*(.*?)\s*\}/gim)) m[k.toLowerCase()] ??= v;
  return { title: m.title || m.t, composer: m.composer || m.artist || m.subtitle || m.st, key: m.key, bpm: parseInt(m.tempo) || undefined };
}
function parse(text, n, es) {
  const out = []; let cho = false;
  for (const raw of text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n')) {
    const d = raw.match(/^\s*\{\s*([\w-]+)\s*:?\s*(.*?)\s*\}\s*$/);
    if (d) {
      const k = d[1].toLowerCase();
      if (k === 'title' || k === 't') out.push({ k: 'h1', s: d[2] });
      else if (['subtitle', 'st', 'artist', 'composer'].includes(k)) out.push({ k: 'h2', s: d[2] });
      else if (['comment', 'c', 'ci', 'cb', 'highlight'].includes(k)) out.push({ k: 'com', s: d[2] });
      else if (['soc', 'start_of_chorus'].includes(k)) { cho = true; out.push({ k: 'com', s: d[2] || 'Estribillo' }); }
      else if (['eoc', 'end_of_chorus'].includes(k)) cho = false;
      else if (['new_page', 'np'].includes(k)) out.push({ k: 'np' });
      continue;
    }
    if (/^\s*#/.test(raw) && /\{\s*(title|t)\s*:/i.test(text)) continue;
    if (/\[[^\]]+\]/.test(raw)) {
      const seg = []; let last = 0, cur = null, m; const re = /\[([^\]]+)\]/g;
      while ((m = re.exec(raw))) { const t = raw.slice(last, m.index); if (cur != null || t) seg.push([cur, t]); cur = isChord(m[1]) ? chord(m[1], n, es) : m[1]; last = re.lastIndex; }
      seg.push([cur, raw.slice(last)]); out.push({ k: 'ch', seg, cho });
    } else if (chordLine(raw)) {
      let res = ''; // cada acorde conserva su columna
      for (const m of raw.matchAll(/\S+/g)) { res = res.length ? (res + ' ').padEnd(m.index) : ' '.repeat(m.index); res += EXTRA.test(m[0]) ? m[0] : chord(m[0], n, es); }
      out.push({ k: 'cl', s: res });
    } else out.push({ k: 'tx', s: raw, cho });
  }
  return out;
}
export function layoutText(text, { size = 34, transpose = 0, latin = false } = {}) {
  const lines = parse(text, transpose, latin), mono = lines.some(l => l.k === 'cl');
  const ctx = document.createElement('canvas').getContext('2d');
  const fam = mono ? '"Courier New",monospace' : 'system-ui,Roboto,Arial,sans-serif', M = 90, W = TW - 2 * M;
  const f = { tx: `${size}px ${fam}`, cl: `bold ${size}px ${fam}`, ch: `bold ${size * .92}px system-ui,Roboto,Arial,sans-serif`, h1: `bold ${size * 1.5}px Georgia,serif`, h2: `${size}px Georgia,serif`, com: `italic ${size * .92}px Georgia,serif` };
  const w = (s, k) => { ctx.font = f[k]; return ctx.measureText(s).width; };
  const pages = [[]]; let y = M;
  const need = hh => { if (y + hh > TH - M && pages.at(-1).length) { pages.push([]); y = M; } };
  const put = (x, yy, s, k) => pages.at(-1).push([x, yy, s, f[k], k]);
  const wrap = (s, k) => {
    const r = []; let cur = '';
    for (const word of s.split(/(?<= )/)) {
      if (cur && w(cur + word.trimEnd(), k) > W) { r.push(cur); cur = ''; }
      cur += word; while (w(cur, k) > W && cur.length > 1) { let n = cur.length; while (n > 1 && w(cur.slice(0, n), k) > W) n--; r.push(cur.slice(0, n)); cur = cur.slice(n); }
    }
    r.push(cur); return r;
  };
  for (const l of lines) {
    if (l.k === 'np') { pages.push([]); y = M; continue; }
    if (l.k === 'ch') {
      const ind = l.cho ? 40 : 0, rows = [[]]; let x = ind;
      for (const [c, t] of l.seg) (t.match(/\S*\s*/g).filter(Boolean).length ? t.match(/\S*\s*/g).filter(Boolean) : ['']).forEach((word, i) => {
        const cw = i === 0 && c ? w(c + ' ', 'ch') : 0, ww = Math.max(cw, w(word, 'tx'));
        if (x + ww > W && x > ind) { rows.push([]); x = ind; }
        rows.at(-1).push([x, i === 0 ? c : null, word]); x += ww;
      });
      for (const r of rows) { need(size * 2.5); for (const [xx, c, t] of r) { if (c) put(M + xx, y + size, c, 'ch'); if (t.trim()) put(M + xx, y + size * 2.1, t, 'tx'); } y += size * 2.5; }
      continue;
    }
    const lh = (l.k === 'h1' ? 2.1 : 1.35) * size;
    for (const s of wrap(l.s, l.k)) { need(lh); if (s.trim()) put(M + (l.cho ? 40 : 0), y + lh * .8, s, l.k); y += lh; }
  }
  return pages;
}
export function drawText(ctx, items) {
  ctx.textBaseline = 'alphabetic';
  for (const [x, y, s, font, k] of items || []) { ctx.font = font; ctx.fillStyle = k === 'ch' || k === 'cl' ? '#a3171f' : k === 'com' || k === 'h2' ? '#444' : '#111'; ctx.fillText(s, x, y); }
}
