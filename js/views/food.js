// Tela de alimentação: refeições do dia, busca (TACO + IBGE), quantidades, alimentos próprios e medidas caseiras.
import * as store from '../store.js';
import { esc, fmt, num, addDays, openSheet, confirmSheet, toast, fmtDateShort } from '../util.js';
import { state, dateNav, bindDateNav, waterCard, bindWater, emptyState, ICONS } from '../ui.js';
import {
  MEALS, mealLabel, NUTRIENTS, getFood, getMeta, saveMeta, portionsFor, searchFoods, recentRefs, lastGramsFor,
  favoriteFoods, myFoods, scale, sumNutrients, foodsOfDay, activeTargets, sourceLabel,
} from '../foods.js';

const dec = v => (v == null || v === '' ? '' : String(Math.round(v * 100) / 100).replace('.', ','));

function defaultMeal() {
  const h = new Date().getHours();
  return h < 10 ? 'cafe' : h < 12 ? 'lanche1' : h < 15 ? 'almoco' : h < 18 ? 'lanche2' : h < 21 ? 'jantar' : 'ceia';
}

export function render(el) {
  const date = state.date;
  const foods = foodsOfDay(date);
  const tot = sumNutrients(foods);
  const t = activeTargets();
  const star = k => (tot.missing[k] ? '*' : '');
  const stat = (label, v, target, unit, d = 0, k = '') => `<div class="stat"><span>${label} (${unit})</span><b>${fmt(v, d)}${star(k)}${target ? `<small> / ${fmt(target)}</small>` : ''}</b></div>`;
  const missingSugar = tot.missing.acucar;

  const meals = MEALS.map(m => {
    const items = foods.filter(f => f.meal === m.id);
    const sub = sumNutrients(items);
    return `<section class="card meal" data-meal="${m.id}">
      <div class="card-title"><h3>${m.label}</h3><span class="meal-kcal">${items.length ? fmt(sub.kcal) + ' kcal' : ''}</span>
        <button class="icon-btn" data-meal-menu="${m.id}" aria-label="Opções de ${m.label}">${ICONS.more}</button></div>
      ${items.length ? `<div class="list">${items.map(it => {
        const n = scale(it.per100, it.grams);
        return `<button class="list-item" data-entry="${esc(it.id)}">
          <span class="li-main"><b>${esc(it.name)}</b><small>${esc(qtyText(it))} · P ${fmt(n.prot, 1)} · C ${fmt(n.carb, 1)} · G ${fmt(n.gord, 1)} · Açúc. ${n.acucar == null ? 'n/d' : fmt(n.acucar, 1)}</small></span>
          <span class="li-val">${fmt(n.kcal)} kcal</span></button>`;
      }).join('')}</div>
          <p class="meal-macros">P ${fmt(sub.prot, 1)} g · C ${fmt(sub.carb, 1)} g · G ${fmt(sub.gord, 1)} g · Açúcares ${fmt(sub.acucar, 1)}${sub.missing.acucar ? '*' : ''} g · Fibras ${fmt(sub.fibra, 1)} g</p>` : ''}
      <button class="btn small primary-soft" data-add="${m.id}">${ICONS.plus}<span>Adicionar</span></button>
    </section>`;
  }).join('');

  el.innerHTML = `<div class="view-pad">
    ${dateNav(date)}
    <section class="card">
      <div class="card-title"><h3>Total do dia</h3><button class="btn small ghost" data-details>Todos os nutrientes</button></div>
      <div class="stats cols2">
        ${stat('Calorias', tot.kcal, t?.kcal, 'kcal')}
        ${stat('Proteínas', tot.prot, t?.prot, 'g')}
        ${stat('Carboidratos', tot.carb, t?.carb, 'g')}
        ${stat('Gorduras', tot.gord, t?.gord, 'g')}
        ${stat('Açúcares totais', tot.acucar, null, 'g', 1, 'acucar')}
        ${stat('Açúcares adicionados', tot.acucarAd, t?.acucarAd, 'g', 1, 'acucarAd')}
      </div>
      ${missingSugar ? `<p class="hint">* Parcial: ${missingSugar} ite${missingSugar === 1 ? 'm' : 'ns'} sem informação de açúcar (a tabela TACO não mede açúcares). Para ter o valor, prefira alimentos marcados como IBGE ou cadastre pelo rótulo.</p>` : ''}
    </section>
    ${meals}
    ${waterCard(date, t?.aguaMl)}
  </div>`;

  bindDateNav(el, () => render(el));
  bindWater(el, date);
  el.querySelector('[data-details]').addEventListener('click', () => nutrientsSheet(date));
  el.firstElementChild.addEventListener('click', e => {
    const add = e.target.closest('[data-add]'); if (add) return openAddFood(date, add.dataset.add);
    const ent = e.target.closest('[data-entry]'); if (ent) { const rec = store.get(ent.dataset.entry); if (rec) openQtySheet({ entry: rec }); return; }
    const mm = e.target.closest('[data-meal-menu]'); if (mm) mealMenu(date, mm.dataset.mealMenu);
  });
}

