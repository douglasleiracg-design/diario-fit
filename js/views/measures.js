// Tela "Medidas": peso, composição corporal e circunferências ao longo do tempo.
import * as store from '../store.js';
import { esc, fmt, num, toast, todayISO, addDays, fmtDateShort, fmtDM, fmtSigned, openSheet, confirmSheet, parseISO } from '../util.js';
import { ICONS } from '../ui.js';
import {
  GROUPS, MEASURES, DERIVED, METRICS, metricDef, listMeasures, series, snapshot, snapshotFrom, derived,
  saveMeasure, updateProfileWeight, getGoal, saveGoal, classifyIMC, classifyRCE, classifyRCQ,
} from '../body.js';
import { lineChart } from '../chart.js';

// Escolhas da tela (continuam valendo quando a tela é redesenhada)
const ui = { metric: 'peso', range: 'all', from: null, to: null, table: false };
const RANGES = [{ id: '30', label: '1 mês' }, { id: '90', label: '3 meses' }, { id: '180', label: '6 meses' }, { id: '365', label: '1 ano' }, { id: 'all', label: 'Tudo' }];
const TARGET_KEYS = ['peso', 'gordura', 'cintura', 'abdomen'];

const dec = v => (v == null || v === '' ? '' : String(v).replace('.', ','));
const unitTxt = m => (m.unit ? (m.unit === '%' ? '%' : ' ' + m.unit) : '');
const fv = (m, v) => (v == null ? '–' : fmt(v, m.dec) + unitTxt(m));
const days = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const statusTag = c => (c ? `<span class="status ${c.ok ? 'good' : 'warn'}"><i aria-hidden="true">${c.ok ? '✓' : '▲'}</i> ${esc(c.txt)}</span>` : '');

