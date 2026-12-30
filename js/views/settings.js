// Tela de ajustes: perfil e metas, treino, sincronização com o Google Drive, backup e aparência.
import * as store from '../store.js';
import * as sync from '../sync.js';
import { esc, fmt, num, debounce, toast, todayISO } from '../util.js';
import { chips, bindChips } from '../ui.js';
import { ACTIVITY, GOALS, computeTargets } from '../foods.js';
import { CONFIG } from '../config.js';
import { makeThumb } from '../image.js';

const dec = v => (v == null || v === '' ? '' : String(v).replace('.', ','));
const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

export function render(el) {
  const p = store.getProfile();
  const mt = p.manualTargets || {};
  const numIn = (key, label, ph = '', obj = 'p') => `<label class="field"><span>${label}</span><input class="input" type="text" inputmode="decimal" data-${obj}="${key}" value="${dec(obj === 'p' ? p[key] : mt[key])}" placeholder="${ph}"></label>`;

  el.innerHTML = `<div class="view-pad">
    <section class="card">
      <div class="card-title"><h3>Perfil e metas</h3></div>
      <div class="field"><span>Sexo</span>${chips('sex', [{ id: 'M', label: 'Masculino' }, { id: 'F', label: 'Feminino' }], p.sex)}</div>
      <div class="grid3">${numIn('age', 'Idade', 'anos')}${numIn('heightCm', 'Altura (cm)', '175')}${numIn('weightKg', 'Peso (kg)', '80')}</div>
      <label class="field"><span>Nível de atividade</span><select class="input" data-p="activity">${ACTIVITY.map(a => `<option value="${a.id}"${(p.activity || 'mod') === a.id ? ' selected' : ''}>${a.label}</option>`).join('')}</select></label>
      <label class="field"><span>Objetivo</span><select class="input" data-p="goal">${GOALS.map(g => `<option value="${g.id}"${(p.goal || 'manter') === g.id ? ' selected' : ''}>${g.label}</option>`).join('')}</select></label>
      <div class="grid2">${numIn('protPerKg', 'Proteína (g por kg)', '2,0')}${numIn('fatPerKg', 'Gordura (g por kg)', '0,8')}</div>
      <div class="targets" data-auto></div>
      <label class="check mt"><input type="checkbox" data-manual ${p.targetsMode === 'manual' ? 'checked' : ''}> Usar metas personalizadas (ex.: plano do nutricionista)</label>
      <div data-manualbox ${p.targetsMode === 'manual' ? '' : 'hidden'}>
        <div class="grid2">
          ${numIn('kcal', 'Calorias (kcal)', '', 'm')}${numIn('prot', 'Proteínas (g)', '', 'm')}
          ${numIn('carb', 'Carboidratos (g)', '', 'm')}${numIn('gord', 'Gorduras (g)', '', 'm')}
          ${numIn('fibra', 'Fibras (g)', '', 'm')}${numIn('sodio', 'Sódio (mg)', '2000', 'm')}
          ${numIn('acucarAd', 'Açúcares adicionados – máx. (g)', '', 'm')}${numIn('aguaMl', 'Água (ml)', '', 'm')}
        </div>
        <button class="btn small ghost" data-copyauto>Preencher com os valores calculados</button>
      </div>
    </section>

    <section class="card">
      <div class="card-title"><h3>Treino</h3></div>
      <div class="field"><span>Descanso padrão entre séries</span>${chips('restSec', ['45', '60', '90', '120', '180'].map(s => ({ id: s, label: s + ' s' })), String(p.restSec || 90))}</div>
    </section>

    <section class="card" data-syncbox></section>

    <section class="card">
      <div class="card-title"><h3>Backup em arquivo</h3></div>
      <p class="hint">Gera um arquivo com todos os seus dados. No celular, você pode salvá-lo direto no Google Drive ou no OneDrive.</p>
      <label class="check"><input type="checkbox" data-withphotos> Incluir as fotos (o arquivo fica bem maior)</label>
      <div class="row gap wrap">
        <button class="btn primary-soft" data-export>Exportar backup</button>
        <label class="btn ghost">Importar backup<input type="file" accept=".json,application/json" data-import hidden></label>
      </div>
    </section>

    <section class="card">
      <div class="card-title"><h3>Aparência</h3></div>
      ${chips('theme', [{ id: 'auto', label: 'Automático' }, { id: 'light', label: 'Claro' }, { id: 'dark', label: 'Escuro' }], localStorage.getItem('df.theme') || 'auto')}
    </section>

    <section class="card about">
      <p><b>Diário Fit</b> · versão ${CONFIG.VERSION}</p>
      <p class="hint">Valores nutricionais: Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/UNICAMP, 2011; e IBGE, Pesquisa de Orçamentos Familiares 2008-2009 – Tabelas de Composição Nutricional dos Alimentos Consumidos no Brasil (inclui açúcares totais e de adição). O limite de açúcares adicionados segue a OMS (menos de 10% das calorias).
      As metas são estimativas pela fórmula de Mifflin-St Jeor; para um plano individual, consulte um nutricionista.</p>
      <p class="hint">Medidas: % de gordura estimada pela fórmula da Marinha dos EUA (Hodgdon e Beckett); classificações de IMC e relação cintura/quadril da OMS; relação cintura/altura com corte de 0,5.</p>
      <p class="hint">Os dados e as fotos ficam salvos neste aparelho e, se conectado, numa pasta privada do app no seu Google Drive.</p>
    </section>
  </div>`;

  // ---- Perfil / metas
  const box = el.querySelector('[data-auto]');
  const showAuto = () => {
    const t = computeTargets(store.getProfile());
    box.innerHTML = t ? `<div class="stats">
        <div class="stat"><span>Metabolismo basal</span><b>${fmt(t.tmb)} kcal</b></div>
        <div class="stat"><span>Gasto diário</span><b>${fmt(t.get)} kcal</b></div>
        <div class="stat"><span>Meta de calorias</span><b>${fmt(t.kcal)} kcal</b></div>
        <div class="stat"><span>Proteínas</span><b>${fmt(t.prot)} g</b></div>
        <div class="stat"><span>Carboidratos</span><b>${fmt(t.carb)} g</b></div>
        <div class="stat"><span>Gorduras</span><b>${fmt(t.gord)} g</b></div>
        <div class="stat"><span>Fibras</span><b>${fmt(t.fibra)} g</b></div>
        <div class="stat"><span>Açúcares adic. (máx.)</span><b>${fmt(t.acucarAd)} g</b></div>
        <div class="stat"><span>Água</span><b>${fmt(t.aguaMl / 1000, 2)} L</b></div></div>`
      : '<p class="hint">Preencha sexo, idade, altura e peso para calcular as metas.</p>';
  };
  showAuto();
  let patch = {};
  const saveP = debounce(async () => { const pp = patch; patch = {}; await store.saveProfile(pp); showAuto(); }, 350);
  el.querySelectorAll('[data-p]').forEach(i => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => {
    patch[i.dataset.p] = i.tagName === 'SELECT' ? i.value : num(i.value); saveP();
  }));
  const saveManual = debounce(() => {
    const m = {}; el.querySelectorAll('[data-m]').forEach(i => { const v = num(i.value); if (v != null) m[i.dataset.m] = v; });
    store.saveProfile({ manualTargets: m });
  }, 350);
  el.querySelectorAll('[data-m]').forEach(i => i.addEventListener('input', saveManual));
  el.querySelector('[data-manual]').addEventListener('change', e => {
    el.querySelector('[data-manualbox]').hidden = !e.target.checked;
    store.saveProfile({ targetsMode: e.target.checked ? 'manual' : 'auto' });
  });
  el.querySelector('[data-copyauto]').addEventListener('click', () => {
    const t = computeTargets(store.getProfile());
    if (!t) return toast('Preencha o perfil primeiro');
    ['kcal', 'prot', 'carb', 'gord', 'fibra', 'sodio', 'acucarAd', 'aguaMl'].forEach(k => { const i = el.querySelector(`[data-m="${k}"]`); if (i) i.value = dec(t[k]); });
    saveManual();
  });
  bindChips(el, (name, v) => {
    if (name === 'sex') { patch.sex = v; saveP(); }
    if (name === 'restSec') store.saveProfile({ restSec: v ? Number(v) : 90 });
    if (name === 'theme') { const th = v || 'auto'; localStorage.setItem('df.theme', th); applyTheme(); }
  });

  // ---- Sincronização
  const syncBox = el.querySelector('[data-syncbox]');
  const drawSync = () => {
    const configured = sync.isConfigured(), connected = sync.isConnected();
    const { status, msg } = sync.getStatus();
    const last = sync.lastSync();
    const statusTxt = { ok: '✓ Sincronizado', syncing: '↻ Sincronizando…', pending: '↻ Alterações aguardando envio', login: '⚠ É preciso entrar no Google de novo', offline: '⚠ Sem internet — os dados ficam no aparelho e sobem depois', error: '⚠ Erro ao sincronizar', off: '' }[status] || '';
    syncBox.innerHTML = `<div class="card-title"><h3>Google Drive</h3></div>
      ${!configured ? `<p class="hint">Para sincronizar celular e computador, crie o "ID do cliente" no Google Cloud (passo a passo no arquivo LEIA-ME) e cole aqui:</p>
        <label class="field"><span>ID do cliente Google (OAuth)</span><input class="input" data-cid placeholder="xxxxxxxx.apps.googleusercontent.com"></label>
        <button class="btn primary block" data-savecid>Salvar</button>`
      : !connected ? `<p class="hint">Conecte para que celular e computador tenham os mesmos dados. O app só tem acesso a uma pasta própria e oculta no seu Drive — não enxerga seus outros arquivos.</p>
        <button class="btn primary block" data-connect>Conectar ao Google Drive</button>
        <button class="btn ghost small mt" data-resetcid>Trocar ID do cliente</button>`
      : `<p class="sync-status ${status}">${esc(statusTxt)}</p>${msg ? `<p class="hint">${esc(msg)}</p>` : ''}
        <p class="hint">Última sincronização: ${last ? new Date(last).toLocaleString('pt-BR') : 'nunca'}</p>
        <div class="row gap wrap"><button class="btn primary-soft" data-syncnow>Sincronizar agora</button><button class="btn ghost" data-disconnect>Desconectar</button></div>
        <label class="check"><input type="checkbox" data-wifi ${sync.photosWifiOnly() ? 'checked' : ''}> Enviar e baixar fotos só no Wi-Fi</label>`}`;
    syncBox.querySelector('[data-wifi]')?.addEventListener('change', e => { sync.setPhotosWifiOnly(e.target.checked); if (!e.target.checked) sync.syncNow(); });
    syncBox.querySelector('[data-savecid]')?.addEventListener('click', () => {
      const v = syncBox.querySelector('[data-cid]').value.trim();
      if (!/\.apps\.googleusercontent\.com$/.test(v)) return toast('O ID deve terminar em .apps.googleusercontent.com');
      sync.setClientId(v); drawSync();
    });
    syncBox.querySelector('[data-connect]')?.addEventListener('click', () => sync.connect());
    syncBox.querySelector('[data-resetcid]')?.addEventListener('click', () => { sync.setClientId(''); drawSync(); });
    syncBox.querySelector('[data-syncnow]')?.addEventListener('click', () => sync.syncNow({ interactive: true }));
    syncBox.querySelector('[data-disconnect]')?.addEventListener('click', () => { sync.disconnect(); drawSync(); toast('Desconectado. Os dados continuam neste aparelho.'); });
  };
  drawSync();
  const off = sync.onStatus(drawSync);

  // ---- Backup
  el.querySelector('[data-export]').addEventListener('click', async () => {
    const backup = { app: 'diariofit', version: 1, exportedAt: new Date().toISOString(), records: store.allRaw() };
    if (el.querySelector('[data-withphotos]').checked) {
      toast('Preparando as fotos…');
      backup.photos = [];
      for (const r of store.query('photo')) {
        const b = await store.getBlob(r.id);
        if (b) backup.photos.push({ id: r.id, data: await blobToDataURL(b.full) });
      }
    }
    const data = JSON.stringify(backup);
    const name = `diariofit-backup-${todayISO()}${backup.photos ? '-com-fotos' : ''}.json`;
    const file = new File([data], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Backup Diário Fit' }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  el.querySelector('[data-import]').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!Array.isArray(j.records)) throw new Error('formato');
      const n = await store.mergeRecords(j.records);
      let nf = 0;
      if (Array.isArray(j.photos)) {
        const have = new Set(await store.blobIds());
        for (const ph of j.photos) {
          if (!ph?.id || have.has(ph.id) || !store.get(ph.id) || !/^data:image\//.test(ph.data || '')) continue;
          const full = await (await fetch(ph.data)).blob();
          await store.putBlob({ id: ph.id, full, thumb: await makeThumb(full) });
          nf++;
        }
        if (nf) store.notify('local');
      }
      toast(`Backup importado: ${n} registro${n === 1 ? '' : 's'} atualizado${n === 1 ? '' : 's'}${nf ? ` e ${nf} foto${nf === 1 ? '' : 's'}` : ''}`);
    } catch (err) { console.error(err); toast('Arquivo inválido. Escolha um backup exportado pelo Diário Fit.'); }
    e.target.value = '';
  });

  return () => off();
}

export function applyTheme() {
  const th = localStorage.getItem('df.theme') || 'auto';
  if (th === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', th);
  const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b0b0b' : '#f9f9f9');
}