function qtyText(it) {
  if (it.unit && it.unit !== 'g') return `${dec(it.qty)} × ${it.unit} (${fmt(it.grams)} g)`;
  return `${fmt(it.grams)} g`;
}

// ---------- Detalhes de nutrientes do dia ----------
function nutrientsSheet(date) {
  const tot = sumNutrients(foodsOfDay(date));
  const t = activeTargets() || {};
  openSheet(`<div class="sheet-body"><h2>Nutrientes — ${esc(fmtDateShort(date))}</h2>
    <table class="table"><thead><tr><th>Nutriente</th><th>Total</th><th>Meta</th></tr></thead><tbody>
    ${NUTRIENTS.map(n => `<tr><td>${n.label}</td><td>${fmt(tot[n.k], n.dec)}${tot.missing[n.k] ? '*' : ''} ${n.unit}</td><td>${t[n.k] ? (n.k === 'acucarAd' || n.k === 'sodio' ? 'máx. ' : '') + fmt(t[n.k]) + ' ' + n.unit : '–'}</td></tr>`).join('')}
    </tbody></table>
    ${NUTRIENTS.some(n => tot.missing[n.k]) ? '<p class="hint">* Valor parcial: alguns itens do dia não têm esse nutriente na tabela de origem.</p>' : ''}
    <p class="hint">Fontes: TACO (NEPA/UNICAMP), IBGE — Tabelas de Composição Nutricional dos Alimentos Consumidos no Brasil (POF 2008-2009) e alimentos cadastrados por você.</p>
    <button class="btn primary block mt" data-close>Fechar</button></div>`);
}

// ---------- Menu da refeição (copiar de ontem, limpar) ----------
function mealMenu(date, meal) {
  const y = addDays(date, -1);
  const yItems = foodsOfDay(y).filter(f => f.meal === meal);
  const items = foodsOfDay(date).filter(f => f.meal === meal);
  const s = openSheet(`<div class="sheet-body"><h2>${esc(mealLabel(meal))}</h2><div class="list">
    <button class="list-item" data-mm="copy" ${yItems.length ? '' : 'disabled'}><span class="li-main"><b>Copiar de ontem</b><small>${yItems.length ? `${yItems.length} ite${yItems.length === 1 ? 'm' : 'ns'}: ${esc(yItems.map(i => i.name.split(',')[0]).join(', '))}` : 'Nada registrado ontem nesta refeição'}</small></span></button>
    <button class="list-item" data-mm="copyday"><span class="li-main"><b>Copiar o dia inteiro de ontem</b><small>Todas as refeições de ${esc(fmtDateShort(y))}</small></span></button>
    ${items.length ? `<button class="list-item danger" data-mm="clear"><span class="li-main"><b>Limpar esta refeição</b></span></button>` : ''}
  </div></div>`);
  s.el.addEventListener('click', async e => {
    const b = e.target.closest('[data-mm]'); if (!b || b.disabled) return;
    const strip = ({ id, createdAt, updatedAt, ...rest }) => ({ ...rest, date });
    if (b.dataset.mm === 'copy') { await store.saveMany(yItems.map(strip)); toast(`${yItems.length} ite${yItems.length === 1 ? 'm copiado' : 'ns copiados'}`); }
    if (b.dataset.mm === 'copyday') {
      const all = foodsOfDay(y);
      if (!all.length) { toast('Nada registrado ontem'); return; }
      await store.saveMany(all.map(strip)); toast(`${all.length} itens copiados de ontem`);
    }
    if (b.dataset.mm === 'clear') {
      s.close();
      if (!await confirmSheet(`Apagar os ${items.length} itens de ${mealLabel(meal)}?`, { ok: 'Apagar', danger: true })) return;
      for (const it of items) await store.remove(it.id);
      toast('Refeição limpa', { action: 'Desfazer', onAction: () => store.saveMany(items.map(({ deleted, ...r }) => r)) });
      return;
    }
    s.close();
  });
}

