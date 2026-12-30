// Medidas corporais: definições, índices calculados e metas do corpo.
// Cada dia tem no máximo um registro de medidas (id "body:AAAA-MM-DD").
import * as store from './store.js';
import { parseISO } from './util.js';

export const GROUPS = [
  { id: 'comp', label: 'Composição corporal' },
  { id: 'tronco', label: 'Tronco' },
  { id: 'bracos', label: 'Braços' },
  { id: 'pernas', label: 'Pernas' },
];

const cm = (k, label, g, tip, short) => ({ k, label, short: short || label, unit: 'cm', dec: 1, g, tip, min: 10, max: 250 });
export const MEASURES = [
  { k: 'peso', label: 'Peso', short: 'Peso', unit: 'kg', dec: 1, g: 'comp', tip: 'Em jejum, depois de ir ao banheiro', min: 20, max: 400 },
  { k: 'gordura', label: 'Gordura corporal', short: 'Gordura', unit: '%', dec: 1, g: 'comp', tip: 'Bioimpedância ou adipômetro', min: 2, max: 70 },
  { k: 'musculo', label: 'Massa muscular', short: 'Músculo', unit: 'kg', dec: 1, g: 'comp', tip: 'Da balança de bioimpedância', min: 5, max: 200 },
  { k: 'visceral', label: 'Gordura visceral', short: 'Visceral', unit: 'nível', dec: 0, g: 'comp', tip: 'Da balança de bioimpedância', min: 1, max: 60 },
  cm('pescoco', 'Pescoço', 'tronco', 'Logo abaixo do pomo de adão'),
  cm('ombros', 'Ombros', 'tronco', 'Volta na parte mais larga'),
  cm('peito', 'Peitoral', 'tronco', 'Na linha dos mamilos, após soltar o ar'),
  cm('cintura', 'Cintura', 'tronco', 'Parte mais estreita, entre costelas e umbigo'),
  cm('abdomen', 'Abdômen', 'tronco', 'Na altura do umbigo, sem encolher a barriga'),
  cm('quadril', 'Quadril', 'tronco', 'Parte mais larga do bumbum'),
  cm('bracoD', 'Braço direito', 'bracos', 'Meio do braço, sempre do mesmo jeito', 'Braço D'),
  cm('bracoE', 'Braço esquerdo', 'bracos', 'Meio do braço, sempre do mesmo jeito', 'Braço E'),
  cm('antebracoD', 'Antebraço direito', 'bracos', 'Parte mais grossa', 'Antebraço D'),
  cm('antebracoE', 'Antebraço esquerdo', 'bracos', 'Parte mais grossa', 'Antebraço E'),
  cm('coxaD', 'Coxa direita', 'pernas', 'Parte mais grossa, logo abaixo do glúteo', 'Coxa D'),
  cm('coxaE', 'Coxa esquerda', 'pernas', 'Parte mais grossa, logo abaixo do glúteo', 'Coxa E'),
  cm('panturrilhaD', 'Panturrilha direita', 'pernas', 'Parte mais grossa', 'Panturrilha D'),
  cm('panturrilhaE', 'Panturrilha esquerda', 'pernas', 'Parte mais grossa', 'Panturrilha E'),
];
export const MKEYS = MEASURES.map(m => m.k);

// Índices calculados a partir das medidas + perfil (altura e sexo)
export const DERIVED = [
  { k: 'imc', label: 'IMC', short: 'IMC', unit: '', dec: 1 },
  { k: 'gorduraEst', label: 'Gordura estimada (Marinha EUA)', short: 'Gordura est.', unit: '%', dec: 1 },
  { k: 'massaMagra', label: 'Massa magra', short: 'Massa magra', unit: 'kg', dec: 1 },
  { k: 'massaGorda', label: 'Massa de gordura', short: 'Massa gorda', unit: 'kg', dec: 1 },
  { k: 'rce', label: 'Relação cintura/altura', short: 'Cintura/altura', unit: '', dec: 2 },
  { k: 'rcq', label: 'Relação cintura/quadril', short: 'Cintura/quadril', unit: '', dec: 2 },
];
export const METRICS = [...MEASURES, ...DERIVED];
export const metricDef = k => METRICS.find(m => m.k === k);

/** % de gordura pela fórmula da Marinha dos EUA (fita métrica; erro típico de 3 a 4 pontos). */
export function navyBodyFat(m, heightCm, sex) {
  const L = Math.log10, h = heightCm;
  if (!h || !m.pescoco) return null;
  let v = null;
  if (sex === 'M') {
    const ab = m.abdomen ?? m.cintura; // o método usa a medida na altura do umbigo
    if (ab && ab - m.pescoco > 0) v = 495 / (1.0324 - 0.19077 * L(ab - m.pescoco) + 0.15456 * L(h)) - 450;
  } else if (sex === 'F') {
    const w = m.cintura ?? m.abdomen;
    if (w && m.quadril && w + m.quadril - m.pescoco > 0) v = 495 / (1.29579 - 0.35004 * L(w + m.quadril - m.pescoco) + 0.221 * L(h)) - 450;
  }
  return v != null && v >= 2 && v <= 65 ? v : null;
}

