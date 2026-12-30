// Sincronização com o Google Drive do usuário.
// Os dados ficam num arquivo dentro da pasta oculta do app no Drive ("appDataFolder"):
// não aparece no meio dos seus arquivos e o app não tem acesso a nenhum outro arquivo do Drive.
import * as store from './store.js';
import { CONFIG } from './config.js';
import { uid } from './util.js';
import { makeThumb } from './image.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const FILE_NAME = 'diariofit-dados.json';
const PHOTO_PREFIX = 'foto-'; // cada foto vira um arquivo "foto-<id>.jpg" na mesma pasta privada
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const LS = { token: 'df.gtoken', connected: 'df.gconnected', fileId: 'df.gfileId', last: 'df.lastSync', dirty: 'df.dirty', state: 'df.oauthState', ret: 'df.oauthReturn', client: 'df.gclient', wifi: 'df.photosWifi' };

/** Fotos só no Wi-Fi (opcional): no celular, evita gastar o plano de dados. */
export const photosWifiOnly = () => localStorage.getItem(LS.wifi) === '1';
export const setPhotosWifiOnly = on => { on ? localStorage.setItem(LS.wifi, '1') : localStorage.removeItem(LS.wifi); };
const onCellular = () => navigator.connection?.type === 'cellular';

let status = 'off'; // off | ok | syncing | pending | login | offline | error
let statusMsg = '';
const listeners = new Set();
let running = null;

export const getClientId = () => localStorage.getItem(LS.client) || CONFIG.GOOGLE_CLIENT_ID || '';
export const setClientId = id => { id ? localStorage.setItem(LS.client, id.trim()) : localStorage.removeItem(LS.client); };
export const isConfigured = () => !!getClientId();
export const isConnected = () => localStorage.getItem(LS.connected) === '1';
export const lastSync = () => Number(localStorage.getItem(LS.last)) || null;
export const getStatus = () => ({ status, msg: statusMsg });
export function onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function setStatus(s, msg = '') { status = s; statusMsg = msg; listeners.forEach(fn => fn(status, msg)); }

function redirectUri() { return location.origin + location.pathname.replace(/index\.html$/, ''); }

function validToken() {
  try {
    const t = JSON.parse(localStorage.getItem(LS.token) || 'null');
    return t && t.exp > Date.now() ? t.token : null;
  } catch { return null; }
}

/** Abre a tela de login do Google (a página volta para o app sozinha depois). */
export function connect() {
  const clientId = getClientId();
  if (!clientId) throw new Error('Informe o ID do cliente Google em Ajustes.');
  const state = uid();
  localStorage.setItem(LS.state, state);
  localStorage.setItem(LS.ret, location.hash || '#/hoje');
  const p = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, include_granted_scopes: 'true', state });
  location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + p.toString();
}