// ---------- Busca de alimentos ----------
export function openAddFood(date, meal = defaultMeal()) {
  let tab = 'recentes';
  const s = openSheet(`<div class="sheet-body">
    <h2>Adicionar em ${esc(mealLabel(meal))}</h2>
    <input type="search" class="input" data-q placeholder="Buscar alimento (ex.: arroz, frango, banana)" autocomplete="off">
    <div class="chips mt" data-tabs>
      <button class="chip on" data-tab="recentes">Recentes</button><button class="chip" data-tab="favoritos">Favoritos</button><button class="chip" data-tab="meus">Meus alimentos</button>
    </div>
    <div class="list" data-res></div>
    <button class="btn ghost block mt" data-newfood>+ Cadastrar alimento (rótulo / receita)</button>
  </div>`, { className: 'tall' });
  const q = s.el.querySelector('[data-q]'), res = s.el.querySelector('[data-res]');
  const item = f => {
    const fav = getMeta(f.ref).fav;
    return `<button class="list-item" data-ref="${esc(f.ref)}"><span class="li-main"><b>${fav ? '<span class="fav">★</span> ' : ''}${esc(f.name)}</b>
      <small>${esc(sourceLabel(f))} · por 100 g: ${fmt(f.per100.kcal)} kcal · açúcares ${f.per100.acucar == null ? 'n/d' : fmt(f.per100.acucar, 1) + ' g'}</small></span>${ICONS.plus}</button>`;
  };
  const draw = () => {
    const text = q.value.trim();
    s.el.querySelector('[data-tabs]').hidden = !!text;
    let list;
    if (text) list = searchFoods(text);
    else if (tab === 'recentes') list = recentRefs().map(getFood).filter(Boolean);
    else if (tab === 'favoritos') list = favoriteFoods();
    else list = myFoods();
    const emptyMsg = text ? 'Nenhum alimento encontrado. Tente outra palavra (ex.: "pão" em vez de "pãozinho") ou cadastre o alimento.'
      : tab === 'recentes' ? 'Os alimentos que você registrar aparecerão aqui. Digite acima para buscar entre mais de 2.000 alimentos (tabelas TACO e IBGE).'
        : tab === 'favoritos' ? 'Toque na ★ de um alimento para marcá-lo como favorito.' : 'Cadastre alimentos industrializados (usando o rótulo) ou receitas suas.';
    res.innerHTML = list.length ? list.map(item).join('') : emptyState(emptyMsg);
  };
  draw();
  setTimeout(() => q.focus(), 300);
  q.addEventListener('input', draw);
  s.el.querySelector('[data-tabs]').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    tab = b.dataset.tab; q.value = '';
    s.el.querySelectorAll('[data-tab]').forEach(c => c.classList.toggle('on', c === b)); draw();
  });
  res.addEventListener('click', e => {
    const b = e.target.closest('[data-ref]'); if (!b) return;
    const food = getFood(b.dataset.ref);
    if (food) openQtySheet({ food, date, meal, onDone: () => s.close() });
  });
  s.el.querySelector('[data-newfood]').addEventListener('click', () => customFoodSheet({ name: q.value.trim(), onSaved: f => openQtySheet({ food: f, date, meal, onDone: () => s.close() }) }));
}

