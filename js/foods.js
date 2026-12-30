// Base de alimentos (TACO + IBGE/POF + alimentos criados pelo usuário), busca e cálculos nutricionais.
import * as store from './store.js';
import { norm } from './util.js';

export const MEALS = [
  { id: 'cafe', label: 'Café da manhã' },
  { id: 'lanche1', label: 'Lanche da manhã' },
  { id: 'almoco', label: 'Almoço' },
  { id: 'lanche2', label: 'Lanche da tarde' },
  { id: 'jantar', label: 'Jantar' },
  { id: 'ceia', label: 'Ceia' },
];
export const mealLabel = id => MEALS.find(m => m.id === id)?.label || id;

// Nutrientes acompanhados (valores sempre por 100 g na base).
// Um nutriente ausente em per100 significa "não informado pela fonte" (diferente de zero).
export const NUTRIENTS = [
  { k: 'kcal', label: 'Calorias', unit: 'kcal', dec: 0 },
  { k: 'prot', label: 'Proteínas', unit: 'g', dec: 1 },
  { k: 'carb', label: 'Carboidratos', unit: 'g', dec: 1 },
  { k: 'acucar', label: 'Açúcares totais', unit: 'g', dec: 1 },
  { k: 'acucarAd', label: 'Açúcares adicionados', unit: 'g', dec: 1 },
  { k: 'gord', label: 'Gorduras totais', unit: 'g', dec: 1 },
  { k: 'satur', label: 'Gorduras saturadas', unit: 'g', dec: 1 },
  { k: 'trans', label: 'Gorduras trans', unit: 'g', dec: 2 },
  { k: 'fibra', label: 'Fibras', unit: 'g', dec: 1 },
  { k: 'sodio', label: 'Sódio', unit: 'mg', dec: 0 },
  { k: 'colest', label: 'Colesterol', unit: 'mg', dec: 0 },
  { k: 'calcio', label: 'Cálcio', unit: 'mg', dec: 0 },
  { k: 'ferro', label: 'Ferro', unit: 'mg', dec: 1 },
  { k: 'potassio', label: 'Potássio', unit: 'mg', dec: 0 },
  { k: 'vitc', label: 'Vitamina C', unit: 'mg', dec: 1 },
];
const NK = NUTRIENTS.map(n => n.k);
export const hasValue = (per100, k) => per100?.[k] != null;

let taco = [];
let tacoCats = [];
let ibge = [];
function per100From(cols, o) {
  const per100 = {};
  NK.forEach(k => { if (cols.includes(k)) per100[k] = o[k] || 0; }); // só o que a fonte mede
  return per100;
}
/** Carrega as duas bases: TACO (UNICAMP) e IBGE/POF 2008-2009 (que traz açúcares). */
export async function loadFoods() {
  const [t, b] = await Promise.all([fetch('data/taco.json').then(r => r.json()), fetch('data/ibge.json').then(r => r.json())]);
  tacoCats = t.cats;
  taco = t.rows.map(row => {
    const o = {}; t.cols.forEach((c, i) => o[c] = row[i]);
    return { ref: 'taco:' + o.id, name: o.nome, sub: tacoCats[o.cat], per100: per100From(t.cols, o), source: 'TACO', _n: norm(o.nome) };
  });
  ibge = b.rows.map(row => {
    const o = {}; b.cols.forEach((c, i) => o[c] = row[i]);
    return { ref: 'ibge:' + o.id, name: o.nome, sub: 'Alimentos consumidos no Brasil', per100: per100From(b.cols, o), source: 'IBGE', _n: norm(o.nome) };
  });
}
export const sourceLabel = f => (f.source === 'TACO' ? 'TACO · ' + f.sub : f.source === 'IBGE' ? 'IBGE' : f.sub || '');

function customFoods() {
  return store.query('customFood').map(f => ({
    ref: 'custom:' + f.id, name: f.name, sub: f.brand ? f.brand : 'Meu alimento', per100: f.per100,
    portions: f.portions || [], source: 'Meu', _n: norm(f.name + ' ' + (f.brand || '')), custom: f,
  }));
}

export function getFood(ref) {
  if (!ref) return null;
  if (ref.startsWith('taco:')) return taco.find(f => f.ref === ref) || null;
  if (ref.startsWith('ibge:')) return ibge.find(f => f.ref === ref) || null;
  if (ref.startsWith('custom:')) return customFoods().find(f => f.ref === ref) || null;
  return null;
}

// Metadados por alimento: favorito e medidas caseiras (ex.: "1 colher de sopa = 25 g")
export const metaId = ref => 'meta:' + ref;
export function getMeta(ref) { return store.get(metaId(ref)) || { id: metaId(ref), kind: 'foodMeta', ref, fav: false, portions: [] }; }
export function saveMeta(ref, patch) { return store.save({ ...getMeta(ref), ...patch }); }
export function portionsFor(food) {
  const meta = getMeta(food.ref);
  return [...(food.portions || []), ...(meta.portions || [])];
}

