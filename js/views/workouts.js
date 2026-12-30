// Telas de treino: histórico, criação e editores (musculação, cardio e outros).
import * as store from '../store.js';
import {
  esc, fmt, num, fmtDuration, splitHMS, parseClock, paceKm, speedKmh, fmtDateShort, todayISO, weekStart, addDays,
  openSheet, confirmSheet, toast, debounce, navigate, vibrate, beep, norm,
} from '../util.js';
import { WORKOUT_TYPES, typeInfo, OPTIONS, GROUPS, allExercises, exerciseHistory, estimateKcal, workoutSummary } from '../exercises.js';
import { ICONS, chips, bindChips, emptyState } from '../ui.js';

const dec = v => (v == null || v === '' ? '' : String(v).replace('.', ','));
const isLive = w => !!w.startedAt && !w.finishedAt && w.date === todayISO() && Date.now() - w.startedAt < 6 * 3600e3;

// ======================================================================
// Itens de lista e criação
// ======================================================================
function paceText(w) {
  if (w.type === 'corrida' || w.type === 'caminhada') { const p = paceKm(w.timeSec, w.distanceKm); return p ? fmtDuration(p) + ' /km' : ''; }
  if (w.type === 'natacao') { const p = w.timeSec && w.distanceM ? w.timeSec / (w.distanceM / 100) : null; return p ? fmtDuration(p) + ' /100 m' : ''; }
  if (w.type === 'ciclismo') { const v = speedKmh(w.timeSec, w.distanceKm); return v ? fmt(v, 1) + ' km/h' : ''; }
  return '';
}
export function workoutTitle(w) {
  return w.title || (w.type === 'outro' && w.activity) || typeInfo(w.type).label;
}
export function workoutItem(w) {
  const t = typeInfo(w.type);
  const parts = workoutSummary(w);
  const dur = w.timeSec ? fmtDuration(w.timeSec) : w.durationMin ? `${w.durationMin} min` : '';
  if (dur) parts.push(dur);
  const pace = paceText(w); if (pace) parts.push(pace);
  return `<button class="list-item" data-open-workout="${esc(w.id)}">
    <span class="li-icon" aria-hidden="true">${t.icon}</span>
    <span class="li-main"><b>${esc(workoutTitle(w))}</b><small>${esc(parts.join(' · ') || 'Sem dados ainda')}</small></span>${ICONS.chevR}</button>`;
}
export function bindWorkoutItems(root) {
  root.addEventListener('click', e => { const b = e.target.closest('[data-open-workout]'); if (b) navigate('#/treino/' + b.dataset.openWorkout); });
}

function typeGrid() {
  return `<div class="type-grid">${WORKOUT_TYPES.map(t => `<button class="type-btn" data-new-type="${t.id}"><span aria-hidden="true">${t.icon}</span>${t.label}</button>`).join('')}</div>`;
}
export async function createWorkout(type, date = todayISO(), extra = {}) {
  const w = { kind: 'workout', type, date, title: '', notes: '', ...extra };
  if (type === 'musculacao') w.exercises ||= [];
  if (date === todayISO()) w.startedAt = Date.now();
  const r = await store.save(w);
  navigate('#/treino/' + r.id);
}
export function openNewWorkoutSheet(date) {
  const s = openSheet(`<div class="sheet-body"><h2>Registrar treino</h2>${typeGrid()}</div>`);
  s.el.addEventListener('click', e => { const b = e.target.closest('[data-new-type]'); if (b) createWorkout(b.dataset.newType, date); });
}

