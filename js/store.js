// Armazenamento local (IndexedDB) com cópia em memória.
// Todos os registros ficam numa única "tabela" com: id, kind, createdAt, updatedAt e, quando apagados, deleted:true.
// Registros apagados viram "lápides" para que a exclusão também seja sincronizada com a nuvem.
import { uid } from './util.js';

const DB_NAME = 'diariofit';
const STORE = 'records';
const BLOBS = 'blobs'; // imagens das fotos (ficam fora dos registros para não pesar a sincronização)
let db;
const cache = new Map();
const listeners = new Set();

function req(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

export async function initStore() {
  db = await new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 2);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: 'id' });
      if (!d.objectStoreNames.contains(BLOBS)) d.createObjectStore(BLOBS, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => console.warn('Banco de dados aguardando outra aba do app fechar');
  });
  db.onversionchange = () => { db.close(); location.reload(); };
  const all = await req(db.transaction(STORE).objectStore(STORE).getAll());
  all.forEach(r => cache.set(r.id, r));
  // Pede ao navegador para não apagar os dados automaticamente
  try { await navigator.storage?.persist?.(); } catch { }
}

function persist(recs) {
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    const os = tx.objectStore(STORE);
    recs.forEach(r => os.put(r));
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export function get(id) { const r = cache.get(id); return r && !r.deleted ? r : null; }

export function query(kind, pred) {
  const out = [];
  for (const r of cache.values()) if (r.kind === kind && !r.deleted && (!pred || pred(r))) out.push(r);
  return out;
}

export async function save(rec) {
  const now = Date.now();
  const old = rec.id ? cache.get(rec.id) : null;
  const r = { ...rec, id: rec.id || uid(), createdAt: rec.createdAt || old?.createdAt || now, updatedAt: Math.max(now, (old?.updatedAt || 0) + 1) };
  delete r.deleted;
  cache.set(r.id, r);
  await persist([r]);
  emit('local');
  return r;
}

export async function saveMany(recs) {
  const now = Date.now();
  const out = recs.map(rec => {
    const r = { ...rec, id: rec.id || uid(), createdAt: rec.createdAt || now, updatedAt: now };
    delete r.deleted; cache.set(r.id, r); return r;
  });
  await persist(out);
  emit('local');
  return out;
}

export async function remove(id) {
  const r = cache.get(id);
  if (!r || r.deleted) return;
  const t = { id, kind: r.kind, deleted: true, createdAt: r.createdAt, updatedAt: Math.max(Date.now(), (r.updatedAt || 0) + 1) };
  cache.set(id, t);
  await persist([t]);
  emit('local');
  return r; // devolve o registro apagado (permite "desfazer")
}

/** Todos os registros, inclusive apagados (para sincronização/backup). */
export function allRaw() { return [...cache.values()]; }

/** Junta registros vindos da nuvem ou de um backup: vence a versão alterada por último. */
export async function mergeRecords(records) {
  const changed = [];
  for (const r of records) {
    if (!r || !r.id || !r.kind) continue;
    const l = cache.get(r.id);
    if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { cache.set(r.id, r); changed.push(r); }
  }
  if (changed.length) { await persist(changed); emit('remote'); }
  return changed.length;
}

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(src) { listeners.forEach(fn => { try { fn(src); } catch (e) { console.error(e); } }); }
/** Avisa as telas que algo mudou sem passar por save() (ex.: imagem baixada da nuvem). */
export function notify(src = 'remote') { emit(src); }

// ---------- Imagens (fotos): { id, full: Blob, thumb: Blob } — só neste aparelho ----------
function blobTx(mode) { return db.transaction(BLOBS, mode).objectStore(BLOBS); }
export const putBlob = rec => req(blobTx('readwrite').put(rec));
export const getBlob = id => req(blobTx('readonly').get(id));
export const deleteBlob = id => req(blobTx('readwrite').delete(id));
export const blobIds = () => req(blobTx('readonly').getAllKeys());

// ---------- Perfil / configurações (registro único sincronizado) ----------
export function getProfile() { return get('profile') || { id: 'profile', kind: 'profile' }; }
export function saveProfile(p) { return save({ ...getProfile(), ...p, id: 'profile', kind: 'profile' }); }
