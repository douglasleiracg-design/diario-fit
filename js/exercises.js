// Biblioteca de exercícios de musculação e tipos de treino.
import * as store from './store.js';
import { norm } from './util.js';

// t: 1 => exercício medido em tempo (segundos) em vez de repetições
const LIB = {
  'Peito': ['Supino reto (barra)', 'Supino reto (halteres)', 'Supino inclinado (barra)', 'Supino inclinado (halteres)', 'Supino declinado', 'Supino na máquina', 'Crucifixo (halteres)', 'Crucifixo inclinado', 'Crossover (polia)', 'Peck deck (voador)', 'Crucifixo na máquina', 'Flexão de braço', 'Pullover'],
  'Costas': ['Puxada frontal (pulley)', 'Puxada com triângulo', 'Puxada supinada', 'Barra fixa', 'Remada curvada (barra)', 'Remada unilateral (halter)', 'Remada baixa (polia)', 'Remada cavalinho', 'Remada na máquina', 'Pulldown (braços estendidos)', 'Levantamento terra', 'Hiperextensão lombar'],
  'Ombros': ['Desenvolvimento (halteres)', 'Desenvolvimento (barra)', 'Desenvolvimento na máquina', 'Desenvolvimento no Smith', 'Desenvolvimento Arnold', 'Elevação lateral', 'Elevação lateral na polia', 'Elevação frontal', 'Crucifixo invertido', 'Face pull', 'Remada alta', 'Encolhimento (trapézio)'],
  'Bíceps': ['Rosca direta (barra)', 'Rosca direta (barra W)', 'Rosca alternada (halteres)', 'Rosca martelo', 'Rosca Scott', 'Rosca concentrada', 'Rosca na polia', 'Rosca inclinada', 'Rosca 21'],
  'Tríceps': ['Tríceps pulley (barra)', 'Tríceps corda', 'Tríceps testa', 'Tríceps francês', 'Tríceps coice', 'Tríceps banco', 'Mergulho (paralelas)', 'Supino fechado'],
  'Pernas – quadríceps': ['Agachamento livre', 'Agachamento no Smith', 'Agachamento goblet', 'Agachamento búlgaro', 'Agachamento hack', 'Leg press 45°', 'Leg press horizontal', 'Cadeira extensora', 'Afundo / avanço', 'Passada', 'Sissy squat'],
  'Pernas – posterior e glúteos': ['Mesa flexora', 'Cadeira flexora', 'Flexora em pé', 'Stiff', 'Levantamento terra romeno', 'Elevação pélvica (hip thrust)', 'Glúteo na polia (coice)', 'Glúteo na máquina', 'Cadeira abdutora', 'Cadeira adutora', 'Good morning'],
  'Panturrilha': ['Panturrilha em pé', 'Panturrilha sentado', 'Panturrilha no leg press'],
  'Abdômen e core': ['Abdominal supra', 'Abdominal infra', 'Abdominal na polia', 'Abdominal na máquina', 'Elevação de pernas', 'Russian twist', 'Roda abdominal', ['Prancha', 1], ['Prancha lateral', 1], ['Vacuum', 1]],
  'Antebraço': ['Rosca de punho', 'Rosca inversa', ['Farmer walk', 1]],
  'Funcional': ['Burpee', 'Kettlebell swing', 'Box jump', 'Thruster', 'Wall ball', ['Corda naval', 1], ['Pular corda', 1], 'Polichinelo', 'Mountain climber'],
};

export const GROUPS = Object.keys(LIB);
export const LIBRARY = [];
for (const [group, list] of Object.entries(LIB)) {
  for (const item of list) {
    const [name, t] = Array.isArray(item) ? item : [item, 0];
    LIBRARY.push({ id: 'lib:' + norm(name).replace(/[^a-z0-9]+/g, '-'), name, group, timed: !!t });
  }
}

export function allExercises() {
  const custom = store.query('customExercise').map(e => ({ id: e.id, name: e.name, group: e.group || 'Meus exercícios', timed: !!e.timed, custom: true }));
  return [...custom, ...LIBRARY];
}
export function findExercise(id) { return allExercises().find(e => e.id === id) || null; }

export const WORKOUT_TYPES = [
  { id: 'musculacao', label: 'Musculação', icon: '🏋️' },
  { id: 'corrida', label: 'Corrida', icon: '🏃' },
  { id: 'natacao', label: 'Natação', icon: '🏊' },
  { id: 'ciclismo', label: 'Ciclismo', icon: '🚴' },
  { id: 'caminhada', label: 'Caminhada', icon: '🚶' },
  { id: 'outro', label: 'Outro', icon: '⚡' },
];
export const typeInfo = id => WORKOUT_TYPES.find(t => t.id === id) || WORKOUT_TYPES[5];