export function render(el) {
  const p = store.getProfile();
  const ms = listMeasures();
  if (!ms.length) {
    el.innerHTML = `<div class="view-pad">
      <section class="card">
        <div class="card-title"><h3>Suas medidas corporais</h3></div>
        <p class="hint">Registre o peso, a % de gordura e as circunferências (cintura, braços, coxas…) de tempos em tempos. O ideal é medir a cada 2 a 4 semanas, sempre nas mesmas condições.</p>
        <p class="hint">O app monta o gráfico de evolução de cada medida, compara qualquer data com a atual e calcula IMC, relação cintura/altura e uma estimativa da % de gordura.</p>
        <button class="btn primary block mt" data-new>${ICONS.plus} Registrar primeiras medidas</button>
      </section>
      ${tipsCard()}
    </div>`;
    el.querySelector('[data-new]').onclick = () => openForm();
    return;
  }

  const goal = getGoal(), alvos = goal.alvos || {};
  const snap = snapshot().values, dv = derived(snap, p);

  // ---- Resumo: o peso é o número principal da tela
  const ws = series('peso', p), lastW = ws.at(-1), firstW = ws[0];
  let heroHTML = '<p class="hint">Ainda sem peso registrado.</p>';
  if (lastW) {
    const sub = ws.length > 1 ? ` · ${fmtSigned(lastW.v - firstW.v, 1)} kg desde ${fmtDM(firstW.date)}` : '';
    let meta = '';
    if (alvos.peso) {
      const falta = lastW.v - alvos.peso;
      meta = `<span>Meta ${fmt(alvos.peso, 1)} kg · ${Math.abs(falta) < 0.05 ? '✓ meta atingida' : `faltam ${fmt(Math.abs(falta), 1)} kg`}</span>`;
    }
    heroHTML = `<div class="hero"><b>${fmt(lastW.v, 1)}<small> kg</small></b><span>Peso em ${esc(fmtDateShort(lastW.date))}${sub}</span>${meta}</div>`;
  }
  const tile = (label, k, v, unit, d) => {
    if (v == null) return '';
    const s = series(k, p);
    const delta = s.length > 1 ? `<small>${fmtSigned(s.at(-1).v - s[0].v, d)}${unit} desde ${fmtDM(s[0].date)}</small>` : '';
    return `<div class="stat"><span>${esc(label)}</span><b>${fmt(v, d)}${unit}</b>${delta}</div>`;
  };
  const tiles = [
    snap.gordura != null ? tile('Gordura', 'gordura', snap.gordura, '%', 1) : tile('Gordura (estimada)', 'gorduraEst', dv.gorduraEst, '%', 1),
    tile('Cintura', 'cintura', snap.cintura, ' cm', 1),
    tile('Abdômen', 'abdomen', snap.abdomen, ' cm', 1),
    tile('Massa magra', 'massaMagra', dv.massaMagra, ' kg', 1),
    tile('IMC', 'imc', dv.imc, '', 1),
  ].filter(Boolean).slice(0, 4).join('');

  el.innerHTML = `<div class="view-pad">
    <section class="card">
      <div class="card-title"><h3>Resumo</h3><button class="btn small ghost" data-targets>Metas</button></div>
      ${heroHTML}
      ${tiles ? `<div class="stats cols2">${tiles}</div>` : ''}
      <button class="btn primary block mt" data-new>${ICONS.plus} Registrar medidas</button>
    </section>

    <section class="card" data-evo></section>
    <section class="card" data-compare></section>
    <section class="card" data-indic></section>

    <section class="card flush">
      <div class="card-title pad"><h3>Histórico</h3><small>${ms.length} medição${ms.length === 1 ? '' : 'ões'}</small></div>
      <div class="list">${[...ms].reverse().map(historyItem).join('')}</div>
    </section>
    ${tipsCard()}
  </div>`;

  el.querySelector('[data-new]').onclick = () => openForm();
  el.querySelector('[data-targets]').onclick = openTargets;
  el.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openForm(store.get(b.dataset.edit))));

  // ---- Evolução (gráfico)
  const evo = el.querySelector('[data-evo]');
  let stopChart = () => { };
  const drawEvo = () => {
    stopChart();
    const avail = METRICS.filter(m => series(m.k, p).length);
    if (!avail.some(m => m.k === ui.metric)) ui.metric = avail[0].k;
    const m = metricDef(ui.metric);
    const all = series(m.k, p);
    const cut = ui.range === 'all' ? null : addDays(todayISO(), -Number(ui.range));
    const data = cut ? all.filter(d => d.date >= cut) : all;
    const target = TARGET_KEYS.includes(m.k) ? alvos[m.k] : null;
    const first = data[0], last = data.at(-1);
    evo.innerHTML = `<div class="card-title"><h3>Evolução</h3></div>
      <div class="chips scroll-x" data-metrics>${avail.map(x => `<button class="chip${x.k === m.k ? ' on' : ''}" data-m="${x.k}">${esc(x.short)}</button>`).join('')}</div>
      <div class="chips scroll-x" data-ranges>${RANGES.map(r => `<button class="chip small${r.id === ui.range ? ' on' : ''}" data-r="${r.id}">${r.label}</button>`).join('')}</div>
      <p class="chart-title">${esc(m.label)}${m.unit ? ` (${esc(m.unit)})` : ''}</p>
      ${data.length ? '<div data-chart></div>' : `<p class="empty">Nenhum registro de ${esc(m.label.toLowerCase())} neste período.</p>`}
      ${data.length > 1 ? `<p class="hint">De <b>${fv(m, first.v)}</b> (${fmtDM(first.date)}) para <b>${fv(m, last.v)}</b> (${fmtDM(last.date)}): <b>${fmtSigned(last.v - first.v, m.dec)}${unitTxt(m)}</b> em ${days(first.date, last.date)} dias.</p>` : ''}
      ${m.k === 'gorduraEst' ? '<p class="hint">Estimativa pela fórmula da Marinha dos EUA (pescoço, abdômen/cintura, quadril e altura). Margem de erro de 3 a 4 pontos: use para ver a tendência.</p>' : ''}
      ${data.length ? `<button class="btn small ghost mt" data-table>${ui.table ? 'Esconder valores' : 'Ver valores em tabela'}</button>
      ${ui.table ? `<table class="table mt"><thead><tr><th>Data</th><th>${esc(m.short)}</th><th>Variação</th></tr></thead><tbody>
        ${[...data].reverse().map((d, i, arr) => `<tr><td>${esc(fmtDateShort(d.date))}${d.date.slice(0, 4) !== todayISO().slice(0, 4) ? '/' + d.date.slice(2, 4) : ''}</td><td>${fv(m, d.v)}</td><td>${arr[i + 1] ? fmtSigned(d.v - arr[i + 1].v, m.dec) : '–'}</td></tr>`).join('')}
      </tbody></table>` : ''}` : ''}`;
    if (data.length) stopChart = lineChart(evo.querySelector('[data-chart]'), data, { name: m.label, unit: m.unit, dec: m.dec, target, minSpan: m.unit === '' ? (m.dec > 1 ? 0.05 : 1) : 2 });
    evo.querySelector('[data-metrics]').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { ui.metric = b.dataset.m; drawEvo(); } });
    evo.querySelector('[data-ranges]').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { ui.range = b.dataset.r; drawEvo(); } });
    evo.querySelector('[data-table]')?.addEventListener('click', () => { ui.table = !ui.table; drawEvo(); });
    evo.querySelector('[data-metrics] .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  drawEvo();

  // ---- Comparar duas datas
  const cmp = el.querySelector('[data-compare]');
  const drawCompare = () => {
    const dates = ms.map(m => m.date);
    // Sem escolha do usuário: primeira e última medição (acompanha as medições novas)
    let from = dates.includes(ui.from) ? ui.from : dates[0], to = dates.includes(ui.to) ? ui.to : dates.at(-1);
    if (from > to) [from, to] = [to, from];
    const opt = sel => dates.map(d => `<option value="${d}"${d === sel ? ' selected' : ''}>${esc(fmtDateShort(d))}/${d.slice(2, 4)}</option>`).join('');
    const A = snapshotFrom(from), B = snapshot(to, from);
    const dA = derived(A.values, p), dB = derived(B.values, p);
    let approx = false;
    const rows = [];
    for (const m of MEASURES) {
      const a = A.values[m.k], b = B.values[m.k];
      if (a == null && b == null) continue;
      if ((a != null && A.dates[m.k] !== from) || (b != null && B.dates[m.k] !== to)) approx = true;
      rows.push(`<tr><td>${esc(m.short)}</td><td>${fv(m, a)}</td><td>${fv(m, b)}</td><td>${a != null && b != null && A.dates[m.k] !== B.dates[m.k] ? fmtSigned(b - a, m.dec) : '–'}</td></tr>`);
    }
    for (const m of DERIVED) {
      const a = dA[m.k], b = dB[m.k];
      if (a == null && b == null) continue;
      rows.push(`<tr class="derived"><td>${esc(m.short)}</td><td>${fv(m, a)}</td><td>${fv(m, b)}</td><td>${a != null && b != null ? fmtSigned(b - a, m.dec) : '–'}</td></tr>`);
    }
    cmp.innerHTML = `<div class="card-title"><h3>Comparar medições</h3></div>
      ${dates.length < 2 ? '<p class="hint">Na próxima medição, você poderá comparar as duas datas aqui.</p>' : `
      <div class="grid2"><label class="field"><span>De</span><select class="input" data-from>${opt(from)}</select></label>
      <label class="field"><span>Até</span><select class="input" data-to>${opt(to)}</select></label></div>
      <p class="hint">${days(from, to)} dias entre as duas medições.</p>
      <div class="table-wrap"><table class="table"><thead><tr><th>Medida</th><th>${fmtDM(from)}</th><th>${fmtDM(to)}</th><th>Variação</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table></div>
      ${approx ? '<p class="hint">Quando uma medida não foi feita no dia escolhido, o app usa a mais próxima dentro do período.</p>' : ''}`}`;
    // Escolher a primeira/última data volta ao modo automático
    cmp.querySelector('[data-from]')?.addEventListener('change', e => { ui.from = e.target.value === dates[0] ? null : e.target.value; drawCompare(); });
    cmp.querySelector('[data-to]')?.addEventListener('change', e => { ui.to = e.target.value === dates.at(-1) ? null : e.target.value; drawCompare(); });
  };
  drawCompare();

  // ---- Indicadores de saúde
  const ind = el.querySelector('[data-indic]');
  const need = [];
  if (!p.heightCm) need.push('a altura');
  if (!p.sex) need.push('o sexo');
  const bfMissing = !snap.pescoco || !(snap.abdomen ?? snap.cintura) || (p.sex === 'F' && !snap.quadril);
  ind.innerHTML = `<div class="card-title"><h3>Indicadores</h3><small>com as últimas medidas</small></div>
    <div class="list">
      ${indRow('IMC', dv.imc != null ? fmt(dv.imc, 1) : null, classifyIMC(dv.imc), 'Peso ÷ altura². Não diferencia músculo de gordura: em quem treina força, pode marcar "sobrepeso" sem excesso de gordura.')}
      ${indRow('Relação cintura/altura', dv.rce != null ? fmt(dv.rce, 2) : null, classifyRCE(dv.rce), 'Cintura ÷ altura. Abaixo de 0,50 indica menor risco cardiovascular.')}
      ${indRow('Relação cintura/quadril', dv.rcq != null ? fmt(dv.rcq, 2) : null, classifyRCQ(dv.rcq, p.sex), 'Referência da OMS para gordura abdominal.')}
      ${indRow('Gordura estimada (fita métrica)', dv.gorduraEst != null ? fmt(dv.gorduraEst, 1) + '%' : null, null, `Fórmula da Marinha dos EUA${snap.gordura != null ? `; a sua medição mais recente na balança/adipômetro é ${fmt(snap.gordura, 1)}%` : ''}. Erro típico de 3 a 4 pontos.`)}
      ${dv.massaMagra != null ? indRow('Massa magra / massa de gordura', `${fmt(dv.massaMagra, 1)} / ${fmt(dv.massaGorda, 1)} kg`, null, `Calculadas com ${snap.gordura != null ? 'a % de gordura medida' : 'a % de gordura estimada'}.`) : ''}
    </div>
    ${need.length ? `<p class="hint">Para calcular tudo, preencha ${need.join(' e ')} em Ajustes.</p>` : ''}
    ${bfMissing ? `<p class="hint">Para estimar a % de gordura, meça pescoço e ${p.sex === 'F' ? 'cintura e quadril' : 'abdômen'}.</p>` : ''}`;

  return () => stopChart();
}

