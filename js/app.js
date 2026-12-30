// Inicialização do app e navegação entre telas.
import * as store from './store.js';
import * as sync from './sync.js';
import { loadFoods } from './foods.js';
import { state, ICONS } from './ui.js';
import { toast, navigate, esc, sheetOpen } from './util.js';
import { reminderDue } from './photos.js';
import * as today from './views/today.js';
import * as workouts from './views/workouts.js';
import * as food from './views/food.js';
import * as measures from './views/measures.js';
import * as photos from './views/photos.js';
import * as settings from './views/settings.js';

const routes = {
  hoje: { title: 'Diário Fit', tab: 'hoje', render: today.render, live: true },
  treinos: { title: 'Treinos', tab: 'treinos', render: workouts.renderList, live: true },
  treino: { title: 'Treino', tab: 'treinos', render: (el, id) => workouts.renderEditor(el, id), back: '#/treinos' },
  comida: { title: 'Alimentação', tab: 'comida', render: food.render, live: true },
  medidas: { title: 'Medidas corporais', tab: 'medidas', render: measures.render, live: true },
  fotos: { title: 'Fotos e objetivo', tab: 'fotos', render: photos.render, live: true },
  ajustes: { title: 'Ajustes', tab: 'ajustes', render: settings.render },
};

// Lembrete do físico alvo: aparece ao abrir o app (na frequência escolhida), nunca no meio de um treino
let reminderTimer;
function checkReminder(delay = 1200) {
  clearTimeout(reminderTimer);
  reminderTimer = setTimeout(() => {
    if (document.visibilityState !== 'visible' || sheetOpen() || current?.r === routes.treino) return;
    if (reminderDue()) photos.showReminder();
  }, delay);
}

let current = null, cleanup = null;

function mount(r, params) {
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  const el = document.createElement('div');
  document.getElementById('view').replaceChildren(el);
  current = { r, params };
  cleanup = r.render(el, ...params) || null;
}

function route() {
  const [name, ...params] = location.hash.replace(/^#\/?/, '').split('/');
  // Atalhos do ícone do app (pressione e segure o ícone no Android)
  if (name === 'treino' && params[0] === 'novo') { history.replaceState(null, '', '#/hoje'); workouts.createWorkout(params[1] || 'musculacao'); return; }
  if (name === 'comida' && params[0] === 'adicionar') { history.replaceState(null, '', '#/comida'); route(); food.openAddFood(state.date); return; }
  const r = routes[name];
  if (!r) { history.replaceState(null, '', '#/hoje'); return route(); }
  const back = r.back ? `<button class="icon-btn" data-back aria-label="Voltar">${ICONS.chevL}</button>` : '';
  document.getElementById('topbar-title').innerHTML = `${back}<h1>${esc(r.title)}</h1>`;
  document.querySelector('[data-back]')?.addEventListener('click', () => navigate(r.back));
  document.querySelectorAll('.tabbar a, .settings-btn').forEach(a => a.classList.toggle('on', a.dataset.tab === r.tab));
  mount(r, params);
  window.scrollTo(0, 0);
}

// Atualiza a tela atual quando os dados mudam (ex.: chegou sincronização)
let rerenderQueued = false;
function rerender() {
  if (!current?.r.live || rerenderQueued) return;
  rerenderQueued = true;
  requestAnimationFrame(() => {
    rerenderQueued = false;
    if (!current?.r.live) return; // a tela pode ter mudado nesse meio-tempo
    const y = window.scrollY;
    mount(current.r, current.params);
    window.scrollTo(0, y);
  });
}

function drawSyncBadge(status) {
  const b = document.getElementById('sync-badge');
  if (!sync.isConnected()) { b.hidden = true; return; }
  b.hidden = false;
  b.className = 'sync-badge s-' + status;
  b.title = { ok: 'Sincronizado', syncing: 'Sincronizando…', pending: 'Aguardando envio', login: 'Entrar no Google para sincronizar', offline: 'Sem internet', error: 'Erro ao sincronizar' }[status] || '';
  b.setAttribute('aria-label', b.title);
}

async function boot() {
  settings.applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', settings.applyTheme);
  const auth = sync.handleRedirect();
  await store.initStore();
  await loadFoods();
  workouts.initRestTimer();

  window.addEventListener('hashchange', route);
  store.onChange(rerender);
  sync.onStatus(drawSyncBadge);
  document.getElementById('sync-badge').addEventListener('click', () => {
    const { status } = sync.getStatus();
    if (status === 'login' || status === 'error') sync.syncNow({ interactive: true }); else navigate('#/ajustes');
  });
  if (!location.hash) history.replaceState(null, '', '#/hoje');
  route();
  sync.startAutoSync();
  if (auth) toast(auth.ok ? 'Google Drive conectado ✓' : auth.msg);
  document.body.classList.add('ready');
  checkReminder(auth ? 4000 : 1200);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkReminder(800); });
}

// Service worker: permite usar o app sem internet e instalá-lo na tela inicial
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Nova versão do app disponível', { action: 'Atualizar', ms: 15000, onAction: () => nw.postMessage('skipWaiting') });
        }
      });
    });
  }).catch(e => console.warn('SW', e));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
}

window.addEventListener('error', e => console.error('Erro:', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', e => console.error('Erro (promise):', e.reason));

boot().catch(e => {
  console.error(e);
  document.getElementById('view').innerHTML = `<div class="view-pad"><div class="card"><h3>Não foi possível iniciar o app</h3><p class="hint">${esc(e.message || e)}</p></div></div>`;
});
