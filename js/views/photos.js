// Tela "Fotos": trajetória em fotos, livro da jornada, comparação antes/depois e o físico alvo.
import * as store from '../store.js';
import { esc, fmt, toast, todayISO, fmtDM, fmtSigned, openSheet, confirmSheet, navigate, parseISO, whenHistoryIdle } from '../util.js';
import { ICONS } from '../ui.js';
import {
  POSES, poseLabel, listPhotos, targetPhoto, latestPhoto, fillThumbs, thumbURL, fullURL, guessDate, addPhoto, deletePhoto,
  setTargetPhoto, removeTarget, dayNumber, journeyStats, FREQS, randomPhrase, markReminderShown,
} from '../photos.js';
import { getGoal, saveGoal, nearestValue, metricDef } from '../body.js';

const vs = { pose: null };
let sessionPhrase = null; // a frase do cartão fica a mesma enquanto o app estiver aberto
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const fmtFull = iso => { const d = parseISO(iso); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const monthLabel = ym => { const [y, m] = ym.split('-'); return `${MESES[Number(m) - 1][0].toUpperCase() + MESES[Number(m) - 1].slice(1)} de ${y}`; };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;

export function render(el) {
  const all = listPhotos();
  if (vs.pose && !all.some(p => p.pose === vs.pose)) vs.pose = null;
  const list = vs.pose ? all.filter(p => p.pose === vs.pose) : all;
  const g = getGoal(), tgt = targetPhoto(), latest = latestPhoto(g.pose);
  const lastDays = all.length ? daysBetween(all.at(-1).date, todayISO()) : null;
  sessionPhrase ??= randomPhrase();

  el.innerHTML = `<div class="view-pad">
    ${tgt ? `<section class="card goal">
        <div class="card-title"><h3>Você × objetivo</h3><button class="icon-btn" data-goalmenu aria-label="Opções do físico alvo">${ICONS.more}</button></div>
        ${vsBlock(latest, tgt)}
        <blockquote class="phrase">${esc(sessionPhrase)}</blockquote>
        ${statsLine()}
      </section>`
    : `<section class="card">
        <div class="card-title"><h3>Físico alvo</h3></div>
        <p class="hint">Escolha uma foto do físico que você quer alcançar. De tempos em tempos ela aparece ao lado da sua foto mais recente, com uma frase para lembrar por que você começou.</p>
        <label class="btn primary-soft block">${ICONS.target} Escolher foto do objetivo<input type="file" accept="image/*" hidden data-target></label>
      </section>`}

    <section class="card">
      <div class="card-title"><h3>Minha trajetória</h3><small>${plural(all.length, 'foto', 'fotos')}</small></div>
      <label class="btn primary block">${ICONS.camera} Adicionar fotos<input type="file" accept="image/*" multiple hidden data-add></label>
      <div class="row gap mt nowrap-btns">
        <button class="btn primary-soft grow" data-book ${list.length ? '' : 'disabled'}>${ICONS.book} Livro da jornada</button>
        <button class="btn primary-soft grow" data-cmp ${list.length >= 2 ? '' : 'disabled'}>Antes × depois</button>
      </div>
      ${lastDays != null && lastDays >= 14 ? `<p class="hint">Sua última foto foi há ${lastDays} dias. Que tal registrar como você está hoje?</p>` : ''}
      ${!all.length ? '<p class="hint">Tire fotos de frente, de lado e de costas a cada 2 a 4 semanas. Juntas, elas formam o livro da sua jornada: ver a mudança ao longo dos meses é uma das maiores motivações.</p>' : ''}
    </section>

    ${all.length ? `<div class="chips scroll-x" data-pose>
      <button class="chip${!vs.pose ? ' on' : ''}" data-v="">Todas (${all.length})</button>
      ${POSES.map(p => { const n = all.filter(x => x.pose === p.id).length; return n ? `<button class="chip${vs.pose === p.id ? ' on' : ''}" data-v="${p.id}">${p.label} (${n})</button>` : ''; }).join('')}
    </div>` : ''}
    ${timeline(list)}
    ${tipsCard()}
    <p class="hint center" data-storage></p>
  </div>`;

  fillThumbs(el);
  el.querySelector('[data-add]').addEventListener('change', e => importFiles(e.target, vs.pose || g.pose));
  el.querySelector('[data-add1]')?.addEventListener('change', e => importFiles(e.target, g.pose));
  el.querySelector('[data-target]')?.addEventListener('change', e => pickTarget(e.target));
  el.querySelector('[data-goalmenu]')?.addEventListener('click', openGoalMenu);
  el.querySelector('[data-target-open]')?.addEventListener('click', () => openViewer([tgt], 0));
  el.querySelector('[data-book]').addEventListener('click', () => openViewer(list, 0, { book: true }));
  el.querySelector('[data-cmp]').addEventListener('click', () => {
    // Padrão: primeira × última foto na mesma pose da mais recente (comparação justa)
    const same = list.filter(p => p.pose === list.at(-1).pose);
    const pair = same.length >= 2 ? same : list;
    openCompare(pair[0].id, pair.at(-1).id);
  });
  el.querySelector('[data-pose]')?.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { vs.pose = b.dataset.v || null; render(el); } });
  el.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
    const src = b.closest('.goal') ? all : list;
    openViewer(src, Math.max(0, src.findIndex(p => p.id === b.dataset.open)));
  }));
  navigator.storage?.estimate?.().then(({ usage }) => {
    const n = el.querySelector('[data-storage]');
    if (n && usage) n.textContent = `Espaço usado pelo app neste aparelho: ${fmt(usage / 1048576, 1)} MB`;
  }).catch(() => { });
}