// ---------- Quantidade (adicionar ou editar um item) ----------
function openQtySheet({ food, date, meal, entry, onDone }) {
  if (entry) { food = getFood(entry.ref) || { ref: entry.ref, name: entry.name, sub: '', per100: entry.per100, source: '' }; date = entry.date; meal = entry.meal; }
  const per100 = entry ? entry.per100 : food.per100;
  let portions = portionsFor(food);
  const last = entry ? { qty: entry.qty, unit: entry.unit, grams: entry.grams } : lastGramsFor(food.ref);
  let unit = 'g', qty = 100;
  if (last) {
    const pi = portions.findIndex(p => p.label === last.unit);
    if (last.unit && last.unit !== 'g' && pi >= 0) { unit = 'p' + pi; qty = last.qty; } else { unit = 'g'; qty = last.grams; }
  }
  const unitOptions = () => `<option value="g">gramas (g) / ml</option>` + portions.map((p, i) => `<option value="p${i}">${esc(p.label)} (${fmt(p.g, 1)} g)</option>`).join('');
  const s = openSheet(`<div class="sheet-body">
    <div class="row between start"><div><h2 class="food-name">${esc(food.name)}</h2><small class="muted">${esc(sourceLabel(food))}</small></div>
      <button class="icon-btn fav-btn" data-fav aria-label="Favorito">${getMeta(food.ref).fav ? ICONS.star : ICONS.starO}</button></div>
    <div class="qty-row mt">
      <input type="text" inputmode="decimal" class="input qty" data-qty value="${dec(qty)}" aria-label="Quantidade">
      <select class="input" data-unit aria-label="Unidade">${unitOptions()}</select>
    </div>
    <div class="chips mt" data-quick>${[50, 100, 150, 200, 250].map(g => `<button class="chip" data-g="${g}">${g} g</button>`).join('')}</div>
    <div class="nutri-preview" data-prev></div>
    ${per100.acucar == null ? `<p class="hint">n/d = não informado. ${food.source === 'TACO' ? 'A tabela TACO não mede açúcares. Para ter o açúcar, busque o mesmo alimento marcado como IBGE.' : food.custom ? 'Toque em "Editar alimento" e preencha os açúcares do rótulo.' : ''}</p>` : ''}
    <label class="field"><span>Refeição</span><select class="input" data-meal>${MEALS.map(m => `<option value="${m.id}"${m.id === meal ? ' selected' : ''}>${m.label}</option>`).join('')}</select></label>
    <button class="btn ghost small" data-addportion>+ Medida caseira (ex.: 1 colher = 25 g)</button>
    <div class="row gap mt-lg">
      ${entry ? `<button class="btn danger-ghost" data-del>${ICONS.trash}<span>Excluir</span></button>` : ''}
      ${food.custom ? `<button class="btn ghost" data-editfood>Editar alimento</button>` : ''}
      <button class="btn primary grow" data-ok>${entry ? 'Salvar' : 'Adicionar'}</button>
    </div>
  </div>`);
  const qIn = s.el.querySelector('[data-qty]'), uSel = s.el.querySelector('[data-unit]'), prev = s.el.querySelector('[data-prev]');
  uSel.value = unit;
  const grams = () => {
    const q = num(qIn.value) || 0;
    if (uSel.value === 'g') return q;
    const p = portions[+uSel.value.slice(1)]; return p ? q * p.g : q;
  };
  const upd = () => {
    const g = grams(), n = scale(per100, g);
    const v = (x, d, u) => (x == null ? '<i class="nd">n/d</i>' : `${fmt(x, d)} ${u}`);
    prev.innerHTML = `<div class="np-main"><b>${fmt(n.kcal)}</b><span>kcal</span></div>
      <div class="np-grid"><div><span>Proteínas</span><b>${v(n.prot, 1, 'g')}</b></div><div><span>Carboidratos</span><b>${v(n.carb, 1, 'g')}</b></div>
      <div><span>Açúcares</span><b>${v(n.acucar, 1, 'g')}</b></div><div><span>Açúc. adic.</span><b>${v(n.acucarAd, 1, 'g')}</b></div>
      <div><span>Gorduras</span><b>${v(n.gord, 1, 'g')}</b></div><div><span>Fibras</span><b>${v(n.fibra, 1, 'g')}</b></div>
      <div><span>Sódio</span><b>${v(n.sodio, 0, 'mg')}</b></div><div><span>Peso</span><b>${fmt(g, 1)} g</b></div></div>`;
    s.el.querySelector('[data-quick]').hidden = uSel.value !== 'g';
  };
  upd();
  qIn.addEventListener('input', upd);
  qIn.addEventListener('focus', () => qIn.select());
  uSel.addEventListener('change', () => { if (uSel.value !== 'g' && (num(qIn.value) || 0) > 20) qIn.value = '1'; upd(); });
  s.el.querySelector('[data-quick]').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (b) { qIn.value = b.dataset.g; upd(); } });
  s.el.querySelector('[data-fav]').addEventListener('click', async e => {
    const fav = !getMeta(food.ref).fav; await saveMeta(food.ref, { fav });
    e.currentTarget.innerHTML = fav ? ICONS.star : ICONS.starO; toast(fav ? 'Adicionado aos favoritos' : 'Removido dos favoritos');
  });
  s.el.querySelector('[data-addportion]').addEventListener('click', () => {
    const p = openSheet(`<div class="sheet-body"><h2>Nova medida caseira</h2><p class="hint">Para: ${esc(food.name)}. Pese uma vez na balança e o app lembra para sempre.</p>
      <label class="field"><span>Nome da medida</span><input class="input" data-pl placeholder="Ex.: 1 colher de sopa cheia, 1 fatia, 1 unidade média"></label>
      <label class="field"><span>Quanto pesa (g)</span><input class="input" data-pg inputmode="decimal" placeholder="Ex.: 25"></label>
      <button class="btn primary block mt" data-ok>Salvar medida</button></div>`);
    p.el.querySelector('[data-ok]').addEventListener('click', async () => {
      const label = p.el.querySelector('[data-pl]').value.trim(), g = num(p.el.querySelector('[data-pg]').value);
      if (!label || !g) return toast('Preencha o nome e o peso da medida');
      const meta = getMeta(food.ref);
      await saveMeta(food.ref, { portions: [...(meta.portions || []), { label, g }] });
      portions = portionsFor(food);
      uSel.innerHTML = unitOptions(); uSel.value = 'p' + (portions.length - 1); qIn.value = '1'; upd();
      p.close();
    });
  });
  s.el.querySelector('[data-editfood]')?.addEventListener('click', () => customFoodSheet({ existing: food.custom, onSaved: () => { s.close(); onDone?.(); } }));
  s.el.querySelector('[data-del]')?.addEventListener('click', async () => {
    const backup = { ...entry };
    await store.remove(entry.id); s.close();
    toast('Item removido', { action: 'Desfazer', onAction: () => store.save(backup) });
  });
  s.el.querySelector('[data-ok]').addEventListener('click', async () => {
    const g = grams();
    if (!g || g <= 0) return toast('Informe a quantidade');
    const isG = uSel.value === 'g';
    const rec = {
      ...(entry || {}), kind: 'food', date, meal: s.el.querySelector('[data-meal]').value, ref: food.ref, name: food.name,
      grams: Math.round(g * 10) / 10, qty: num(qIn.value), unit: isG ? 'g' : portions[+uSel.value.slice(1)].label,
      per100, // ao editar, mantém os valores gravados no registro original
    };
    await store.save(rec);
    s.close(); onDone?.();
    if (!entry) toast(`${food.name.split(',')[0]} adicionado · ${fmt(scale(rec.per100, rec.grams).kcal)} kcal`);
  });
}

