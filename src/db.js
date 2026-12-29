import { openDB } from 'idb';
const dbp = openDB('atril', 1, { upgrade(d) { for (const s of ['songs', 'files', 'lists']) d.createObjectStore(s, { keyPath: 'id' }); } });
export const songs = new Map(), lists = new Map();
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
export async function loadAll() {
  const d = await dbp;
  (await d.getAll('songs')).forEach(s => songs.set(s.id, s));
  (await d.getAll('lists')).forEach(s => lists.set(s.id, s));
}
export async function saveSong(s) { songs.set(s.id, s); await (await dbp).put('songs', s); }
export async function saveList(l) { lists.set(l.id, l); await (await dbp).put('lists', l); }
export async function delList(id) { lists.delete(id); await (await dbp).delete('lists', id); }
export async function putFile(buf, type, id = uid()) { await (await dbp).put('files', { id, buf, type }); return id; }
export async function getFile(id) { return (await dbp).get('files', id); }
export async function delSong(id) {
  songs.delete(id); await (await dbp).delete('songs', id);
  for (const l of lists.values()) if (l.items.includes(id)) { l.items = l.items.filter(x => x !== id); await saveList(l); }
  await cleanFiles();
}
export async function cleanFiles() {
  const used = new Set(); for (const s of songs.values()) s.pages.forEach(p => p.file && used.add(p.file));
  const d = await dbp; for (const k of await d.getAllKeys('files')) if (!used.has(k)) await d.delete('files', k);
}
const DEF = { mode: 'page', two: true, night: false, latin: true, speed: 30 };
export const cfg = (() => { try { return { ...DEF, ...JSON.parse(localStorage.atril || '{}') }; } catch { return { ...DEF }; } })();
export const saveCfg = () => { try { localStorage.atril = JSON.stringify(cfg); } catch {} };