function vsBlock(latest, tgt, big = false) {
  return `<div class="vs${big ? ' big' : ''}">
    <figure>${latest
      ? `<button class="ph" data-open="${esc(latest.id)}"><img data-thumb="${esc(latest.id)}" alt="Sua foto mais recente"></button><figcaption><b>Você</b> · ${fmtDM(latest.date)}</figcaption>`
      : `<label class="ph empty">${ICONS.camera}<span>Adicionar sua foto</span><input type="file" accept="image/*" hidden data-add1></label><figcaption><b>Você</b></figcaption>`}</figure>
    <figure><button class="ph" data-target-open><img data-thumb="${esc(tgt.id)}" alt="Foto do físico alvo"></button><figcaption><b>Objetivo</b></figcaption></figure>
  </div>`;
}

function statsLine() {
  const st = journeyStats();
  if (!st) return '';
  const parts = [st.days ? plural(st.days, 'dia', 'dias') : 'primeiro dia', plural(st.treinos, 'treino', 'treinos')];
  if (st.dPeso != null) parts.push(`peso ${fmtSigned(st.dPeso, 1)} kg`);
  if (st.dCintura != null) parts.push(`cintura ${fmtSigned(st.dCintura, 1)} cm`);
  else if (st.dAbdomen != null) parts.push(`abdômen ${fmtSigned(st.dAbdomen, 1)} cm`);
  return `<p class="journey">Desde ${fmtDM(st.start)}: ${parts.join(' · ')}</p>`;
}

