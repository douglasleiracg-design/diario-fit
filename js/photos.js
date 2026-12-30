// Fotos de progresso, foto do objetivo ("físico alvo"), lembretes e frases de motivação.
// O registro da foto (data, pose, anotação) é sincronizado como os outros dados;
// a imagem fica no banco "blobs" e vai para o Drive como um arquivo separado.
import * as store from './store.js';
import { processImage, readExifDate } from './image.js';
import { uid, todayISO, isoDate, parseISO } from './util.js';
import { getGoal, saveGoal, listMeasures } from './body.js';

export const POSES = [
  { id: 'frente', label: 'Frente' },
  { id: 'lado', label: 'Lado' },
  { id: 'costas', label: 'Costas' },
  { id: 'outra', label: 'Outra' },
];
export const poseLabel = id => POSES.find(p => p.id === id)?.label || 'Outra';

/** Fotos da trajetória (sem a do objetivo), da mais antiga para a mais recente. */
export function listPhotos(pose) {
  return store.query('photo', p => !p.alvo && (!pose || p.pose === pose))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt - b.createdAt));
}
export function targetPhoto() { const g = getGoal(); return g.photoId ? store.get(g.photoId) : null; }
/** Última foto, de preferência na mesma pose da foto do objetivo. */
export function latestPhoto(pose) {
  const all = listPhotos();
  const same = pose ? all.filter(p => p.pose === pose) : [];
  return (same.length ? same : all).at(-1) || null;
}

// ---------- Endereços das imagens (object URLs) ----------
const thumbs = new Map();
export async function thumbURL(id) {
  if (thumbs.has(id)) return thumbs.get(id);
  const b = await store.getBlob(id);
  if (!b) return null;
  const u = URL.createObjectURL(b.thumb || b.full);
  thumbs.set(id, u);
  return u;
}
/** Imagem grande: quem chama deve liberar com URL.revokeObjectURL quando não precisar mais. */
export async function fullURL(id) { const b = await store.getBlob(id); return b ? URL.createObjectURL(b.full) : null; }
function dropThumb(id) { const u = thumbs.get(id); if (u) { URL.revokeObjectURL(u); thumbs.delete(id); } }

/** Preenche as <img data-thumb="id"> de um trecho da tela. Sem imagem no aparelho: mostra "na nuvem". */
export function fillThumbs(root) {
  root.querySelectorAll('img[data-thumb]').forEach(async img => {
    const u = await thumbURL(img.dataset.thumb);
    const box = img.closest('.ph');
    if (u) { img.src = u; box?.classList.remove('missing'); } else box?.classList.add('missing');
  });
}

// ---------- Adicionar / editar / apagar ----------
/** Data provável da foto: a gravada pela câmera; senão a do arquivo; nunca no futuro. */
export async function guessDate(file) {
  const t = todayISO();
  const exif = await readExifDate(file);
  if (exif && exif <= t) return exif;
  const lm = file.lastModified ? isoDate(new Date(file.lastModified)) : t;
  return lm <= t ? lm : t;
}

export async function addPhoto(file, { date, pose = 'frente', note = '', alvo = false }) {
  const img = await processImage(file);
  const id = uid();
  await store.putBlob({ id, full: img.full, thumb: img.thumb });
  const rec = { id, kind: 'photo', date: date || todayISO(), pose, note, w: img.w, h: img.h, size: img.full.size };
  if (alvo) rec.alvo = true;
  try { await navigator.storage?.persist?.(); } catch { }
  return store.save(rec);
}

export async function deletePhoto(id) {
  dropThumb(id);
  await store.deleteBlob(id);
  await store.remove(id);
}

export async function setTargetPhoto(file, pose) {
  const old = getGoal().photoId;
  const rec = await addPhoto(file, { date: todayISO(), pose, alvo: true });
  await saveGoal({ photoId: rec.id, pose });
  if (old && old !== rec.id) await deletePhoto(old);
  markReminderShown(); // o primeiro lembrete vem no próximo ciclo
  return rec;
}
export async function removeTarget() {
  const old = getGoal().photoId;
  await saveGoal({ photoId: null });
  if (old) await deletePhoto(old);
}