/** Na volta do login, lê o token que o Google colocou no endereço. Chamar antes de iniciar o roteador. */
export function handleRedirect() {
  const h = location.hash;
  if (!/(^#|&)(access_token|error)=/.test(h)) return null;
  const p = new URLSearchParams(h.slice(1));
  const ret = localStorage.getItem(LS.ret) || '#/ajustes';
  const okState = p.get('state') && p.get('state') === localStorage.getItem(LS.state);
  localStorage.removeItem(LS.state);
  history.replaceState(null, '', location.pathname + ret);
  if (p.get('error')) return { ok: false, msg: p.get('error') === 'access_denied' ? 'Acesso negado no Google.' : 'Erro no login: ' + p.get('error') };
  if (!okState) return { ok: false, msg: 'Resposta de login inválida. Tente de novo.' };
  const exp = Date.now() + (Number(p.get('expires_in') || 3600) - 120) * 1000;
  localStorage.setItem(LS.token, JSON.stringify({ token: p.get('access_token'), exp }));
  localStorage.setItem(LS.connected, '1');
  return { ok: true };
}

export function disconnect() {
  const t = validToken();
  if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST' }).catch(() => { });
  [LS.token, LS.connected, LS.fileId, LS.last].forEach(k => localStorage.removeItem(k));
  setStatus('off');
}

async function api(url, opts = {}, token) {
  const res = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { localStorage.removeItem(LS.token); const e = new Error('login'); e.code = 401; throw e; }
  return res;
}

async function findFile(token) {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const res = await api(`${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`, {}, token);
  if (!res.ok) throw new Error('Drive: ' + res.status);
  const j = await res.json();
  return j.files?.[0]?.id || null;
}

/**
 * Sincroniza: baixa o arquivo da nuvem, junta com os dados do aparelho (vence a alteração mais recente
 * de cada registro) e envia o resultado de volta.
 * interactive=true permite abrir a tela de login do Google se o acesso tiver expirado.
 */
export function syncNow({ interactive = false } = {}) {
  if (running) return running;
  running = doSync(interactive).finally(() => { running = null; });
  return running;
}

async function doSync(interactive) {
  if (!isConfigured() || !isConnected()) { setStatus('off'); return; }
  if (!navigator.onLine) { setStatus('offline'); return; }
  const token = validToken();
  if (!token) {
    if (interactive) { connect(); return; }
    setStatus('login', 'Toque para entrar de novo no Google e sincronizar.'); return;
  }
  setStatus('syncing');
  try {
    const download = id => api(`${API}/files/${id}?alt=media`, {}, token);
    let fileId = localStorage.getItem(LS.fileId);
    let res = fileId ? await download(fileId) : null;
    if (!res || res.status === 404) { // arquivo ainda não conhecido neste aparelho (ou foi recriado)
      fileId = await findFile(token);
      res = fileId ? await download(fileId) : null;
    }
    let remote = [];
    if (res) {
      if (!res.ok) throw new Error('Drive: ' + res.status);
      const j = await res.json();
      remote = Array.isArray(j.records) ? j.records : [];
    }
    await store.mergeRecords(remote);

    // Envia apenas se o aparelho tiver algo que a nuvem não tem
    const remoteMap = new Map(remote.map(r => [r.id, r.updatedAt || 0]));
    const local = store.allRaw();
    const needUpload = !fileId || local.some(r => !remoteMap.has(r.id) || (r.updatedAt || 0) > remoteMap.get(r.id));
    if (needUpload) {
      const body = JSON.stringify({ app: 'diariofit', version: 1, savedAt: Date.now(), records: local });
      if (fileId) {
        const res = await api(`${UPLOAD}/files/${fileId}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }, token);
        if (!res.ok) throw new Error('Drive: ' + res.status);
      } else {
        const boundary = 'df' + Date.now();
        const meta = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' });
        const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
        const res = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: multipart }, token);
        if (!res.ok) throw new Error('Drive: ' + res.status);
        fileId = (await res.json()).id;
        if (!fileId) throw new Error('O Drive não confirmou a criação do arquivo');
      }
    }
    if (fileId) localStorage.setItem(LS.fileId, fileId);
    const photoMsg = await syncPhotos(token);
    localStorage.setItem(LS.last, String(Date.now()));
    localStorage.removeItem(LS.dirty);
    setStatus('ok', photoMsg);
  } catch (e) {
    if (e.code === 401) setStatus('login', 'O acesso ao Google expirou. Toque para entrar de novo.');
    else if (!navigator.onLine) setStatus('offline');
    else { console.error(e); setStatus('error', String(e.message || e)); }
  }
}

async function listRemotePhotos(token) {
  const out = new Map();
  let page = '';
  do {
    const q = encodeURIComponent(`name contains '${PHOTO_PREFIX}' and trashed=false`);
    const res = await api(`${API}/files?spaces=appDataFolder&q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000${page ? '&pageToken=' + encodeURIComponent(page) : ''}`, {}, token);
    if (!res.ok) throw new Error('Drive (fotos): ' + res.status);
    const j = await res.json();
    for (const f of j.files || []) {
      const m = /^foto-(.+)\.jpg$/.exec(f.name || '');
      if (m) out.set(m[1], f.id);
    }
    page = j.nextPageToken || '';
  } while (page);
  return out;
}

/**
 * Fotos: envia as que só existem neste aparelho, baixa as que só existem na nuvem
 * e apaga da nuvem as que foram apagadas. Devolve um aviso (ou '') para mostrar em Ajustes.
 */
async function syncPhotos(token) {
  const recs = store.allRaw().filter(r => r.kind === 'photo');
  if (!recs.length) return '';
  const remote = await listRemotePhotos(token);
  const local = new Set(await store.blobIds());
  const skipTransfer = photosWifiOnly() && onCellular();
  let pending = 0, got = 0;
  for (const r of recs) {
    const fid = remote.get(r.id);
    if (r.deleted) {
      if (fid) await api(`${API}/files/${fid}`, { method: 'DELETE' }, token).catch(() => { });
      if (local.has(r.id)) await store.deleteBlob(r.id);
      continue;
    }
    if (local.has(r.id) && !fid) {
      if (skipTransfer) { pending++; continue; }
      const b = await store.getBlob(r.id);
      const boundary = 'df' + Date.now();
      const meta = JSON.stringify({ name: `${PHOTO_PREFIX}${r.id}.jpg`, parents: ['appDataFolder'], mimeType: 'image/jpeg' });
      const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: image/jpeg\r\n\r\n`, b.full, `\r\n--${boundary}--`]);
      const res = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body }, token);
      if (!res.ok) throw new Error('Drive (envio de foto): ' + res.status);
    } else if (!local.has(r.id) && fid) {
      if (skipTransfer) { pending++; continue; }
      const res = await api(`${API}/files/${fid}?alt=media`, {}, token);
      if (!res.ok) throw new Error('Drive (download de foto): ' + res.status);
      const full = await res.blob();
      await store.putBlob({ id: r.id, full, thumb: await makeThumb(full) });
      got++;
    }
  }
  if (got) store.notify('remote');
  return pending ? `${pending} foto${pending === 1 ? '' : 's'} aguardando Wi-Fi para sincronizar.` : '';
}

/** Liga a sincronização automática: depois de alterações, ao abrir o app e quando a internet volta. */
export function startAutoSync() {
  let timer;
  store.onChange(src => {
    if (src !== 'local' || !isConnected()) return;
    localStorage.setItem(LS.dirty, '1');
    setStatus(validToken() ? 'pending' : 'login', validToken() ? '' : 'Toque para entrar no Google e sincronizar.');
    clearTimeout(timer);
    timer = setTimeout(() => syncNow(), 4000);
  });
  window.addEventListener('online', () => syncNow());
  window.addEventListener('offline', () => isConnected() && setStatus('offline'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - (lastSync() || 0) > 60_000) syncNow();
  });
  if (isConnected()) syncNow(); else setStatus('off');
}