function indRow(label, value, cls, help) {
  if (value == null) return '';
  return `<div class="list-item static"><span class="li-main"><b>${esc(label)}</b>${statusTag(cls)}<small>${esc(help)}</small></span><span class="li-val">${esc(value)}</span></div>`;
}

function historyItem(r) {
  const filled = MEASURES.filter(m => r[m.k] != null);
  const shown = filled.slice(0, 3).map(m => `${m.short} ${fv(m, r[m.k])}`).join(' · ');
  const more = filled.length > 3 ? ` · +${filled.length - 3}` : '';
  const yr = r.date.slice(0, 4) !== todayISO().slice(0, 4) ? '/' + r.date.slice(0, 4) : '';
  return `<button class="list-item" data-edit="${esc(r.id)}"><span class="li-main"><b>${esc(fmtDateShort(r.date))}${yr}</b><small>${esc(shown + more)}${r.note ? ' — ' + esc(r.note) : ''}</small></span>${ICONS.chevR}</button>`;
}

function tipsCard() {
  return `<details class="card tips"><summary><h3>Como medir com precisão</h3></summary>
    <ul>
      <li>Meça sempre no mesmo horário, de preferência ao acordar, em jejum e depois de ir ao banheiro.</li>
      <li>Use fita métrica flexível, rente à pele, sem apertar e paralela ao chão.</li>
      <li>Fique em pé e relaxado, respirando normalmente. Meça ao final de uma expiração, sem encolher a barriga.</li>
      <li>Meça duas vezes e anote a média. Diferenças de até 0,5 cm são normais.</li>
      <li>Braços e pernas: escolha um jeito (relaxado ou contraído) e mantenha sempre igual.</li>
      <li>Peso varia até 1 a 2 kg de um dia para o outro (água, sal, intestino). Olhe a tendência das semanas, não um dia isolado.</li>
      <li>Balança de bioimpedância: use sempre a mesma, nas mesmas condições (hidratação muda bastante o resultado).</li>
    </ul></details>`;
}

