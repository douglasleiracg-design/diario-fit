// Tela "Hoje": resumo do dia (calorias, macros, água, treinos e refeições).
import * as store from '../store.js';
import { fmt, navigate } from '../util.js';
import { state, meter, dateNav, bindDateNav, waterCard, bindWater, emptyState, ICONS } from '../ui.js';
import { MEALS, sumNutrients, foodsOfDay, activeTargets } from '../foods.js';
import { estimateKcal } from '../exercises.js';
import { workoutItem, bindWorkoutItems, openNewWorkoutSheet } from './workouts.js';

export function render(el) {
  const date = state.date;
  const t = activeTargets();
  const foods = foodsOfDay(date);
  const tot = sumNutrients(foods);
  const workouts = store.query('workout', w => w.date === date).sort((a, b) => a.createdAt - b.createdAt);
  const weight = store.getProfile().weightKg;
  const burned = workouts.reduce((a, w) => a + (estimateKcal(w, weight) || 0), 0);

  const kcalCard = t ? (() => {
    const left = t.kcal - tot.kcal;
    return `<section class="card">
      <div class="card-title"><h3>Calorias</h3>${t.manual ? '<small>meta personalizada</small>' : ''}</div>
      <div class="hero"><b>${fmt(tot.kcal)}</b><span>kcal consumidas</span></div>
      ${meter({ label: 'Meta do dia', value: tot.kcal, target: t.kcal, unit: 'kcal' })}
      <p class="hint">${left >= 0 ? `Restam <b>${fmt(left)} kcal</b> para a meta.` : `<b>${fmt(-left)} kcal</b> acima da meta.`}
      ${burned ? ` Gasto estimado nos treinos: ~${fmt(burned)} kcal.` : ''}</p>
    </section>
    <section class="card">
      <div class="card-title"><h3>Macronutrientes</h3></div>
      ${meter({ label: 'Proteínas', value: tot.prot, target: t.prot, unit: 'g', kind: 'min' })}
      ${meter({ label: 'Carboidratos', value: tot.carb, target: t.carb, unit: 'g' })}
      ${meter({ label: 'Açúcares totais', value: tot.acucar, unit: 'g', dec: 1, missing: tot.missing.acucar, missingNote: false })}
      ${meter({ label: 'Açúcares adicionados', value: tot.acucarAd, target: t.acucarAd, unit: 'g', dec: 1, missing: tot.missing.acucarAd, targetLabel: 'máx. ' })}
      ${meter({ label: 'Gorduras', value: tot.gord, target: t.gord, unit: 'g' })}
      ${meter({ label: 'Fibras', value: tot.fibra, target: t.fibra, unit: 'g', dec: 1, kind: 'min' })}
      ${meter({ label: 'Sódio', value: tot.sodio, target: t.sodio || 2000, unit: 'mg' })}
    </section>`;
  })() : `<section class="card highlight">
      <div class="card-title"><h3>Defina suas metas</h3></div>
      <p>Informe peso, altura, idade e objetivo para o app calcular suas metas de calorias e macronutrientes — ou digite as metas do seu nutricionista.</p>
      <div class="hero small"><b>${fmt(tot.kcal)}</b><span>kcal consumidas hoje</span></div>
      <button class="btn primary block mt" data-go="#/ajustes">Definir metas</button>
    </section>`;

  const mealRows = MEALS.map(m => {
    const items = foods.filter(f => f.meal === m.id);
    const k = sumNutrients(items).kcal;
    return `<button class="list-item" data-go="#/comida"><span class="li-main"><b>${m.label}</b><small>${items.length ? items.map(i => i.name.split(',')[0]).slice(0, 3).join(', ') + (items.length > 3 ? '…' : '') : 'Nada registrado'}</small></span><span class="li-val">${items.length ? fmt(k) + ' kcal' : ''}</span></button>`;
  }).join('');

  el.innerHTML = `<div class="view-pad">
    ${dateNav(date)}
    ${kcalCard}
    <section class="card">
      <div class="card-title"><h3>Treinos</h3></div>
      <div class="list" data-wlist>${workouts.length ? workouts.map(workoutItem).join('') : emptyState('Nenhum treino neste dia.')}</div>
      <button class="btn primary-soft block mt" data-newworkout>${ICONS.plus}<span>Registrar treino</span></button>
    </section>
    <section class="card">
      <div class="card-title"><h3>Refeições</h3></div>
      <div class="list">${mealRows}</div>
      <button class="btn primary-soft block mt" data-go="#/comida">${ICONS.plus}<span>Adicionar alimento</span></button>
    </section>
    ${waterCard(date, t?.aguaMl)}
  </div>`;

  bindDateNav(el, () => render(el));
  bindWater(el, date);
  bindWorkoutItems(el.querySelector('[data-wlist]'));
  el.querySelector('[data-newworkout]').addEventListener('click', () => openNewWorkoutSheet(date));
  el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)));
}