// ======================================================================
// Histórico de treinos
// ======================================================================
let listFilter = null;
let listShown = 40;
export function renderList(el) {
  const all = store.query('workout').sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt - a.createdAt));
  const ws = weekStart(todayISO()), we = addDays(ws, 6);
  const week = all.filter(w => w.date >= ws && w.date <= we);
  const sumBy = (type, k) => week.filter(w => w.type === type).reduce((a, w) => a + (w[k] || 0), 0);
  const minutes = week.reduce((a, w) => a + (w.timeSec ? w.timeSec / 60 : (w.durationMin || 0)), 0);
  const stats = [
    ['Treinos', fmt(week.length)],
    ['Tempo', minutes >= 60 ? `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min` : `${Math.round(minutes)} min`],
  ];
  const run = sumBy('corrida', 'distanceKm'), swim = sumBy('natacao', 'distanceM'), bike = sumBy('ciclismo', 'distanceKm'), walk = sumBy('caminhada', 'distanceKm');
  if (run) stats.push(['Corrida', fmt(run, 1) + ' km']);
  if (swim) stats.push(['Natação', fmt(swim) + ' m']);
  if (bike) stats.push(['Ciclismo', fmt(bike, 1) + ' km']);
  if (walk) stats.push(['Caminhada', fmt(walk, 1) + ' km']);

  const list = listFilter ? all.filter(w => w.type === listFilter) : all;
  let html = '', lastDate = '';
  list.slice(0, listShown).forEach(w => {
    if (w.date !== lastDate) { if (lastDate) html += '</div>'; html += `<h4 class="group-date">${esc(fmtDateShort(w.date))}</h4><div class="list card flush">`; lastDate = w.date; }
    html += workoutItem(w);
  });
  if (lastDate) html += '</div>';

  el.innerHTML = `<div class="view-pad">
    <section class="card"><div class="card-title"><h3>Registrar treino</h3></div>${typeGrid()}</section>
    <section class="card"><div class="card-title"><h3>Esta semana</h3><small>desde segunda</small></div>
      <div class="stats">${stats.map(([l, v]) => `<div class="stat"><span>${l}</span><b>${v}</b></div>`).join('')}</div></section>
    <h3 class="section-h">Histórico</h3>
    ${chips('filter', [{ id: '', label: 'Todos' }, ...WORKOUT_TYPES.map(t => ({ id: t.id, label: t.label }))], listFilter || '')}
    <div data-history>${html || `<div class="card">${emptyState('Nenhum treino registrado ainda. Escolha um tipo acima para começar.')}</div>`}</div>
    ${list.length > listShown ? '<button class="btn ghost block mt" data-more>Mostrar mais</button>' : ''}
  </div>`;
  el.querySelector('.type-grid').addEventListener('click', e => { const b = e.target.closest('[data-new-type]'); if (b) createWorkout(b.dataset.newType, todayISO()); });
  bindWorkoutItems(el.querySelector('[data-history]'));
  bindChips(el, (_, v) => { listFilter = v || null; listShown = 40; renderList(el); });
  el.querySelector('[data-more]')?.addEventListener('click', () => { listShown += 40; renderList(el); });
}

// ======================================================================
// Timer de descanso (fica no rodapé, funciona em qualquer tela)
// ======================================================================
const rest = { end: 0, total: 0, iv: null };
const restBox = () => document.getElementById('rest');
export const restSec = () => store.getProfile().restSec || 90;
export function startRest(sec) {
  rest.total = sec; rest.end = Date.now() + sec * 1000;
  restBox().hidden = false;
  clearInterval(rest.iv); rest.iv = setInterval(tickRest, 250); tickRest();
}
function tickRest() {
  const box = restBox();
  const left = Math.max(0, (rest.end - Date.now()) / 1000);
  box.querySelector('[data-rest-time]').textContent = fmtDuration(Math.ceil(left));
  box.querySelector('.rest-bar span').style.width = Math.min(100, (left / rest.total) * 100) + '%';
  if (left <= 0) { stopRest(); vibrate([300, 150, 300]); beep(); toast('Descanso concluído — próxima série!'); }
}
function stopRest() { clearInterval(rest.iv); rest.iv = null; restBox().hidden = true; }
export function initRestTimer() {
  restBox().addEventListener('click', e => {
    const b = e.target.closest('[data-rest]'); if (!b) return;
    if (b.dataset.rest === 'stop') return stopRest();
    const d = Number(b.dataset.rest);
    rest.end += d * 1000; rest.total = Math.max(1, rest.total + d); tickRest();
  });
}

// ======================================================================
// Editor de treino
// ======================================================================
function isEmptyWorkout(w) {
  if (w.type === 'musculacao') return !(w.exercises || []).length;
  if (w.type === 'outro') return !w.durationMin && !w.activity && !w.notes;
  return !w.distanceKm && !w.distanceM && !w.timeSec && !w.notes;
}

function headerCard(w) {
  const t = typeInfo(w.type);
  return `<section class="card">
    <div class="row between"><h2 class="type-title"><span aria-hidden="true">${t.icon}</span> ${t.label}</h2>
      ${w.type === 'musculacao' && isLive(w) ? `<span class="live" data-elapsed>⏱ ${fmtDuration((Date.now() - w.startedAt) / 1000)}</span>` : ''}</div>
    <label class="field"><span>Data</span><input type="date" data-f="date" value="${w.date}"></label>
    <label class="field"><span>Nome do treino (opcional)</span><input type="text" data-f="title" value="${esc(w.title || '')}" maxlength="80"
      placeholder="${w.type === 'musculacao' ? 'Ex.: Treino A – Peito e tríceps' : 'Ex.: Treino da manhã'}"></label>
  </section>`;
}
const rpeField = w => `<div class="field"><span>Esforço percebido (1 = muito leve · 10 = máximo)</span>${chips('rpe', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], w.rpe ? String(w.rpe) : null)}</div>`;
const notesField = w => `<label class="field"><span>Anotações</span><textarea data-f="notes" rows="3" placeholder="Como se sentiu, ajustes, dores, clima...">${esc(w.notes || '')}</textarea></label>`;
function footer(w) {
  return `<div class="row gap mt-lg">
      <button class="btn danger-ghost" data-wact="delete">${ICONS.trash}<span>Excluir</span></button>
      <button class="btn primary grow" data-wact="finish">Concluir treino</button></div>
    ${w.type === 'musculacao' && w.date !== todayISO() ? '<button class="btn ghost block mt" data-wact="repeat">Repetir este treino hoje</button>' : ''}`;
}

