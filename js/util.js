// Utilitários gerais: datas, formatação, cálculos de pace, HTML, toast e "bottom sheets".

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// ---------- Datas (sempre no fuso local, formato YYYY-MM-DD) ----------
export function isoDate(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export const todayISO = () => isoDate(new Date());
export function parseISO(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
export function addDays(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoDate(d); }
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export function fmtDateLong(iso) {
  const d = parseISO(iso);
  const t = todayISO();
  const pre = iso === t ? 'Hoje' : iso === addDays(t, -1) ? 'Ontem' : iso === addDays(t, 1) ? 'Amanhã' : DIAS[d.getDay()];
  return `${pre}, ${d.getDate()} de ${MESES[d.getMonth()]}.`;
}
export function fmtDateShort(iso) { const d = parseISO(iso); return `${DIAS[d.getDay()].slice(0, 3)}, ${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`; }
export function weekStart(iso) { const d = parseISO(iso); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return isoDate(d); } // semana começa na segunda

// ---------- Números ----------
const nfCache = {};
export function fmt(n, dec = 0) {
  if (n == null || isNaN(n)) return '–';
  const k = dec; nfCache[k] ??= new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: dec });
  return nfCache[k].format(n);
}
/** Número com sinal (+1,2 / −0,8), usando o sinal de menos tipográfico. */
export function fmtSigned(n, dec = 1) {
  if (n == null || isNaN(n)) return '–';
  if (Math.abs(n) < 10 ** -dec / 2) return '0';
  return (n > 0 ? '+' : '−') + fmt(Math.abs(n), dec);
}
/** "10/03" (ou "10/03/25" quando não é do ano atual) */
export function fmtDM(iso, forceYear = false) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}` + (forceYear || Number(y) !== new Date().getFullYear() ? '/' + y.slice(2) : '');
}
export function num(v) { // aceita vírgula ou ponto
  if (v == null || v === '') return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}

// ---------- Tempo / pace ----------
export function fmtDuration(sec) {
  if (!sec && sec !== 0) return '–';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
/** "4:35" => 275 s · "1:02:03" => 3723 s · "5" => 300 s (número sozinho = minutos) */
export function parseClock(str) {
  const s = String(str || '').trim().replace(/[.,]/g, ':');
  if (!s) return null;
  const p = s.split(':').map(x => parseInt(x, 10));
  if (p.some(isNaN)) return null;
  if (p.length === 1) return p[0] * 60;
  if (p.length === 2) return p[0] * 60 + p[1];
  return p[0] * 3600 + p[1] * 60 + p[2];
}
export function splitHMS(sec) { sec = Math.round(sec || 0); return [Math.floor(sec / 3600), Math.floor((sec % 3600) / 60), sec % 60]; }
export function paceKm(sec, km) { return sec > 0 && km > 0 ? sec / km : null; } // segundos por km
export function fmtPace(secPerUnit) { return secPerUnit ? fmtDuration(secPerUnit) : '–'; }
export function speedKmh(sec, km) { return sec > 0 && km > 0 ? km / (sec / 3600) : null; }

// ---------- Texto ----------
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }

// ---------- Debounce ----------
export function debounce(fn, ms) { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = (...a) => { clearTimeout(t); fn(...a); }; return d; }

// ---------- Toast ----------
let toastTimer;
export function toast(msg, opts = {}) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>` + (opts.action ? `<button type="button">${esc(opts.action)}</button>` : '');
  el.classList.add('show');
  if (opts.action) el.querySelector('button').onclick = () => { el.classList.remove('show'); opts.onAction?.(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), opts.ms || (opts.action ? 6000 : 2600));
}

// ---------- Bottom sheet (janela que sobe de baixo) ----------
const sheetStack = [];
export function openSheet(html, { onClose, className = '' } = {}) {
  const root = document.getElementById('sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop"></div><div class="sheet ${className}" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>`;
  root.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const sheet = wrap.querySelector('.sheet');
  let closed = false;
  // historyHandled: true quando o fechamento veio do botão "voltar" (a entrada do histórico já saiu)
  const close = (historyHandled = false) => {
    if (closed) return; closed = true;
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 220);
    const i = sheetStack.indexOf(close); if (i >= 0) sheetStack.splice(i, 1);
    if (historyHandled !== true) scheduleBack();
    onClose?.();
  };
  wrap.querySelector('.sheet-backdrop').onclick = () => close();
  sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  sheetStack.push(close);
  history.pushState({ sheet: true }, '');
  return { el: sheet, close: () => close() };
}
// O botão "voltar" do Android fecha a janela aberta em vez de sair da tela.
// Fechamentos no mesmo instante viram um único history.go(-n) (vários history.back() seguidos não são confiáveis).
let pendingBacks = 0, backBatch = 0, afterBack = [];
function scheduleBack() {
  backBatch++;
  if (backBatch === 1) queueMicrotask(() => { const n = backBatch; backBatch = 0; pendingBacks++; history.go(-n); });
}
window.addEventListener('popstate', () => {
  if (pendingBacks > 0) {
    pendingBacks--;
    if (pendingBacks === 0 && backBatch === 0) { const f = afterBack; afterBack = []; f.forEach(fn => fn()); }
    return;
  }
  const c = sheetStack[sheetStack.length - 1]; if (c) c(true);
});
export function closeAllSheets() { [...sheetStack].reverse().forEach(c => c()); }
/** Executa depois que os fechamentos de janelas pendentes terminarem de mexer no histórico. */
export function whenHistoryIdle(fn) {
  if (pendingBacks > 0 || backBatch > 0) afterBack.push(fn); else fn();
}
export const sheetOpen = () => sheetStack.length > 0;
// Navega para outra tela depois de fechar as janelas abertas (evita conflito com o histórico)
export function navigate(hash) {
  closeAllSheets();
  whenHistoryIdle(() => { location.hash = hash; });
}

export function confirmSheet(msg, { ok = 'Confirmar', danger = false } = {}) {
  return new Promise(resolve => {
    let answered = false;
    const s = openSheet(`<div class="sheet-body"><p class="confirm-msg">${esc(msg)}</p>
      <div class="row gap"><button class="btn ghost grow" data-close>Cancelar</button>
      <button class="btn ${danger ? 'danger' : 'primary'} grow" data-ok>${esc(ok)}</button></div></div>`,
      { onClose: () => { if (!answered) resolve(false); } });
    s.el.querySelector('[data-ok]').onclick = () => { answered = true; resolve(true); s.close(); };
  });
}

export function vibrate(p) { try { navigator.vibrate?.(p); } catch { } }

let audioCtx;
export function beep() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.15);
    });
  } catch { }
}