// ---------- Alimento próprio (rótulo de industrializado ou receita) ----------
function customFoodSheet({ name = '', existing = null, onSaved } = {}) {
  const ex = existing;
  const base = ex?.basisG || 100;
  const val = k => (ex && ex.per100[k] != null ? dec(ex.per100[k] * base / 100) : '');
  // Mesma ordem da tabela nutricional dos rótulos brasileiros (IN 75/2020)
  const fields = [['kcal', 'Valor energético (kcal)'], ['carb', 'Carboidratos (g)'], ['acucar', 'Açúcares totais (g)'], ['acucarAd', 'Açúcares adicionados (g)'],
    ['prot', 'Proteínas (g)'], ['gord', 'Gorduras totais (g)'], ['satur', 'Gorduras saturadas (g)'], ['trans', 'Gorduras trans (g)'], ['fibra', 'Fibra alimentar (g)'], ['sodio', 'Sódio (mg)']];
  const s = openSheet(`<div class="sheet-body">
    <h2>${ex ? 'Editar alimento' : 'Cadastrar alimento'}</h2>
    <p class="hint">Copie os valores da tabela nutricional do rótulo, na mesma ordem. Se o rótulo não trouxer açúcares ou gordura trans (rótulos antigos), deixe em branco: o app mostra "não informado" em vez de zero. Para uma receita caseira, some os ingredientes e informe o peso total pronto.</p>
    <label class="field"><span>Nome</span><input class="input" data-name value="${esc(ex?.name || name)}" maxlength="80" placeholder="Ex.: Whey protein baunilha"></label>
    <label class="field"><span>Marca (opcional)</span><input class="input" data-brand value="${esc(ex?.brand || '')}" maxlength="60"></label>
    <label class="field"><span>Os valores abaixo são para uma porção de (g ou ml)</span><input class="input" data-basis inputmode="decimal" value="${dec(base)}"></label>
    <div class="grid2">${fields.map(([k, l]) => `<label class="field"><span>${l}</span><input class="input" inputmode="decimal" data-n="${k}" value="${val(k)}"></label>`).join('')}</div>
    <label class="field"><span>Nome da porção (opcional)</span><input class="input" data-plabel value="${esc(ex?.portions?.[0]?.label || '')}" placeholder="Ex.: 1 scoop, 1 barra, 1 fatia"></label>
    <div class="row gap mt-lg">
      ${ex ? `<button class="btn danger-ghost" data-del>${ICONS.trash}<span>Excluir</span></button>` : ''}
      <button class="btn primary grow" data-ok>Salvar</button></div>
  </div>`);
  s.el.querySelector('[data-ok]').addEventListener('click', async () => {
    const nm = s.el.querySelector('[data-name]').value.trim();
    const basis = num(s.el.querySelector('[data-basis]').value);
    if (!nm) return toast('Digite o nome do alimento');
    if (!basis || basis <= 0) return toast('Informe o tamanho da porção em gramas');
    const per100 = {};
    const OPTIONAL = ['acucar', 'acucarAd', 'trans']; // em branco = não informado no rótulo
    s.el.querySelectorAll('[data-n]').forEach(i => {
      const v = num(i.value);
      if (v == null && OPTIONAL.includes(i.dataset.n)) return;
      per100[i.dataset.n] = (v || 0) * 100 / basis;
    });
    if (!per100.kcal && (per100.prot || per100.carb || per100.gord)) per100.kcal = per100.prot * 4 + per100.carb * 4 + per100.gord * 9;
    const plabel = s.el.querySelector('[data-plabel]').value.trim();
    const rec = await store.save({ ...(ex || {}), kind: 'customFood', name: nm, brand: s.el.querySelector('[data-brand]').value.trim(), per100, basisG: basis, portions: plabel ? [{ label: plabel, g: basis }] : [] });
    s.close();
    toast('Alimento salvo');
    const f = getFood('custom:' + rec.id);
    if (f) onSaved?.(f);
  });
  s.el.querySelector('[data-del]')?.addEventListener('click', async () => {
    s.close();
    if (!await confirmSheet(`Excluir "${ex.name}" da sua lista? Os registros antigos continuam com os valores salvos.`, { ok: 'Excluir', danger: true })) return;
    await store.remove(ex.id); toast('Alimento excluído');
  });
}
