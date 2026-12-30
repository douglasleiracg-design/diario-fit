// Componentes de interface compartilhados entre as telas.
import * as store from './store.js';
import { esc, fmt, fmtDateLong, todayISO, addDays } from './util.js';

export const state = { date: todayISO() };

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  dumbbell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 9h2V7h3v10H4v-2H2zm20 0h-2V7h-3v10h3v-2h2zM8 11h8v2H8z"/></svg>',
  food: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2v9a2 2 0 0 1-1.5 1.94V22h-2v-9.06A2 2 0 0 1 2 11V2h1.5v6h1V2h1v6h1V2zm9.5 0C19 2 21 4.5 21 8.5c0 2.6-1.2 4.4-3 5V22h-2.2V2z"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.4-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.4 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.7h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 7.4 14 6l-6 6 6 6 1.4-1.4-4.6-4.6z"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l1 2h4v2H4V5h4zm-3 5h12l-1 13H7z"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 17.3-6.2 3.7 1.6-7L2 9.2l7.2-.6L12 2l2.8 6.6 7.2.6-5.4 4.8 1.6 7z"/></svg>',
  starO: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 15.4 3.8 2.3-1-4.3 3.3-2.9-4.4-.4L12 6.1l-1.7 4 -4.4.4 3.3 2.9-1 4.3zM12 17.3l-6.2 3.7 1.6-7L2 9.2l7.2-.6L12 2l2.8 6.6 7.2.6-5.4 4.8 1.6 7z" fill-rule="evenodd"/></svg>',
  cloud: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 10.04A7.49 7.49 0 0 0 5.35 8.04 6 6 0 0 0 6 20h13a5 5 0 0 0 .4-9.96z"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 15.4 12 10.8l4.6 4.6L18 14l-6-6-6 6z"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M4 6h3l1.6-2.2h6.8L17 6h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm8 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.2C10.3 4.8 7.9 4 5 4H2v15h3c2.9 0 5.3.8 7 2.2 1.7-1.4 4.1-2.2 7-2.2h3V4h-3c-2.9 0-5.3.8-7 2.2zM4 6h1c2.3 0 4.2.6 6 1.8v10.6C9.4 17.5 7.4 17 5 17H4zm16 11h-1c-2.4 0-4.4.5-6 1.4V7.8C14.8 6.6 16.7 6 19 6h1z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.3 7.1 16.9 5.7 12 10.6 7.1 5.7 5.7 7.1l4.9 4.9-4.9 4.9 1.4 1.4 4.9-4.9 4.9 4.9 1.4-1.4-4.9-4.9z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.2V21h3.8L17.9 9.9l-3.8-3.8zM20.7 7.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8z"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zm0 2a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm0 1.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 16.1c-.8 0-1.4.3-2 .8l-7.1-4.2c.1-.2.1-.5.1-.7s0-.5-.1-.7L16 7.2c.5.5 1.2.8 2 .8a3 3 0 1 0-3-3c0 .2 0 .5.1.7L8 9.8C7.5 9.3 6.8 9 6 9a3 3 0 1 0 0 6c.8 0 1.5-.3 2-.8l7.1 4.2c-.1.2-.1.4-.1.6a2.9 2.9 0 1 0 2.9-2.9z"/></svg>',
  ruler: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M3 7h18a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1 2v6h16V9h-1.5v3.5H17V9h-2v2h-1.5V9h-2v3.5H10V9H8v2H6.5V9z"/></svg>',
};

/**
 * Medidor: o preenchimento usa a cor de destaque; acima da meta muda para "atenção" com ícone + texto.
 * kind: 'limit' (passar da meta é sinalizado) ou 'min' (meta mínima, ex.: proteína, fibras, água)
 */