function bindFields(root, w, save, after) {
  root.querySelectorAll('[data-f]').forEach(inp => {
    inp.addEventListener(inp.type === 'date' ? 'change' : 'input', () => {
      const f = inp.dataset.f;
      let v = inp.value;
      if ('num' in inp.dataset) v = num(v);
      if (f === 'date' && !v) return;
      w[f] = v;
      save(); after?.(f);
    });
  });
}

function kcalHint(w) {
  const k = estimateKcal(w, store.getProfile().weightKg);
  if (k) return `Gasto estimado: ~${fmt(k)} kcal <small>(aproximação)</small>`;
  return store.getProfile().weightKg ? '' : 'Informe seu peso em Ajustes para estimar o gasto calórico.';
}

export function renderEditor(el, id) {
  const orig = store.get(id);
  if (!orig || orig.kind !== 'workout') { el.innerHTML = `<div class="view-pad"><div class="card">${emptyState('Treino não encontrado.')}</div></div>`; return; }
  const w = structuredClone(orig);
  let deleted = false, pending = false;
  const saveD = debounce(() => { pending = false; if (!deleted) store.save(w); }, 400);
  const save = () => { pending = true; saveD(); };
  const ctx = { w, el, save };

  if (w.type === 'musculacao') { w.exercises ||= []; renderStrength(ctx); }
  else if (w.type === 'outro') renderOther(ctx);
  else renderCardio(ctx);

  const updKcal = () => { const k = el.querySelector('[data-kcal]'); if (k) k.innerHTML = kcalHint(w); };
  updKcal();
  bindFields(el, w, save, f => { updKcal(); ctx.onField?.(f); });
  bindChips(el, (name, v) => {
    if (name === 'rpe') w.rpe = v ? Number(v) : null; else w[name] = v;
    if (name === 'activity') { const t = el.querySelector('[data-f="activity"]'); if (t) t.value = v || ''; }
    ctx.onField?.(name); updKcal(); save();
  });

  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-wact]'); if (!b) return;
    const a = b.dataset.wact;
    if (a === 'delete') {
      if (!await confirmSheet('Excluir este treino?', { ok: 'Excluir', danger: true })) return;
      deleted = true;
      const backup = structuredClone(w);
      await store.remove(w.id);
      navigate('#/treinos');
      toast('Treino excluído', { action: 'Desfazer', onAction: () => store.save(backup) });
    } else if (a === 'finish') {
      if (w.type === 'musculacao' && !w.durationMin && isLive(w)) w.durationMin = Math.max(1, Math.round((Date.now() - w.startedAt) / 60000));
      if (!w.finishedAt) w.finishedAt = Date.now();
      if (rest.iv) stopRest();
      if (isEmptyWorkout(w)) { navigate('#/treinos'); return; }
      pending = true; saveD.flush();
      navigate('#/treinos');
      toast('Treino salvo ✓');
    } else if (a === 'repeat') {
      // Séries vazias: as cargas da última vez aparecem como sugestão e são gravadas ao marcar ✓
      const exercises = (w.exercises || []).map(ex => ({ ...ex, sets: ex.sets.map(s => ({ kind: s.kind || 'N', done: false })) }));
      createWorkout('musculacao', todayISO(), { title: w.title, exercises });
    }
  });

  // Cronômetro do treino em andamento
  const iv = setInterval(() => { const x = el.querySelector('[data-elapsed]'); if (x && isLive(w)) x.textContent = '⏱ ' + fmtDuration((Date.now() - w.startedAt) / 1000); }, 1000);
  // Mantém a tela acesa durante o treino de hoje
  let lock = null;
  const acquire = async () => { try { if (w.date === todayISO() && 'wakeLock' in navigator && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { } };
  const onVis = () => { if (document.visibilityState === 'visible') acquire(); else if (pending) saveD.flush(); };
  acquire(); document.addEventListener('visibilitychange', onVis);

  return () => {
    clearInterval(iv); document.removeEventListener('visibilitychange', onVis);
    lock?.release().catch(() => { });
    if (deleted) return;
    if (isEmptyWorkout(w)) { store.remove(w.id); return; }
    if (pending) saveD.flush();
  };
}

// ---------------------------------------------------------------------- Musculação
const KIND_LABEL = { N: 'Normal', A: 'Aquecimento', D: 'Drop-set', F: 'Até a falha' };
function setTxt(s, timed) { const kg = s.kg ? `${fmt(s.kg, 2)} kg` : ''; return timed ? `${s.reps || '–'} s${kg ? ' · ' + kg : ''}` : `${s.reps || '–'}×${s.kg ? fmt(s.kg, 2) : 'PC'}`; }

function exCard(w, ex, i) {
  const h = exerciseHistory(ex.exId, w.id);
  const lastSets = h.last?.sets || [];
  const lastTxt = h.last ? `Última vez (${fmtDateShort(h.last.date)}): ${lastSets.map(s => setTxt(s, ex.timed)).join(' · ') || '–'}` : 'Primeira vez com este exercício';
  const pr = h.maxKg && !ex.timed ? `Recorde: ${fmt(h.maxKg.kg, 2)} kg × ${h.maxKg.reps}${h.best ? ` · 1RM estimado ${fmt(h.best.e1rm)} kg` : ''}` : '';
  let n = 0;
  const rows = ex.sets.map((s, j) => {
    const k = s.kind || 'N';
    if (k !== 'A') n++;
    const ph = lastSets[j] || lastSets[lastSets.length - 1] || {};
    return `<div class="set-row${s.done ? ' done' : ''}" data-set="${j}">
      <button class="set-kind k-${k}" data-xact="kind" aria-label="Tipo da série: ${KIND_LABEL[k]}">${k === 'N' ? n : k}</button>
      <input class="set-in" type="text" inputmode="decimal" data-sf="kg" value="${dec(s.kg)}" placeholder="${ph.kg != null ? dec(ph.kg) : 'kg'}" aria-label="Peso em kg">
      <input class="set-in" type="text" inputmode="numeric" data-sf="reps" value="${s.reps ?? ''}" placeholder="${ph.reps ?? (ex.timed ? 's' : 'reps')}" aria-label="${ex.timed ? 'Segundos' : 'Repetições'}">
      <button class="set-check" data-xact="done" aria-label="Marcar série como feita">${ICONS.check}</button>
      <button class="set-del" data-xact="del-set" aria-label="Remover série">×</button>
    </div>`;
  }).join('');
  return `<section class="card ex-card" data-ex="${i}">
    <div class="ex-head"><div><h3>${esc(ex.name)}</h3><small>${esc(ex.group || '')}</small></div>
      <button class="icon-btn" data-xact="menu" aria-label="Opções do exercício">${ICONS.more}</button></div>
    ${ex.note ? `<p class="ex-note">📝 ${esc(ex.note)}</p>` : ''}
    <p class="hint">${esc(lastTxt)}</p>${pr ? `<p class="hint">🏆 ${esc(pr)}</p>` : ''}
    <div class="set-head"><span>Série</span><span>kg</span><span>${ex.timed ? 'Seg.' : 'Reps'}</span><span>Feita</span><span></span></div>
    ${rows}
    <button class="btn small ghost" data-xact="add-set">+ Série</button>
  </section>`;
}

function recentExerciseIds() {
  const ws = store.query('workout', w => w.type === 'musculacao').sort((a, b) => b.date.localeCompare(a.date));
  const out = [];
  for (const w of ws) for (const ex of w.exercises || []) { if (!out.includes(ex.exId)) out.push(ex.exId); if (out.length >= 30) return out; }
  return out;
}

function renderStrength(ctx) {
  const { w, el } = ctx;
  el.innerHTML = `<div class="view-pad">
    ${headerCard(w)}
    <div data-exlist></div>
    <button class="btn primary block" data-sact="add-ex">${ICONS.plus}<span>Adicionar exercício</span></button>
    <button class="btn ghost block mt" data-sact="copy-prev">Copiar exercícios de um treino anterior</button>
    <section class="card mt-lg">
      <div class="stats" data-summary></div>
      <label class="field"><span>Duração (min)</span><input type="text" inputmode="numeric" data-f="durationMin" data-num value="${w.durationMin ?? ''}" placeholder="${isLive(w) ? 'Calculada ao concluir' : 'Ex.: 60'}"></label>
      ${rpeField(w)}${notesField(w)}
      <p class="hint" data-kcal></p>
    </section>
    ${footer(w)}
  </div>`;
  const list = el.querySelector('[data-exlist]');
  const summary = () => {
    let sets = 0, done = 0, vol = 0;
    w.exercises.forEach(ex => ex.sets.forEach(s => { sets++; if (s.done) done++; if (s.kind !== 'A') vol += (s.kg || 0) * (s.reps && !ex.timed ? s.reps : 0); }));
    el.querySelector('[data-summary]').innerHTML =
      `<div class="stat"><span>Exercícios</span><b>${w.exercises.length}</b></div><div class="stat"><span>Séries feitas</span><b>${done}/${sets}</b></div><div class="stat"><span>Volume</span><b>${fmt(vol)} kg</b></div>`;
  };
  const draw = () => {
    list.innerHTML = w.exercises.length ? w.exercises.map((ex, i) => exCard(w, ex, i)).join('')
      : `<div class="card">${emptyState('Adicione o primeiro exercício do treino. O app mostra as cargas da última vez para você comparar.')}</div>`;
    summary();
  };
  draw();

  list.addEventListener('input', e => {
    const inp = e.target.closest('[data-sf]'); if (!inp) return;
    const i = +inp.closest('[data-ex]').dataset.ex, j = +inp.closest('[data-set]').dataset.set;
    w.exercises[i].sets[j][inp.dataset.sf] = num(inp.value);
    ctx.save(); summary();
  });
  list.addEventListener('click', e => {
    const b = e.target.closest('[data-xact]'); if (!b) return;
    const i = +b.closest('[data-ex]').dataset.ex, ex = w.exercises[i];
    const rowEl = b.closest('[data-set]'), j = rowEl ? +rowEl.dataset.set : -1;
    switch (b.dataset.xact) {
      case 'kind': {
        const order = ['N', 'A', 'D', 'F'], s = ex.sets[j];
        s.kind = order[(order.indexOf(s.kind || 'N') + 1) % order.length];
        toast('Tipo da série: ' + KIND_LABEL[s.kind]); break;
      }
      case 'done': {
        const s = ex.sets[j]; s.done = !s.done;
        if (s.done) {
          const pk = num(rowEl.querySelector('[data-sf="kg"]').placeholder), pr = num(rowEl.querySelector('[data-sf="reps"]').placeholder);
          if (s.kg == null && pk != null) s.kg = pk;
          if (s.reps == null && pr != null) s.reps = pr;
          vibrate(25); startRest(restSec());
        }
        break;
      }
      case 'del-set': ex.sets.splice(j, 1); break;
      case 'add-set': {
        const last = ex.sets[ex.sets.length - 1];
        ex.sets.push(last ? { kg: last.kg, reps: last.reps, kind: last.kind === 'A' ? 'N' : (last.kind || 'N'), done: false } : { kind: 'N', done: false });
        break;
      }
      case 'menu': exMenu(ctx, i, draw); return;
    }
    ctx.save(); draw();
  });
  el.querySelector('[data-sact="add-ex"]').addEventListener('click', () => addExerciseSheet(ctx, draw));
  el.querySelector('[data-sact="copy-prev"]').addEventListener('click', () => copyPrevSheet(ctx, draw));
}

function addExerciseToWorkout(ctx, x, draw) {
  const h = exerciseHistory(x.id, ctx.w.id);
  const n = h.last?.sets.length || 3;
  ctx.w.exercises.push({ exId: x.id, name: x.name, group: x.group, timed: !!x.timed, sets: Array.from({ length: n }, () => ({ kind: 'N', done: false })) });
  ctx.save(); draw();
  setTimeout(() => ctx.el.querySelector(`[data-ex="${ctx.w.exercises.length - 1}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
}

function addExerciseSheet(ctx, draw) {
  const recent = recentExerciseIds();
  let group = recent.length ? 'Recentes' : 'Todos';
  const groups = [...(recent.length ? ['Recentes'] : []), 'Todos', ...GROUPS, 'Meus exercícios'];
  const s = openSheet(`<div class="sheet-body">
    <h2>Adicionar exercício</h2>
    <input type="search" class="input" placeholder="Buscar (ex.: supino, agachamento)" data-q autocomplete="off">
    <div class="chips scroll-x mt" data-g>${groups.map(g => `<button class="chip${g === group ? ' on' : ''}" data-gv="${esc(g)}">${esc(g)}</button>`).join('')}</div>
    <div class="list" data-res></div>
    <button class="btn ghost block mt" data-create>+ Criar exercício que não está na lista</button>
  </div>`, { className: 'tall' });
  const q = s.el.querySelector('[data-q]'), res = s.el.querySelector('[data-res]');
  const drawRes = () => {
    const all = allExercises();
    const toks = norm(q.value).split(/\s+/).filter(Boolean);
    let items;
    if (toks.length) items = all.filter(x => toks.every(t => norm(x.name + ' ' + x.group).includes(t)));
    else if (group === 'Recentes') items = recent.map(id => all.find(x => x.id === id)).filter(Boolean);
    else if (group === 'Todos') items = all;
    else items = all.filter(x => x.group === group);
    res.innerHTML = items.length ? items.map(x => `<button class="list-item" data-pick="${esc(x.id)}"><span class="li-main"><b>${esc(x.name)}</b><small>${esc(x.group)}${x.timed ? ' · por tempo' : ''}</small></span>${ICONS.plus}</button>`).join('')
      : emptyState('Nenhum exercício encontrado. Você pode criar um novo abaixo.');
  };
  drawRes();
  q.addEventListener('input', drawRes);
  s.el.querySelector('[data-g]').addEventListener('click', e => {
    const b = e.target.closest('[data-gv]'); if (!b) return;
    group = b.dataset.gv; q.value = '';
    s.el.querySelectorAll('[data-gv]').forEach(c => c.classList.toggle('on', c === b)); drawRes();
  });
  res.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const x = allExercises().find(x => x.id === b.dataset.pick);
    s.close(); addExerciseToWorkout(ctx, x, draw);
  });
  s.el.querySelector('[data-create]').addEventListener('click', () => {
    const c = openSheet(`<div class="sheet-body"><h2>Novo exercício</h2>
      <label class="field"><span>Nome</span><input class="input" data-n value="${esc(q.value)}" maxlength="60" placeholder="Ex.: Remada na máquina articulada"></label>
      <label class="field"><span>Grupo muscular</span><select class="input" data-gr>${[...GROUPS, 'Outro'].map(g => `<option>${esc(g)}</option>`).join('')}</select></label>
      <label class="check"><input type="checkbox" data-t> Medido em tempo (segundos), como a prancha</label>
      <button class="btn primary block mt" data-ok>Criar e adicionar</button></div>`);
    c.el.querySelector('[data-ok]').addEventListener('click', async () => {
      const name = c.el.querySelector('[data-n]').value.trim();
      if (!name) return toast('Digite o nome do exercício');
      const rec = await store.save({ kind: 'customExercise', name, group: c.el.querySelector('[data-gr]').value, timed: c.el.querySelector('[data-t]').checked });
      c.close(); s.close();
      addExerciseToWorkout(ctx, { id: rec.id, name: rec.name, group: rec.group, timed: rec.timed }, draw);
    });
  });
}

function copyPrevSheet(ctx, draw) {
  const prev = store.query('workout', x => x.type === 'musculacao' && x.id !== ctx.w.id && (x.exercises || []).length)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 30);
  const s = openSheet(`<div class="sheet-body"><h2>Copiar de um treino anterior</h2>
    <p class="hint">Os exercícios e o número de séries serão copiados. As cargas da última vez aparecem como sugestão: ao marcar ✓ a série é gravada.</p>
    <div class="list">${prev.length ? prev.map(p => `<button class="list-item" data-cp="${esc(p.id)}"><span class="li-main"><b>${esc(workoutTitle(p))}</b><small>${esc(fmtDateShort(p.date))} · ${esc(p.exercises.map(e => e.name).join(', '))}</small></span></button>`).join('')
      : emptyState('Ainda não há treinos de musculação anteriores.')}</div></div>`, { className: 'tall' });
  s.el.addEventListener('click', e => {
    const b = e.target.closest('[data-cp]'); if (!b) return;
    const p = store.get(b.dataset.cp);
    p.exercises.forEach(ex => ctx.w.exercises.push({ ...ex, sets: ex.sets.map(x => ({ kind: x.kind || 'N', done: false })) }));
    if (!ctx.w.title && p.title) { ctx.w.title = p.title; const t = ctx.el.querySelector('[data-f="title"]'); if (t) t.value = p.title; }
    ctx.save(); s.close(); draw();
  });
}

function exMenu(ctx, i, draw) {
  const ex = ctx.w.exercises[i];
  const s = openSheet(`<div class="sheet-body"><h2>${esc(ex.name)}</h2>
    <label class="field"><span>Anotação do exercício</span><textarea class="input" rows="2" data-note placeholder="Ex.: banco no furo 4, pegada fechada">${esc(ex.note || '')}</textarea></label>
    <div class="list">
      ${i > 0 ? `<button class="list-item" data-m="up">${ICONS.up}<span class="li-main"><b>Mover para cima</b></span></button>` : ''}
      ${i < ctx.w.exercises.length - 1 ? `<button class="list-item" data-m="down">${ICONS.down}<span class="li-main"><b>Mover para baixo</b></span></button>` : ''}
      <button class="list-item danger" data-m="remove">${ICONS.trash}<span class="li-main"><b>Remover exercício</b></span></button>
    </div><button class="btn primary block mt" data-close>Pronto</button></div>`, { onClose: () => { ctx.save(); draw(); } });
  s.el.querySelector('[data-note]').addEventListener('input', e => { ex.note = e.target.value.trim(); });
  s.el.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const arr = ctx.w.exercises;
    if (b.dataset.m === 'up') [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
    if (b.dataset.m === 'down') [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]];
    if (b.dataset.m === 'remove') arr.splice(i, 1);
    s.close();
  });
}

// ---------------------------------------------------------------------- Corrida / natação / ciclismo / caminhada
function cardioDetails(w) {
  const field = (label, html) => `<div class="field"><span>${label}</span>${html}</div>`;
  const numIn = (f, label, ph) => `<label class="field"><span>${label}</span><input type="text" inputmode="numeric" data-f="${f}" data-num value="${w[f] ?? ''}" placeholder="${ph || ''}"></label>`;
  const shoes = [...new Set(store.query('workout', x => x.shoe).map(x => x.shoe))];
  switch (w.type) {
    case 'corrida': return field('Tipo de treino', chips('subtype', OPTIONS.corridaTipo, w.subtype)) + field('Local', chips('place', OPTIONS.corridaLocal, w.place))
      + `<div class="grid3">${numIn('hrAvg', 'FC média', 'bpm')}${numIn('hrMax', 'FC máx.', 'bpm')}${numIn('elevation', 'Elevação', 'm')}</div>`
      + `<label class="field"><span>Tênis</span><input type="text" data-f="shoe" list="shoes" value="${esc(w.shoe || '')}" placeholder="Ex.: Asics Novablast"><datalist id="shoes">${shoes.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>`;
    case 'caminhada': return field('Local', chips('place', OPTIONS.caminhadaLocal, w.place)) + `<div class="grid3">${numIn('hrAvg', 'FC média', 'bpm')}${numIn('elevation', 'Elevação', 'm')}</div>`;
    case 'ciclismo': return field('Local', chips('place', OPTIONS.ciclismoLocal, w.place)) + `<div class="grid3">${numIn('hrAvg', 'FC média', 'bpm')}${numIn('hrMax', 'FC máx.', 'bpm')}${numIn('elevation', 'Elevação', 'm')}</div>`;
    case 'natacao': return field('Piscina', chips('pool', OPTIONS.piscina, w.pool)) + field('Estilo principal', chips('stroke', OPTIONS.estilo, w.stroke)) + `<div class="grid3">${numIn('hrAvg', 'FC média', 'bpm')}</div>`;
  }
  return '';
}

function renderCardio(ctx) {
  const { w, el } = ctx;
  const swim = w.type === 'natacao';
  const [h, m, s] = splitHMS(w.timeSec);
  const distKey = swim ? 'distanceM' : 'distanceKm';
  w.splits ||= [];
  el.innerHTML = `<div class="view-pad">
    ${headerCard(w)}
    <section class="card">
      <div class="grid2">
        <label class="field"><span>Distância (${swim ? 'metros' : 'km'})</span><input type="text" inputmode="decimal" data-f="${distKey}" data-num value="${dec(w[distKey])}" placeholder="${swim ? 'Ex.: 1500' : 'Ex.: 5,2'}"></label>
        <div class="field"><span>Tempo total</span><div class="hms">
          <input type="text" inputmode="numeric" data-t="h" value="${w.timeSec ? h : ''}" placeholder="h" aria-label="Horas"><i>:</i>
          <input type="text" inputmode="numeric" data-t="m" value="${w.timeSec ? m : ''}" placeholder="min" aria-label="Minutos"><i>:</i>
          <input type="text" inputmode="numeric" data-t="s" value="${w.timeSec ? s : ''}" placeholder="seg" aria-label="Segundos"></div></div>
      </div>
      <div class="calc" data-calc></div>
    </section>
    <section class="card">${cardioDetails(w)}</section>
    <section class="card"><div class="card-title"><h3>Parciais / intervalos</h3><small>opcional</small></div>
      <div data-splits></div><button class="btn small ghost" data-cact="add-split">+ Adicionar parcial</button></section>
    <section class="card">${rpeField(w)}${notesField(w)}<p class="hint" data-kcal></p></section>
    ${footer(w)}
  </div>`;

  const calc = () => {
    const box = el.querySelector('[data-calc]');
    const t = w.timeSec, items = [];
    if (swim) {
      if (t && w.distanceM) items.push(['Pace', fmtDuration(t / (w.distanceM / 100)) + ' /100 m']);
      const pool = parseInt(w.pool, 10);
      if (pool && w.distanceM) items.push(['Voltas', fmt(w.distanceM / pool, 1)]);
    } else {
      const p = paceKm(t, w.distanceKm), v = speedKmh(t, w.distanceKm);
      if (w.type === 'ciclismo') { if (v) items.push(['Velocidade média', fmt(v, 1) + ' km/h']); if (p) items.push(['Pace', fmtDuration(p) + ' /km']); }
      else { if (p) items.push(['Pace médio', fmtDuration(p) + ' /km']); if (v) items.push(['Velocidade', fmt(v, 1) + ' km/h']); }
    }
    box.innerHTML = items.length ? items.map(([l, v], k) => `<div class="calc-item${k === 0 ? ' main' : ''}"><span>${l}</span><b>${v}</b></div>`).join('')
      : '<p class="hint">Preencha distância e tempo para calcular o pace automaticamente.</p>';
  };
  calc();
  ctx.onField = f => { if (f === distKey || f === 'pool') { calc(); drawSplits(); } };

  el.querySelectorAll('[data-t]').forEach(inp => inp.addEventListener('input', () => {
    const v = k => parseInt(el.querySelector(`[data-t="${k}"]`).value, 10) || 0;
    const total = v('h') * 3600 + v('m') * 60 + v('s');
    w.timeSec = total || null;
    ctx.save(); calc();
    const k = el.querySelector('[data-kcal]'); if (k) k.innerHTML = kcalHint(w);
  }));

  // Parciais
  const sp = el.querySelector('[data-splits]');
  const splitPace = x => {
    if (!x.t || !x.d) return '';
    if (swim) return fmtDuration(x.t / (x.d / 100)) + ' /100 m';
    if (w.type === 'ciclismo') return fmt(x.d / (x.t / 3600), 1) + ' km/h';
    return fmtDuration(x.t / x.d) + ' /km';
  };
  function drawSplits() {
    sp.innerHTML = w.splits.map((x, k) => `<div class="split-row" data-sp="${k}"><span class="sp-n">${k + 1}</span>
      <input type="text" inputmode="decimal" data-spf="d" value="${dec(x.d)}" placeholder="${swim ? 'm' : 'km'}" aria-label="Distância da parcial">
      <input type="text" inputmode="numeric" data-spf="t" value="${x.t ? fmtDuration(x.t) : ''}" placeholder="m:ss" aria-label="Tempo da parcial">
      <span class="sp-pace">${splitPace(x)}</span><button class="set-del" data-cact="del-split" aria-label="Remover parcial">×</button></div>`).join('');
  }
  drawSplits();
  sp.addEventListener('input', e => {
    const inp = e.target.closest('[data-spf]'); if (!inp) return;
    const k = +inp.closest('[data-sp]').dataset.sp, x = w.splits[k];
    if (inp.dataset.spf === 'd') x.d = num(inp.value); else x.t = parseClock(inp.value);
    inp.closest('[data-sp]').querySelector('.sp-pace').textContent = splitPace(x);
    ctx.save();
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-cact]'); if (!b) return;
    if (b.dataset.cact === 'add-split') { const last = w.splits[w.splits.length - 1]; w.splits.push({ d: last?.d ?? (swim ? 100 : 1), t: null }); }
    else if (b.dataset.cact === 'del-split') w.splits.splice(+b.closest('[data-sp]').dataset.sp, 1);
    ctx.save(); drawSplits();
  });
}

// ---------------------------------------------------------------------- Outros (funcional, yoga, esportes...)
function renderOther(ctx) {
  const { w, el } = ctx;
  el.innerHTML = `<div class="view-pad">
    ${headerCard(w)}
    <section class="card">
      <div class="field"><span>Atividade</span>${chips('activity', OPTIONS.outroAtividade, w.activity)}</div>
      <label class="field"><span>Ou digite outra</span><input type="text" data-f="activity" value="${esc(w.activity || '')}" placeholder="Ex.: Muay thai" maxlength="60"></label>
      <div class="grid2">
        <label class="field"><span>Duração (min)</span><input type="text" inputmode="numeric" data-f="durationMin" data-num value="${w.durationMin ?? ''}" placeholder="Ex.: 50"></label>
        <label class="field"><span>FC média (bpm)</span><input type="text" inputmode="numeric" data-f="hrAvg" data-num value="${w.hrAvg ?? ''}"></label>
      </div>
      <div class="field"><span>Intensidade</span>${chips('intensity', OPTIONS.intensidade, w.intensity)}</div>
    </section>
    <section class="card">${rpeField(w)}${notesField(w)}<p class="hint" data-kcal></p></section>
    ${footer(w)}
  </div>`;
  ctx.onField = f => {
    if (f === 'activity') el.querySelectorAll('[data-chips="activity"] .chip').forEach(c => c.classList.toggle('on', c.dataset.v === w.activity));
  };
}