export function derived(m, profile = store.getProfile()) {
  const h = profile.heightCm, o = {};
  if (m.peso && h) o.imc = m.peso / (h / 100) ** 2;
  const waist = m.cintura ?? m.abdomen;
  if (waist && h) o.rce = waist / h;
  if (m.cintura && m.quadril) o.rcq = m.cintura / m.quadril;
  o.gorduraEst = navyBodyFat(m, h, profile.sex);
  const bf = m.gordura ?? o.gorduraEst;
  if (bf != null && m.peso) { o.massaGorda = m.peso * bf / 100; o.massaMagra = m.peso - o.massaGorda; }
  return o;
}

export function valueOf(rec, k, profile) {
  if (MKEYS.includes(k)) return rec[k] ?? null;
  return derived(rec, profile)[k] ?? null;
}

export function listMeasures() { return store.query('body').sort((a, b) => a.date.localeCompare(b.date)); }

/** Pontos {date, v} de uma medida ou índice ao longo do tempo. */
export function series(k, profile = store.getProfile()) {
  return listMeasures().map(r => ({ date: r.date, v: valueOf(r, k, profile), id: r.id })).filter(p => p.v != null && isFinite(p.v));
}

/** Retrato com o último valor conhecido de cada medida (até a data informada). */
export function snapshot(upTo = '9999-12-31', from = '0000-01-01') {
  const s = {}, dates = {};
  for (const r of listMeasures()) {
    if (r.date > upTo || r.date < from) continue;
    MKEYS.forEach(k => { if (r[k] != null) { s[k] = r[k]; dates[k] = r.date; } });
  }
  return { values: s, dates };
}
/** Primeiro valor conhecido de cada medida a partir da data. */
export function snapshotFrom(from) {
  const s = {}, dates = {};
  for (const r of listMeasures()) {
    if (r.date < from) continue;
    MKEYS.forEach(k => { if (r[k] != null && s[k] == null) { s[k] = r[k]; dates[k] = r.date; } });
  }
  return { values: s, dates };
}

/** Valor da medida mais próxima da data (dentro de maxDays). Usado nas legendas das fotos. */
export function nearestValue(k, date, maxDays = 10) {
  const t = parseISO(date).getTime();
  let best = null, bd = Infinity;
  for (const r of listMeasures()) {
    if (r[k] == null) continue;
    const d = Math.abs(parseISO(r.date).getTime() - t) / 864e5;
    if (d < bd) { bd = d; best = r; }
  }
  return best && bd <= maxDays ? { v: best[k], date: best.date } : null;
}

/** Salva as medidas de um dia. Campos em branco não são gravados. Devolve true se o peso do perfil mudou. */
export async function saveMeasure({ date, values, note, oldId }) {
  const id = 'body:' + date;
  const existing = store.get(id);
  let rec;
  if (oldId === id || !existing) {
    rec = { id, kind: 'body', date, note: note || '' };
    if (existing) rec.createdAt = existing.createdAt;
  } else {
    rec = { ...existing, note: [existing.note, note].filter(Boolean).join(' · ') }; // junta com o registro que já existe nesse dia
  }
  MKEYS.forEach(k => { if (values[k] != null) rec[k] = values[k]; else if (oldId === id || !existing) delete rec[k]; });
  if (oldId && oldId !== id) await store.remove(oldId);
  await store.save(rec);
  return updateProfileWeight();
}

/** Mantém o peso do perfil (usado nas metas de calorias) igual ao da medição mais recente. */
export async function updateProfileWeight() {
  const w = listMeasures().filter(r => r.peso != null).at(-1);
  const p = store.getProfile();
  if (w && w.peso !== p.weightKg) { await store.saveProfile({ weightKg: w.peso }); return true; }
  return false;
}

// ---------- Objetivo (foto alvo, lembretes e metas do corpo): registro único sincronizado ----------
export function getGoal() { return store.get('goal') || { id: 'goal', kind: 'goal', freq: 'diario', pose: 'frente', alvos: {} }; }
export function saveGoal(patch) { return store.save({ ...getGoal(), ...patch, id: 'goal', kind: 'goal' }); }

// ---------- Classificações (com texto, nunca só cor) ----------
export function classifyIMC(v) {
  if (v == null) return null;
  if (v < 18.5) return { txt: 'Abaixo do peso', ok: false };
  if (v < 25) return { txt: 'Peso adequado', ok: true };
  if (v < 30) return { txt: 'Sobrepeso', ok: false };
  if (v < 35) return { txt: 'Obesidade grau I', ok: false };
  if (v < 40) return { txt: 'Obesidade grau II', ok: false };
  return { txt: 'Obesidade grau III', ok: false };
}
export function classifyRCE(v) {
  if (v == null) return null;
  if (v < 0.5) return { txt: 'Adequada (abaixo de 0,50)', ok: true };
  if (v < 0.6) return { txt: 'Atenção (0,50 a 0,59)', ok: false };
  return { txt: 'Risco elevado (0,60 ou mais)', ok: false };
}
export function classifyRCQ(v, sex) {
  if (v == null || !sex) return null;
  const lim = sex === 'F' ? 0.85 : 0.9;
  const l = lim.toFixed(2).replace('.', ',');
  return v < lim ? { txt: `Adequada (abaixo de ${l})`, ok: true } : { txt: `Risco aumentado (OMS: ${l} ou mais)`, ok: false };
}