export function meter({ label, value, target, unit = '', dec = 0, kind = 'limit', compact = false, missing = 0, targetLabel = '', missingNote = true }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0;
  const over = target && kind === 'limit' && value > target * 1.05;
  const reached = target && kind === 'min' && value >= target;
  const status = over ? `<span class="status warn"><i aria-hidden="true">▲</i> acima ${kind === 'limit' && targetLabel ? 'do limite' : 'da meta'}</span>` : reached ? `<span class="status good"><i aria-hidden="true">✓</i> meta atingida</span>` : '';
  const partial = missing && missingNote ? `<span class="status">* parcial: ${missing} ite${missing === 1 ? 'm' : 'ns'} sem informação de açúcar (alimentos da TACO ou rótulo incompleto)</span>` : '';
  const right = target ? `<b>${fmt(value, dec)}${missing ? '*' : ''}</b> / ${targetLabel}${fmt(target, dec)} ${unit}` : `<b>${fmt(value, dec)}${missing ? '*' : ''}</b> ${unit}`;
  return `<div class="meter-row${compact ? ' compact' : ''}">
    <div class="meter-head"><span class="meter-label">${esc(label)}</span><span class="meter-val">${right}</span></div>
    ${target ? `<div class="meter${over ? ' over' : ''}" role="meter" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.round(value)}"><span style="width:${pct.toFixed(1)}%"></span></div>` : ''}
    ${status}${partial}
  </div>`;
}

/** Navegação entre dias (‹ Hoje, 14 de dez. ›) — toque no texto para abrir o calendário */
export function dateNav(date) {
  const isToday = date === todayISO();
  return `<div class="datenav">
    <button class="icon-btn" data-dn="prev" aria-label="Dia anterior">${ICONS.chevL}</button>
    <label class="datenav-label"><span>${esc(fmtDateLong(date))}</span><input type="date" value="${date}" data-dn="pick" aria-label="Escolher data"></label>
    <button class="icon-btn" data-dn="next" aria-label="Próximo dia">${ICONS.chevR}</button>
    ${isToday ? '' : '<button class="chip" data-dn="today">Hoje</button>'}
  </div>`;
}
export function bindDateNav(root, onChange) {
  root.querySelectorAll('[data-dn]').forEach(el => {
    const a = el.dataset.dn;
    if (a === 'pick') el.addEventListener('change', () => { if (el.value) { state.date = el.value; onChange(); } });
    else el.addEventListener('click', () => {
      state.date = a === 'prev' ? addDays(state.date, -1) : a === 'next' ? addDays(state.date, 1) : todayISO();
      onChange();
    });
  });
}

// ---------- Água ----------
export function waterCard(date, targetMl) {
  const w = store.get('water:' + date);
  const ml = w?.ml || 0;
  return `<section class="card" data-water>
    <div class="card-title"><h3>Água</h3></div>
    ${meter({ label: 'Consumida', value: ml / 1000, target: targetMl ? targetMl / 1000 : 0, unit: 'L', dec: 2, kind: 'min' })}
    <div class="row gap wrap mt">
      <button class="btn small" data-water-add="-250">− 250 ml</button>
      <button class="btn small primary-soft" data-water-add="250">+ 250 ml</button>
      <button class="btn small primary-soft" data-water-add="500">+ 500 ml</button>
      <button class="btn small primary-soft" data-water-add="1000">+ 1 L</button>
    </div>
  </section>`;
}
export function bindWater(root, date) {
  root.querySelectorAll('[data-water-add]').forEach(b => b.addEventListener('click', async () => {
    const w = store.get('water:' + date) || { id: 'water:' + date, kind: 'water', date, ml: 0 };
    w.ml = Math.max(0, (w.ml || 0) + Number(b.dataset.waterAdd));
    await store.save(w);
  }));
}

export function emptyState(text) { return `<p class="empty">${esc(text)}</p>`; }

/** Campo de opções em formato de "chips" (escolha única) */
export function chips(name, options, value) {
  return `<div class="chips" data-chips="${esc(name)}">${options.map(o => {
    const v = typeof o === 'string' ? o : o.id, l = typeof o === 'string' ? o : o.label;
    return `<button type="button" class="chip${v === value ? ' on' : ''}" data-v="${esc(v)}">${esc(l)}</button>`;
  }).join('')}</div>`;
}
export function bindChips(root, onPick) {
  root.querySelectorAll('[data-chips]').forEach(group => {
    group.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      const was = b.classList.contains('on');
      group.querySelectorAll('.chip').forEach(c => c.classList.remove('on'));
      if (!was) b.classList.add('on');
      onPick(group.dataset.chips, was ? null : b.dataset.v);
    });
  });
}