function timeline(list) {
  if (!list.length) return '';
  const groups = new Map();
  [...list].reverse().forEach(p => { const k = p.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
  return [...groups].map(([k, ps]) => `<h4 class="group-date">${monthLabel(k)} · ${plural(ps.length, 'foto', 'fotos')}</h4>
    <div class="ph-grid">${ps.map(p => `<button class="ph" data-open="${esc(p.id)}"><img data-thumb="${esc(p.id)}" alt="Foto de ${fmtDM(p.date)}, ${esc(poseLabel(p.pose))}" loading="lazy"><span class="ph-date">${fmtDM(p.date)}</span></button>`).join('')}</div>`).join('');
}

function tipsCard() {
  return `<details class="card tips"><summary><h3>Dicas para fotos comparáveis</h3></summary>
    <ul>
      <li>Mesmo lugar, mesma luz e mesmo horário (de manhã, em jejum, é o mais estável).</li>
      <li>Câmera na altura do peito, à mesma distância. Um apoio ou o timer ajudam.</li>
      <li>Mesma roupa (ou roupa de banho), postura relaxada, braços ao lado do corpo.</li>
      <li>Faça frente, lado e costas. Para comparar, use sempre a mesma pose.</li>
      <li>A cada 2 a 4 semanas é o ideal: mudanças diárias são pequenas demais para aparecer.</li>
      <li>As fotos ficam só neste aparelho e, se você conectar, na pasta privada do app no seu Google Drive.</li>
    </ul></details>`;
}

// ---------- Adicionar fotos ----------
async function importFiles(input, defaultPose = 'frente') {
  const files = [...input.files];
  input.value = '';
  if (!files.length) return;
  const items = await Promise.all(files.map(async f => ({ f, date: await guessDate(f), url: URL.createObjectURL(f) })));
  const many = items.length > 1;
  const poseOpts = sel => POSES.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${p.label}</option>`).join('');
  const s = openSheet(`<div class="sheet-body">
    <h2>${many ? items.length + ' novas fotos' : 'Nova foto'}</h2>
    <p class="hint">Confira a data (o app usa a data em que a foto foi tirada, quando o celular a registra) e a pose de cada foto.</p>
    ${many ? `<div class="field"><span>Mesma pose para todas</span><div class="chips" data-allpose>${POSES.map(p => `<button type="button" class="chip" data-v="${p.id}">${p.label}</button>`).join('')}</div></div>` : ''}
    <div class="imp-list">${items.map((it, i) => `<div class="imp-item" data-i="${i}">
      <img src="${it.url}" alt="">
      <div class="imp-fields">
        <input class="input" type="date" data-d value="${it.date}" max="${todayISO()}" aria-label="Data da foto ${i + 1}">
        <select class="input" data-p aria-label="Pose da foto ${i + 1}">${poseOpts(defaultPose)}</select>
      </div></div>`).join('')}</div>
    ${!many ? '<label class="field"><span>Anotação (opcional)</span><input class="input" data-note maxlength="120" placeholder="Ex.: fim da 1ª fase da dieta"></label>' : ''}
    <button class="btn primary block mt" data-save>Salvar ${many ? items.length + ' fotos' : 'foto'}</button>
  </div>`, { className: 'tall', onClose: () => setTimeout(() => items.forEach(it => URL.revokeObjectURL(it.url)), 500) });

  s.el.querySelector('[data-allpose]')?.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    s.el.querySelectorAll('[data-allpose] .chip').forEach(c => c.classList.toggle('on', c === b));
    s.el.querySelectorAll('[data-p]').forEach(sel => { sel.value = b.dataset.v; });
  });
  const btn = s.el.querySelector('[data-save]');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const note = s.el.querySelector('[data-note]')?.value.trim() || '';
    let ok = 0, fail = 0;
    for (const [i, it] of items.entries()) {
      btn.textContent = many ? `Salvando ${i + 1} de ${items.length}…` : 'Salvando…';
      const row = s.el.querySelector(`[data-i="${i}"]`);
      const date = row.querySelector('[data-d]').value;
      try {
        await addPhoto(it.f, { date: date && date <= todayISO() ? date : todayISO(), pose: row.querySelector('[data-p]').value, note });
        ok++;
      } catch (e) { console.error(e); fail++; }
    }
    s.close();
    if (fail) toast(`${plural(ok, 'foto salva', 'fotos salvas')}; ${fail} não ${fail === 1 ? 'pôde' : 'puderam'} ser aberta${fail === 1 ? '' : 's'} (use JPG ou PNG)`, { ms: 6000 });
    else toast(ok === 1 ? 'Foto salva ✓' : `${ok} fotos salvas ✓`);
  });
}

async function pickTarget(input) {
  const f = input.files[0];
  input.value = '';
  if (!f) return;
  try {
    toast('Preparando a foto…');
    await setTargetPhoto(f, getGoal().pose || 'frente');
    toast('Foto do objetivo salva ✓');
  } catch (e) { toast(e.message || 'Não foi possível usar esta foto'); }
}

function openGoalMenu() {
  const g = getGoal();
  const s = openSheet(`<div class="sheet-body"><h2>Físico alvo</h2>
    <div class="field"><span>Mostrar o lembrete com a foto do objetivo</span>
      <div class="chips" data-freq>${FREQS.map(f => `<button type="button" class="chip${(g.freq || 'diario') === f.id ? ' on' : ''}" data-v="${f.id}">${f.label}</button>`).join('')}</div></div>
    <div class="field"><span>Pose da foto do objetivo (o app compara com a sua foto mais recente nessa pose)</span>
      <div class="chips" data-gpose>${POSES.map(p => `<button type="button" class="chip${(g.pose || 'frente') === p.id ? ' on' : ''}" data-v="${p.id}">${p.label}</button>`).join('')}</div></div>
    <div class="list">
      <label class="list-item">${ICONS.target}<span class="li-main"><b>Trocar foto do objetivo</b></span><input type="file" accept="image/*" hidden data-target></label>
      <button class="list-item" data-preview>${ICONS.play}<span class="li-main"><b>Ver o lembrete agora</b></span></button>
      <button class="list-item danger" data-remove>${ICONS.trash}<span class="li-main"><b>Remover foto do objetivo</b></span></button>
    </div>
    <p class="hint">O lembrete aparece quando você abre o app, na frequência escolhida.</p>
  </div>`);
  const bindPick = (sel, key) => s.el.querySelector(sel).addEventListener('click', async e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    s.el.querySelectorAll(sel + ' .chip').forEach(c => c.classList.toggle('on', c === b));
    await saveGoal({ [key]: b.dataset.v });
    toast(key === 'freq' ? 'Lembrete: ' + FREQS.find(f => f.id === b.dataset.v).label.toLowerCase() : 'Pose do objetivo: ' + poseLabel(b.dataset.v).toLowerCase());
  });
  bindPick('[data-freq]', 'freq');
  bindPick('[data-gpose]', 'pose');
  s.el.querySelector('[data-target]').addEventListener('change', e => { pickTarget(e.target); s.close(); });
  s.el.querySelector('[data-preview]').addEventListener('click', () => { s.close(); whenHistoryIdle(showReminder); });
  s.el.querySelector('[data-remove]').addEventListener('click', async () => {
    if (!await confirmSheet('Remover a foto do objetivo? Os lembretes param até você escolher outra.', { ok: 'Remover', danger: true })) return;
    await removeTarget();
    s.close();
    toast('Foto do objetivo removida');
  });
}

// ---------- Visualizador em tela cheia / livro da jornada ----------
function captionHTML(p) {
  if (p.alvo) return `<b>Foto do objetivo</b><span>${esc(p.note || 'O físico que você quer alcançar')}</span>`;
  const extra = [];
  const w = nearestValue('peso', p.date, 7);
  if (w) extra.push(`Peso ${fmt(w.v, 1)} kg`);
  const cin = nearestValue('cintura', p.date, 10), ab = cin ? null : nearestValue('abdomen', p.date, 10);
  if (cin) extra.push(`Cintura ${fmt(cin.v, 1)} cm`); else if (ab) extra.push(`Abdômen ${fmt(ab.v, 1)} cm`);
  const gf = nearestValue('gordura', p.date, 10);
  if (gf) extra.push(`Gordura ${fmt(gf.v, 1)}%`);
  return `<b>${esc(fmtFull(p.date))}</b><span>Dia ${dayNumber(p.date)} · ${esc(poseLabel(p.pose))}</span>
    ${extra.length ? `<span>${extra.join(' · ')}</span>` : ''}${p.note ? `<span class="note">${esc(p.note)}</span>` : ''}`;
}

export function openViewer(list, start = 0, { book = false } = {}) {
  if (!list.length) return;
  const st = journeyStats(), tgt = targetPhoto();
  const slides = [];
  if (book) slides.push({ type: 'cover' });
  list.forEach(p => slides.push({ type: 'photo', p }));
  if (book) slides.push({ type: 'end' });
  const first = list[0], last = list.at(-1);
  const stats = [];
  if (st?.dPeso != null) stats.push(`<div><b>${fmtSigned(st.dPeso, 1)} kg</b><span>de peso</span></div>`);
  if (st?.dCintura != null) stats.push(`<div><b>${fmtSigned(st.dCintura, 1)} cm</b><span>de cintura</span></div>`);
  if (st) stats.push(`<div><b>${st.treinos}</b><span>${st.treinos === 1 ? 'treino' : 'treinos'}</span></div>`);

  const slideHTML = (sl, i) => {
    if (sl.type === 'cover') return `<div class="slide text" data-i="${i}"><div class="slide-in">
      <p class="eyebrow">Livro da jornada</p>
      <h2>${esc(fmtFull(first.date))}</h2><p class="arrow">até</p><h2>${esc(fmtFull(last.date))}</h2>
      <p>${plural(daysBetween(first.date, last.date), 'dia', 'dias')} · ${plural(list.length, 'foto', 'fotos')}</p>
      <p class="muted">Deslize para o lado ou toque em ▶ para ver em sequência.</p></div></div>`;
    if (sl.type === 'end') return `<div class="slide text" data-i="${i}"><div class="slide-in">
      <p class="eyebrow">Até aqui</p>
      ${stats.length ? `<div class="end-stats">${stats.join('')}</div>` : ''}
      ${tgt ? `<div class="end-target"><img data-thumb="${esc(tgt.id)}" alt="Foto do objetivo"><span>Próxima parada: o seu objetivo</span></div>` : ''}
      <blockquote class="phrase">${esc(randomPhrase())}</blockquote></div></div>`;
    return `<figure class="slide" data-i="${i}"><div class="slide-img"><img data-full="${esc(sl.p.id)}" alt="Foto de ${esc(fmtFull(sl.p.date))}"></div>
      <figcaption data-cap>${captionHTML(sl.p)}</figcaption></figure>`;
  };

  const urls = new Map();
  let observer, timer = null, idx = Math.min(slides.length - 1, Math.max(0, start));
  const onKey = e => {
    if (e.key === 'ArrowRight') go(idx + 1);
    else if (e.key === 'ArrowLeft') go(idx - 1);
  };
  const v = openSheet(`<div class="viewer-top">
      <button class="icon-btn" data-close aria-label="Fechar">${ICONS.close}</button>
      <span class="viewer-count" data-count></span>
      ${slides.length > 1 ? `<button class="icon-btn" data-play aria-label="Ver em sequência">${ICONS.play}</button>` : ''}
      <button class="icon-btn" data-edit aria-label="Editar foto">${ICONS.edit}</button>
    </div>
    <div class="viewer-track" data-track>${slides.map(slideHTML).join('')}</div>
    ${slides.length > 1 ? `<div class="viewer-progress"><span data-prog></span></div>
    <button class="viewer-nav prev" data-prev aria-label="Anterior">${ICONS.chevL}</button>
    <button class="viewer-nav next" data-next aria-label="Próxima">${ICONS.chevR}</button>` : ''}`, {
    className: 'viewer',
    onClose: () => { stop(); observer?.disconnect(); document.removeEventListener('keydown', onKey); urls.forEach(u => URL.revokeObjectURL(u)); },
  });
  const track = v.el.querySelector('[data-track]');
  fillThumbs(v.el);

  // Carrega a imagem grande só das fotos perto da tela (economiza memória em trajetórias longas)
  const loadFull = async img => {
    const id = img.dataset.full;
    if (urls.has(id)) return;
    if (!img.src) { const t = await thumbURL(id); if (t && !img.src) img.src = t; }
    const u = await fullURL(id);
    if (!u) { img.closest('.slide-img').classList.add('missing'); return; }
    if (urls.has(id)) { URL.revokeObjectURL(u); return; }
    urls.set(id, u); img.src = u;
  };
  const unloadFull = async img => {
    const id = img.dataset.full, u = urls.get(id);
    if (!u) return;
    urls.delete(id);
    const t = await thumbURL(id);
    img.src = t || '';
    URL.revokeObjectURL(u);
  };
  observer = new IntersectionObserver(entries => entries.forEach(en => {
    const img = en.target.querySelector('img[data-full]');
    if (img) en.isIntersecting ? loadFull(img) : unloadFull(img);
  }), { root: track, rootMargin: '0px 100% 0px 100%' });
  track.querySelectorAll('.slide').forEach(s => observer.observe(s));

  const update = () => {
    const sl = slides[idx];
    const photoIdx = list.indexOf(sl?.p);
    v.el.querySelector('[data-count]').textContent = sl.type === 'cover' ? 'Capa' : sl.type === 'end' ? 'Fim' : `${photoIdx + 1} de ${list.length}`;
    v.el.querySelector('[data-edit]').hidden = sl.type !== 'photo';
    const prog = v.el.querySelector('[data-prog]');
    if (prog) prog.style.width = ((idx + 1) / slides.length * 100).toFixed(1) + '%';
    const prev = v.el.querySelector('[data-prev]'), next = v.el.querySelector('[data-next]');
    if (prev) prev.disabled = idx === 0;
    if (next) next.disabled = idx === slides.length - 1;
  };
  function go(i, smooth = true) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    track.scrollTo({ left: i * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
    idx = i; update();
  }
  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== idx) { idx = i; update(); } });
  }, { passive: true });

  const playBtn = v.el.querySelector('[data-play]');
  function stop() { clearInterval(timer); timer = null; if (playBtn) { playBtn.innerHTML = ICONS.play; playBtn.setAttribute('aria-label', 'Ver em sequência'); } }
  function play() {
    if (idx >= slides.length - 1) go(0, false);
    playBtn.innerHTML = ICONS.pause; playBtn.setAttribute('aria-label', 'Pausar');
    timer = setInterval(() => { if (idx >= slides.length - 1) stop(); else go(idx + 1); }, 1800);
  }
  playBtn?.addEventListener('click', () => (timer ? stop() : play()));
  track.addEventListener('pointerdown', () => timer && stop());
  v.el.querySelector('[data-prev]')?.addEventListener('click', () => { stop(); go(idx - 1); });
  v.el.querySelector('[data-next]')?.addEventListener('click', () => { stop(); go(idx + 1); });
  document.addEventListener('keydown', onKey);

  v.el.querySelector('[data-edit]').addEventListener('click', () => {
    const sl = slides[idx]; if (sl.type !== 'photo') return;
    stop();
    openPhotoEdit(sl.p, {
      onSaved: p => { sl.p = p; track.querySelector(`.slide[data-i="${idx}"] [data-cap]`).innerHTML = captionHTML(p); },
      onDeleted: () => v.close(),
    });
  });

  requestAnimationFrame(() => { go(idx, false); if (book && slides.length > 2) setTimeout(() => { if (!timer && idx === 0 && document.contains(track)) play(); }, 1500); });
  return v;
}

function openPhotoEdit(p, { onSaved, onDeleted } = {}) {
  const s = openSheet(`<div class="sheet-body"><h2>${p.alvo ? 'Foto do objetivo' : 'Editar foto'}</h2>
    ${p.alvo ? '' : `<label class="field"><span>Data</span><input class="input" type="date" data-d value="${p.date}" max="${todayISO()}"></label>
    <div class="field"><span>Pose</span><div class="chips" data-pose>${POSES.map(x => `<button type="button" class="chip${x.id === p.pose ? ' on' : ''}" data-v="${x.id}">${x.label}</button>`).join('')}</div></div>`}
    <label class="field"><span>Anotação</span><input class="input" data-note value="${esc(p.note || '')}" maxlength="120"></label>
    <button class="btn primary block" data-save>Salvar</button>
    <button class="btn ghost block mt" data-share>${ICONS.share} Compartilhar ou salvar na galeria</button>
    ${p.alvo ? '' : '<button class="btn danger-ghost block mt" data-del>Apagar foto</button>'}
  </div>`);
  let pose = p.pose;
  s.el.querySelector('[data-pose]')?.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    pose = b.dataset.v;
    s.el.querySelectorAll('[data-pose] .chip').forEach(c => c.classList.toggle('on', c === b));
  });
  s.el.querySelector('[data-save]').addEventListener('click', async () => {
    const date = s.el.querySelector('[data-d]')?.value || p.date;
    if (date > todayISO()) return toast('A data não pode ser no futuro');
    const saved = await store.save({ ...store.get(p.id), date, pose, note: s.el.querySelector('[data-note]').value.trim() });
    s.close();
    onSaved?.(saved);
    toast('Foto atualizada');
  });
  s.el.querySelector('[data-share]').addEventListener('click', async () => {
    const b = await store.getBlob(p.id);
    if (!b) return toast('A imagem ainda não foi baixada da nuvem');
    const file = new File([b.full], `diariofit-${p.alvo ? 'objetivo' : p.date + '-' + p.pose}.jpg`, { type: 'image/jpeg' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  s.el.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!await confirmSheet('Apagar esta foto? Ela também será apagada dos outros aparelhos sincronizados.', { ok: 'Apagar', danger: true })) return;
    await deletePhoto(p.id);
    s.close();
    onDeleted?.();
    toast('Foto apagada');
  });
}

// ---------- Antes × depois ----------
const CMP_KEYS = ['peso', 'gordura', 'cintura', 'abdomen', 'quadril', 'peito', 'bracoD', 'coxaD'];

export function openCompare(aId, bId) {
  let a = store.get(aId), b = store.get(bId);
  const urls = [];
  const s = openSheet(`<div class="sheet-body"><h2>Antes × depois</h2><div data-body></div></div>`, {
    className: 'tall', onClose: () => urls.forEach(u => URL.revokeObjectURL(u)),
  });
  const body = s.el.querySelector('[data-body]');
  const draw = () => {
    if (a.date > b.date) [a, b] = [b, a];
    const rows = CMP_KEYS.map(k => {
      const m = metricDef(k), x = nearestValue(k, a.date, 14), y = nearestValue(k, b.date, 14);
      if (!x || !y || x.date === y.date) return '';
      return `<tr><td>${esc(m.short)}</td><td>${fmt(x.v, m.dec)}</td><td>${fmt(y.v, m.dec)}</td><td>${fmtSigned(y.v - x.v, m.dec)} ${m.unit === '%' ? 'p.p.' : esc(m.unit)}</td></tr>`;
    }).join('');
    body.innerHTML = `<div class="vs big">
        <figure><button class="ph" data-pick="a"><img data-full="${esc(a.id)}" alt="Antes"></button><figcaption><b>Antes</b> · ${fmtDM(a.date, true)}</figcaption></figure>
        <figure><button class="ph" data-pick="b"><img data-full="${esc(b.id)}" alt="Depois"></button><figcaption><b>Depois</b> · ${fmtDM(b.date, true)}</figcaption></figure>
      </div>
      <p class="hint center">${plural(daysBetween(a.date, b.date), 'dia', 'dias')} de diferença · toque numa foto para trocar</p>
      ${rows ? `<table class="table"><thead><tr><th>Medida</th><th>Antes</th><th>Depois</th><th>Variação</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="hint">Medidas registradas até 14 dias antes ou depois de cada foto.</p>` : '<p class="hint">Registre suas medidas perto das datas das fotos para ver a diferença em números aqui.</p>'}`;
    body.querySelectorAll('img[data-full]').forEach(async img => {
      const t = await thumbURL(img.dataset.full); if (t && !img.src) img.src = t;
      const u = await fullURL(img.dataset.full); if (u) { urls.push(u); img.src = u; }
    });
    body.querySelectorAll('[data-pick]').forEach(btn => btn.addEventListener('click', () => openPicker(btn.dataset.pick === 'a' ? a.id : b.id, id => {
      if (btn.dataset.pick === 'a') a = store.get(id); else b = store.get(id);
      draw();
    })));
  };
  draw();
}

function openPicker(current, onPick) {
  const all = [...listPhotos()].reverse();
  const s = openSheet(`<div class="sheet-body"><h2>Escolher foto</h2>
    <div class="ph-grid">${all.map(p => `<button class="ph${p.id === current ? ' sel' : ''}" data-id="${esc(p.id)}"><img data-thumb="${esc(p.id)}" alt="Foto de ${fmtDM(p.date)}"><span class="ph-date">${fmtDM(p.date)} · ${esc(poseLabel(p.pose))}</span></button>`).join('')}</div></div>`, { className: 'tall' });
  fillThumbs(s.el);
  s.el.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) { onPick(b.dataset.id); s.close(); } });
}

// ---------- Lembrete do objetivo ----------
export function showReminder() {
  const tgt = targetPhoto();
  if (!tgt) return;
  markReminderShown();
  const g = getGoal(), latest = latestPhoto(g.pose), photos = listPhotos();
  const s = openSheet(`<div class="sheet-body reminder">
    <p class="eyebrow">Lembrete do seu objetivo</p>
    ${vsBlock(latest, tgt, true)}
    <blockquote class="phrase big">${esc(randomPhrase())}</blockquote>
    ${statsLine()}
    <button class="btn primary block mt" data-close>Bora!</button>
    <div class="row gap mt">
      <button class="btn ghost grow" data-gobook ${photos.length ? '' : 'disabled'}>${ICONS.book} Minha trajetória</button>
      <button class="btn ghost grow" data-gophotos>Ajustar lembrete</button>
    </div>
  </div>`, { className: 'tall' });
  fillThumbs(s.el);
  s.el.querySelector('[data-add1]')?.addEventListener('change', e => { const input = e.target; s.close(); whenHistoryIdle(() => importFiles(input, g.pose)); });
  s.el.querySelectorAll('[data-open], [data-target-open]').forEach(b => b.addEventListener('click', () => {
    const p = b.dataset.open ? store.get(b.dataset.open) : tgt;
    openViewer([p], 0);
  }));
  s.el.querySelector('[data-gobook]').addEventListener('click', () => { navigate('#/fotos'); whenHistoryIdle(() => openViewer(listPhotos(), 0, { book: true })); });
  s.el.querySelector('[data-gophotos]').addEventListener('click', () => { navigate('#/fotos'); whenHistoryIdle(openGoalMenu); });
}
