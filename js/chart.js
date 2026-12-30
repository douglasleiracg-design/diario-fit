// Gráfico de linha (uma série) para a evolução das medidas.
// Linha de 2 px, pontos com anel na cor do fundo, grade discreta, meta tracejada com nome e valor,
// e leitura por toque/mouse (linha vertical + balão) ou pelas setas do teclado.
import { fmt, parseISO } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const H = 210, P = { l: 42, r: 70, t: 16, b: 28 };

function el(name, attrs = {}, parent) {
  const n = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
}
function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw)), f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}
const dm = iso => { const d = parseISO(iso); return `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const my = d => `${MESES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`;

/**
 * data: [{ date: 'AAAA-MM-DD', v: número }] em ordem de data
 * opts: { name, unit, dec, target, minSpan } — minSpan evita que variações mínimas pareçam enormes
 * Devolve uma função para desligar o redimensionamento automático.
 */
export function lineChart(host, data, { name = '', unit = '', dec = 1, target = null, minSpan = 1 } = {}) {
  host.classList.add('chart');
  host.replaceChildren();
  const svg = el('svg', { role: 'img', tabindex: '0', height: H });
  const tip = document.createElement('div');
  tip.className = 'chart-tip'; tip.hidden = true;
  host.append(svg, tip);
  const u = unit ? (unit === '%' ? '%' : ' ' + unit) : '';
  const fv = v => fmt(v, dec) + u;
  if (data.length) svg.setAttribute('aria-label', `${name}: de ${fv(data[0].v)} em ${dm(data[0].date)} até ${fv(data.at(-1).v)} em ${dm(data.at(-1).date)}. Use as setas para ler cada ponto.`);

  let W = 0, pts = [], cross, dot, active = -1;

  function draw() {
    W = host.clientWidth;
    if (!W) return;
    svg.replaceChildren();
    svg.setAttribute('width', W); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const pw = W - P.l - P.r, ph = H - P.t - P.b;

    // Escalas
    const xs = data.map(d => parseISO(d.date).getTime());
    let x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (x1 === x0) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
    const vals = data.map(d => d.v).concat(target != null ? [target] : []);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const span = Math.max(hi - lo, minSpan);
    const mid = (hi + lo) / 2;
    lo = Math.min(lo, mid - span / 2); hi = Math.max(hi, mid + span / 2);
    const step = niceStep((hi - lo) / 3);
    const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const X = t => P.l + ((t - x0) / (x1 - x0)) * pw;
    const Y = v => P.t + (1 - (v - y0) / (y1 - y0)) * ph;
    pts = data.map((d, i) => ({ ...d, x: X(xs[i]), y: Y(d.v) }));

    // Grade e eixo Y (linhas finas e discretas)
    const sdec = Number.isInteger(step) ? 0 : Number.isInteger(Math.round(step * 1e6) / 1e5) ? 1 : 2; // 2,5 → 1 casa; 0,05 → 2
    for (let v = y0; v <= y1 + step / 1000; v += step) {
      el('line', { x1: P.l, x2: W - P.r + 8, y1: Y(v), y2: Y(v), class: 'ch-grid' }, svg);
      el('text', { x: P.l - 8, y: Y(v) + 4, class: 'ch-tick', 'text-anchor': 'end' }, svg).textContent = fmt(v, sdec);
    }
    // Eixo X: datas
    const n = Math.max(2, Math.min(4, Math.floor(pw / 80)));
    const longSpan = x1 - x0 > 200 * 864e5;
    for (let i = 0; i < n; i++) {
      const t = x0 + (i / (n - 1)) * (x1 - x0), d = new Date(t);
      const lbl = longSpan ? my(d) : `${d.getDate()}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      el('text', { x: X(t), y: H - 8, class: 'ch-tick', 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, svg).textContent = lbl;
    }

    // Meta (linha de referência tracejada, com nome e número)
    let targetY = null;
    if (target != null) {
      targetY = Y(target);
      el('line', { x1: P.l, x2: W - P.r + 8, y1: targetY, y2: targetY, class: 'ch-ref' }, svg);
    }

    // Linha e pontos
    if (pts.length > 1) el('path', { d: pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' '), class: 'ch-line' }, svg);
    const showDots = pts.length <= 40;
    pts.forEach((p, i) => { if (showDots || i === pts.length - 1) el('circle', { cx: p.x, cy: p.y, r: 4, class: 'ch-dot' }, svg); });

    // Rótulo do último valor e da meta (à direita); se ficarem próximos, a meta vai para o outro lado da linha
    const last = pts.at(-1);
    let ly = last.y + 4;
    el('text', { x: last.x + 9, y: ly, class: 'ch-end' }, svg).textContent = fv(last.v);
    if (targetY != null) {
      let ty = targetY - 5;
      if (Math.abs(ty - ly) < 14) ty = targetY > ly - 4 ? targetY + 14 : targetY - 5;
      if (Math.abs(ty - ly) < 14) ty = ly + 16;
      el('text', { x: W - 4, y: ty, class: 'ch-reflabel', 'text-anchor': 'end' }, svg).textContent = 'Meta ' + fv(target);
    }

    // Camada de leitura
    cross = el('line', { y1: P.t, y2: P.t + ph, class: 'ch-cross', visibility: 'hidden' }, svg);
    dot = el('circle', { r: 5.5, class: 'ch-dot active', visibility: 'hidden' }, svg);
    const hit = el('rect', { x: P.l - 12, y: 0, width: pw + 24, height: H, class: 'ch-hit' }, svg);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(); });
    if (active >= 0) show(Math.min(active, pts.length - 1));
  }

  function nearest(x) { let bi = 0, bd = Infinity; pts.forEach((p, i) => { const d = Math.abs(p.x - x); if (d < bd) { bd = d; bi = i; } }); return bi; }
  function move(e) { const r = svg.getBoundingClientRect(); show(nearest(e.clientX - r.left)); }
  function show(i) {
    active = i;
    const p = pts[i]; if (!p) return;
    cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.setAttribute('visibility', 'visible');
    // Valor em destaque, data e variação em segundo plano (texto inserido com textContent)
    const prev = pts[i - 1];
    const b = document.createElement('b'); b.textContent = fv(p.v);
    const s = document.createElement('span'); s.textContent = dm(p.date) + '/' + p.date.slice(0, 4);
    tip.replaceChildren(b, s);
    if (prev) {
      const d = p.v - prev.v;
      const c = document.createElement('span');
      c.textContent = (Math.abs(d) < 10 ** -dec / 2 ? 'sem variação' : (d > 0 ? '+' : '−') + fmt(Math.abs(d), dec) + u) + ' desde o anterior';
      tip.append(c);
    }
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = Math.max(0, Math.min(W - tw, p.x - tw / 2)) + 'px';
    tip.style.top = Math.max(0, p.y - tip.offsetHeight - 12) + 'px';
  }
  function hide() { active = -1; tip.hidden = true; cross?.setAttribute('visibility', 'hidden'); dot?.setAttribute('visibility', 'hidden'); }

  svg.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = active < 0 ? pts.length - 1 : active + (e.key === 'ArrowRight' ? 1 : -1);
    show(Math.max(0, Math.min(pts.length - 1, i)));
  });
  svg.addEventListener('focus', () => { if (active < 0 && pts.length) show(pts.length - 1); });
  svg.addEventListener('blur', hide);

  if (!data.length) return () => { };
  draw();
  const ro = new ResizeObserver(() => { if (host.clientWidth && host.clientWidth !== W) draw(); });
  ro.observe(host);
  return () => ro.disconnect();
}