// ---------- Formulário de medidas ----------
export function openForm(rec) {
  if (!rec) rec = store.get('body:' + todayISO()); // já mediu hoje: abre para completar
  const editing = !!rec;
  const date0 = rec?.date || todayISO();
  const before = snapshot(addDays(date0, -1)).values; // última medida anterior, como referência
  const field = m => `<label class="field"><span>${esc(m.label)} (${esc(m.unit)})</span>
    <input class="input" type="text" inputmode="decimal" data-k="${m.k}" value="${dec(rec?.[m.k])}" placeholder="${before[m.k] != null ? 'antes: ' + fmt(before[m.k], m.dec) : ''}" autocomplete="off">
    <small class="field-tip">${esc(m.tip)}</small></label>`;
  const s = openSheet(`<div class="sheet-body">
    <h2>${editing ? 'Medidas de ' + esc(fmtDateShort(rec.date)) : 'Registrar medidas'}</h2>
    <p class="hint">Preencha só o que você mediu. Use vírgula ou ponto nos decimais.</p>
    <label class="field"><span>Data</span><input class="input" type="date" data-date value="${date0}" max="${todayISO()}"></label>
    <p class="hint" data-datewarn hidden></p>
    ${GROUPS.map(g => `<h4 class="form-group">${esc(g.label)}</h4><div class="grid2">${MEASURES.filter(m => m.g === g.id).map(field).join('')}</div>`).join('')}
    <label class="field"><span>Anotação</span><textarea class="input" rows="2" data-note maxlength="200" placeholder="Ex.: medido pela manhã, após o feriado">${esc(rec?.note || '')}</textarea></label>
    <button class="btn primary block mt" data-save>Salvar medidas</button>
    ${editing ? '<button class="btn danger-ghost block mt" data-del>Apagar esta medição</button>' : ''}
  </div>`, { className: 'tall' });

  const dateIn = s.el.querySelector('[data-date]');
  dateIn.addEventListener('change', () => {
    const other = dateIn.value && dateIn.value !== rec?.date ? store.get('body:' + dateIn.value) : null;
    const w = s.el.querySelector('[data-datewarn]');
    w.hidden = !other;
    w.textContent = other ? 'Já existe uma medição nesse dia: os valores preenchidos serão juntados a ela.' : '';
  });

  s.el.querySelector('[data-save]').addEventListener('click', async () => {
    const date = dateIn.value;
    if (!date) return toast('Escolha a data');
    if (date > todayISO()) return toast('A data não pode ser no futuro');
    const values = {};
    for (const m of MEASURES) {
      const raw = s.el.querySelector(`[data-k="${m.k}"]`).value.trim();
      if (!raw) continue;
      const v = num(raw);
      if (v == null || v < m.min || v > m.max) {
        s.el.querySelector(`[data-k="${m.k}"]`).focus();
        return toast(`${m.label}: valor fora do esperado (${fmt(m.min)} a ${fmt(m.max)} ${m.unit})`);
      }
      values[m.k] = v;
    }
    if (!Object.keys(values).length) return toast('Preencha pelo menos uma medida');
    const weightChanged = await saveMeasure({ date, values, note: s.el.querySelector('[data-note]').value.trim(), oldId: rec?.id });
    s.close();
    toast(weightChanged ? 'Medidas salvas · peso do perfil atualizado e metas recalculadas' : 'Medidas salvas');
  });

  s.el.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!await confirmSheet('Apagar as medidas de ' + fmtDateShort(rec.date) + '?', { ok: 'Apagar', danger: true })) return;
    const removed = await store.remove(rec.id);
    await updateProfileWeight();
    s.close();
    toast('Medição apagada', { action: 'Desfazer', onAction: async () => { await store.save(removed); await updateProfileWeight(); } });
  });
}

// ---------- Metas do corpo ----------
function openTargets() {
  const alvos = getGoal().alvos || {};
  const defs = TARGET_KEYS.map(metricDef);
  const s = openSheet(`<div class="sheet-body"><h2>Metas do corpo</h2>
    <p class="hint">Opcional. As metas aparecem como uma linha tracejada no gráfico de evolução e no resumo.</p>
    <div class="grid2">${defs.map(m => `<label class="field"><span>${esc(m.label)} (${esc(m.unit)})</span><input class="input" type="text" inputmode="decimal" data-t="${m.k}" value="${dec(alvos[m.k])}"></label>`).join('')}</div>
    <button class="btn primary block mt" data-save>Salvar metas</button></div>`);
  s.el.querySelector('[data-save]').addEventListener('click', async () => {
    const out = {};
    for (const m of defs) {
      const raw = s.el.querySelector(`[data-t="${m.k}"]`).value.trim();
      if (!raw) continue;
      const v = num(raw);
      if (v == null || v < m.min || v > m.max) return toast(`${m.label}: valor fora do esperado`);
      out[m.k] = v;
    }
    await saveGoal({ alvos: out });
    s.close();
    toast('Metas salvas');
  });
}