export const OPTIONS = {
  corridaTipo: ['Rodagem', 'Regenerativo', 'Longão', 'Intervalado / tiros', 'Fartlek', 'Progressivo', 'Prova'],
  corridaLocal: ['Rua', 'Esteira', 'Pista', 'Trilha', 'Parque'],
  caminhadaLocal: ['Rua', 'Esteira', 'Parque', 'Trilha'],
  ciclismoLocal: ['Rua / estrada', 'Mountain bike', 'Bike ergométrica', 'Rolo', 'Spinning'],
  piscina: ['25 m', '50 m', 'Águas abertas'],
  estilo: ['Crawl', 'Costas', 'Peito', 'Borboleta', 'Medley', 'Misto'],
  outroAtividade: ['Funcional', 'HIIT', 'CrossFit', 'Pilates', 'Yoga', 'Alongamento', 'Spinning', 'Futebol', 'Vôlei', 'Beach tennis', 'Tênis', 'Lutas', 'Dança', 'Escalada', 'Remo'],
  intensidade: ['Leve', 'Moderada', 'Intensa'],
  serieTipo: [{ id: 'N', label: 'Normal' }, { id: 'A', label: 'Aquecimento' }, { id: 'D', label: 'Drop-set' }, { id: 'F', label: 'Até a falha' }],
};

/** 1RM estimado (fórmula de Epley) */
export const oneRM = (kg, reps) => (kg > 0 && reps > 0 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);

/** Histórico de um exercício: sessões anteriores (mais recente primeiro) e recorde. */
export function exerciseHistory(exId, excludeWorkoutId) {
  const sessions = [];
  for (const w of store.query('workout', w => w.type === 'musculacao' && w.id !== excludeWorkoutId)) {
    for (const ex of w.exercises || []) {
      if (ex.exId === exId) {
        const sets = (ex.sets || []).filter(s => s.kind !== 'A' && (s.reps || s.kg));
        if (sets.length) sessions.push({ date: w.date, created: w.createdAt, sets });
      }
    }
  }
  sessions.sort((a, b) => (b.date.localeCompare(a.date)) || (b.created - a.created));
  let best = null;
  for (const s of sessions) for (const set of s.sets) {
    const e = oneRM(set.kg, set.reps);
    if (e && (!best || e > best.e1rm)) best = { kg: set.kg, reps: set.reps, e1rm: e, date: s.date };
  }
  let maxKg = null;
  for (const s of sessions) for (const set of s.sets) if (set.kg > 0 && (!maxKg || set.kg > maxKg.kg)) maxKg = { kg: set.kg, reps: set.reps, date: s.date };
  return { last: sessions[0] || null, best, maxKg };
}

/** Gasto calórico estimado (aproximação por MET / regra de km × peso). */
export function estimateKcal(w, weightKg) {
  if (!weightKg) return null;
  const h = (w.timeSec || (w.durationMin || 0) * 60) / 3600;
  switch (w.type) {
    case 'corrida': return w.distanceKm ? weightKg * w.distanceKm * 1.0 : null;
    case 'caminhada': return w.distanceKm ? weightKg * w.distanceKm * 0.6 : (h ? 3.5 * weightKg * h : null);
    case 'ciclismo': {
      if (!h) return null;
      const v = w.distanceKm ? w.distanceKm / h : 18;
      const met = v < 16 ? 4 : v < 19 ? 6.8 : v < 22 ? 8 : v < 25 ? 10 : 12;
      return met * weightKg * h;
    }
    case 'natacao': return h ? 7 * weightKg * h : null;
    case 'musculacao': return h ? 5 * weightKg * h : null;
    default: {
      if (!h) return null;
      const met = { Leve: 3.5, Moderada: 5.5, Intensa: 8 }[w.intensity] || 5;
      return met * weightKg * h;
    }
  }
}

/** Resumo curto de um treino para listas */
export function workoutSummary(w) {
  const parts = [];
  if (w.type === 'musculacao') {
    const exs = w.exercises || [];
    const sets = exs.reduce((a, e) => a + (e.sets || []).filter(s => s.reps || s.kg).length, 0);
    let vol = 0; exs.forEach(e => (e.sets || []).forEach(s => { if (s.kind !== 'A') vol += (s.kg || 0) * (s.reps || 0); }));
    parts.push(`${exs.length} exercício${exs.length === 1 ? '' : 's'}`, `${sets} série${sets === 1 ? '' : 's'}`);
    if (vol) parts.push(`${Math.round(vol).toLocaleString('pt-BR')} kg de volume`);
  } else if (w.type === 'natacao') {
    if (w.distanceM) parts.push(`${w.distanceM.toLocaleString('pt-BR')} m`);
  } else if (w.type === 'outro') {
    if (w.activity) parts.push(w.activity);
    if (w.intensity) parts.push(w.intensity.toLowerCase());
  } else if (w.distanceKm) {
    parts.push(`${w.distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km`);
  }
  return parts;
}