// ---------- Jornada ----------
export function journeyStart() {
  const p = listPhotos()[0]?.date, m = listMeasures()[0]?.date;
  return [p, m].filter(Boolean).sort()[0] || null;
}
export function dayNumber(date, start = journeyStart()) {
  return start ? Math.round((parseISO(date) - parseISO(start)) / 864e5) + 1 : null;
}
export function journeyStats() {
  const start = journeyStart();
  if (!start) return null;
  const ms = listMeasures();
  const delta = k => { const s = ms.filter(m => m[k] != null); return s.length >= 2 ? s.at(-1)[k] - s[0][k] : null; };
  return {
    start,
    days: Math.round((parseISO(todayISO()) - parseISO(start)) / 864e5),
    treinos: store.query('workout', w => w.date >= start).length,
    fotos: listPhotos().length,
    dPeso: delta('peso'), dCintura: delta('cintura'), dAbdomen: delta('abdomen'), dGordura: delta('gordura'),
  };
}

// ---------- Lembretes ----------
export const FREQS = [
  { id: 'abrir', label: 'Sempre que abrir o app' },
  { id: 'diario', label: '1 vez por dia' },
  { id: '3dias', label: 'A cada 3 dias' },
  { id: 'semanal', label: '1 vez por semana' },
  { id: 'off', label: 'Desligado' },
];
const LS_LAST = 'df.lastReminder';
export function reminderDue() {
  if (!targetPhoto()) return false;
  const freq = getGoal().freq || 'diario';
  if (freq === 'off') return false;
  const last = Number(localStorage.getItem(LS_LAST)) || 0, now = Date.now();
  if (freq === 'abrir') return now - last > 30 * 60e3; // não repete se o app for reaberto em menos de 30 min
  if (freq === 'diario') return isoDate(new Date(last)) !== todayISO();
  const days = freq === '3dias' ? 3 : 7;
  return now - last > days * 864e5 - 3 * 3600e3;
}
export function markReminderShown() { localStorage.setItem(LS_LAST, String(Date.now())); }

// ---------- Frases de reflexão e motivação ----------
export const PHRASES = [
  'Cada treino é um voto pela pessoa que você quer se tornar.',
  'Você não precisa ser perfeito. Precisa ser constante.',
  'A motivação faz você começar. O hábito faz você continuar.',
  'Progresso lento ainda é progresso.',
  'Seja paciente com o resultado e exigente com a rotina.',
  'Daqui a três meses você vai agradecer por não ter desistido hoje.',
  'Um dia ruim não apaga uma semana boa. Volte ao plano na próxima refeição.',
  'Sua única comparação justa é com quem você era ontem.',
  'Não compare o seu capítulo 1 com o capítulo 20 de outra pessoa.',
  'Resultado é consequência. Hoje, cuide só do processo.',
  'O cansaço passa. O orgulho de ter feito fica.',
  'Consistência vence intensidade.',
  'Cada repetição conta. Cada escolha à mesa também.',
  'Você não chegou até aqui para parar aqui.',
  'Respeite o seu ritmo, mas não pare.',
  'O espelho engana nos dias ruins. As fotos e as medidas mostram a verdade.',
  'Não espere a segunda-feira. A melhor hora é a próxima refeição.',
  'A foto do objetivo é o destino. O seu diário é o mapa.',
  'Descanso também é treino: dormir bem faz parte do plano.',
  'Se está difícil, é porque está mudando alguma coisa.',
  'Hoje é mais um tijolo na construção do seu físico.',
  'Inspire-se no objetivo, mas comemore cada centímetro conquistado.',
  'Você é mais forte do que a desculpa de hoje.',
  'Lembre por que você começou.',
  'Disciplina é lembrar o que você quer de verdade.',
  'Quem registra enxerga. Quem enxerga ajusta.',
  'Pequenas escolhas repetidas todos os dias viram grandes mudanças.',
  'O corpo que você quer está do outro lado dos dias sem vontade.',
  'Faça hoje o que o seu eu do futuro vai agradecer.',
  'Não precisa ser fácil. Precisa valer a pena.',
  'Treino feito é treino que ninguém tira de você.',
  'A pressa atrapalha. A constância constrói.',
  'Quando a vontade faltar, que sobre compromisso.',
  'Você não está começando do zero. Está começando da experiência.',
  'O objetivo não muda. O que muda é o quanto você está perto dele.',
  'Coma para nutrir, treine para evoluir, descanse para crescer.',
  'Cada semana registrada é uma página a mais na sua história.',
  'Grandes resultados são feitos de dias comuns bem vividos.',
  'O primeiro passo você já deu. Agora é um de cada vez.',
  'Cuide do seu corpo: é o único lugar onde você vai morar a vida toda.',
];
export function randomPhrase() {
  const last = Number(localStorage.getItem('df.lastPhrase'));
  let i;
  do { i = Math.floor(Math.random() * PHRASES.length); } while (i === last && PHRASES.length > 1);
  localStorage.setItem('df.lastPhrase', String(i));
  return PHRASES[i];
}