/** Busca: todas as palavras digitadas precisam aparecer (ignora acentos). */
export function searchFoods(q, limit = 60) {
  const toks = norm(q).split(/[\s,]+/).filter(Boolean);
  if (!toks.length) return [];
  const favs = new Set(store.query('foodMeta', m => m.fav).map(m => m.ref));
  const recent = recentRefs();
  const all = [...customFoods(), ...taco, ...ibge];
  const res = [];
  for (const f of all) {
    if (!toks.every(t => f._n.includes(t))) continue;
    let score = 0;
    if (f._n.startsWith(toks[0])) score += 30;
    if (f._n.split(/[\s,]+/).includes(toks[0])) score += 10;
    if (favs.has(f.ref)) score += 25;
    const ri = recent.indexOf(f.ref); if (ri >= 0) score += 20 - Math.min(ri, 15);
    if (f.custom) score += 8;
    if (hasValue(f.per100, 'acucar')) score += 6; // prefere itens com açúcares informados
    if (/\bcru[a]?\b/.test(f._n)) score -= 3; // prioriza preparados (cozido, grelhado) que são mais registrados
    score -= f.name.length / 40;
    res.push({ f, score });
  }
  res.sort((a, b) => b.score - a.score);
  return res.slice(0, limit).map(r => r.f);
}

/** Alimentos usados recentemente (ordem do mais recente) */
export function recentRefs(limit = 40) {
  const entries = store.query('food').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const out = [];
  for (const e of entries) { if (!out.includes(e.ref)) out.push(e.ref); if (out.length >= limit) break; }
  return out;
}
export function lastGramsFor(ref) {
  let best = null;
  for (const e of store.query('food', e => e.ref === ref)) if (!best || e.updatedAt > best.updatedAt) best = e;
  return best ? { grams: best.grams, qty: best.qty, unit: best.unit } : null;
}
export function favoriteFoods() {
  return store.query('foodMeta', m => m.fav).map(m => getFood(m.ref)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}
export function myFoods() { return customFoods().sort((a, b) => a.name.localeCompare(b.name)); }

/** Nutrientes para uma quantidade em gramas. Nutriente não informado pela fonte => null. */
export function scale(per100, grams) {
  const o = {}; const f = (grams || 0) / 100;
  NK.forEach(k => o[k] = hasValue(per100, k) ? per100[k] * f : null);
  return o;
}
/**
 * Soma os nutrientes dos itens. Em t.missing[k] fica quantos itens não informam aquele nutriente
 * (ex.: alimentos da TACO não têm açúcares), para a tela avisar que o total é parcial.
 */
export function sumNutrients(entries) {
  const t = { missing: {} }; NK.forEach(k => { t[k] = 0; t.missing[k] = 0; });
  for (const e of entries) {
    const n = scale(e.per100, e.grams);
    NK.forEach(k => { if (n[k] == null) t.missing[k]++; else t[k] += n[k]; });
  }
  return t;
}
export function foodsOfDay(date) {
  return store.query('food', e => e.date === date).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

// ---------- Metas nutricionais ----------
export const ACTIVITY = [
  { id: 'sed', f: 1.2, label: 'Sedentário (pouco ou nenhum exercício)' },
  { id: 'leve', f: 1.375, label: 'Leve (1–3 treinos/semana)' },
  { id: 'mod', f: 1.55, label: 'Moderado (3–5 treinos/semana)' },
  { id: 'alto', f: 1.725, label: 'Intenso (6–7 treinos/semana)' },
  { id: 'atleta', f: 1.9, label: 'Muito intenso (2 treinos/dia ou trabalho físico)' },
];
export const GOALS = [
  { id: 'perder', f: 0.8, label: 'Perder gordura (−20%)' },
  { id: 'perder-leve', f: 0.9, label: 'Perder gordura devagar (−10%)' },
  { id: 'manter', f: 1.0, label: 'Manter o peso' },
  { id: 'ganhar', f: 1.1, label: 'Ganhar massa (+10%)' },
];

/** Calcula metas pela fórmula de Mifflin-St Jeor. Devolve null se faltar algum dado. */
export function computeTargets(p) {
  const { sex, age, heightCm, weightKg } = p;
  if (!sex || !age || !heightCm || !weightKg) return null;
  const tmb = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'M' ? 5 : -161);
  const act = ACTIVITY.find(a => a.id === (p.activity || 'mod'))?.f || 1.55;
  const goal = GOALS.find(g => g.id === (p.goal || 'manter'))?.f || 1;
  const get_ = tmb * act;
  const kcal = Math.round(get_ * goal / 10) * 10;
  const protPerKg = p.protPerKg || (p.goal?.startsWith('perder') ? 2.0 : 1.8);
  const fatPerKg = p.fatPerKg || 0.8;
  const prot = Math.round(protPerKg * weightKg);
  const gord = Math.round(fatPerKg * weightKg);
  const carb = Math.max(0, Math.round((kcal - prot * 4 - gord * 9) / 4));
  const fibra = Math.max(25, Math.round(kcal / 1000 * 14));
  const aguaMl = Math.round(weightKg * 35 / 50) * 50;
  const acucarAd = Math.round(kcal * 0.10 / 4); // OMS: açúcares livres abaixo de 10% das calorias
  return { tmb: Math.round(tmb), get: Math.round(get_), kcal, prot, carb, gord, fibra, sodio: 2000, acucarAd, aguaMl, protPerKg, fatPerKg };
}

/** Metas em uso: automáticas (calculadas) ou personalizadas (ex.: plano do nutricionista). */
export function activeTargets() {
  const p = store.getProfile();
  if (p.targetsMode === 'manual' && p.manualTargets?.kcal) return { ...p.manualTargets, manual: true };
  return computeTargets(p);
}
