// Motor de figuras: maniquí 2D articulado en SVG, animado entre poses clave.
// Ángulos absolutos en grados: 0 = hacia abajo, 90 = hacia adelante (derecha), 180 = arriba.
const NS = 'http://www.w3.org/2000/svg';
const L = { to: 38, ne: 4, he: 9, ua: 20, fa: 19, th: 27, sh: 27, ft: 8 };
const FLOOR = 137, R = Math.PI / 180;
const INK = '#3B2F2A', FAR = '#CDBFAE';
const st = (p, a, l) => [p[0] + Math.sin(a * R) * l, p[1] + Math.cos(a * R) * l];

/** Cinemática inversa de dos huesos: devuelve [muslo, pierna] para que el tobillo llegue a tg. */
function ik(hip, tg) {
  const dx = tg[0] - hip[0], dy = tg[1] - hip[1];
  const d = Math.min(Math.hypot(dx, dy), L.th + L.sh - 0.01);
  const base = Math.atan2(dx, dy) / R;
  const A = Math.acos((L.th * L.th + d * d - L.sh * L.sh) / (2 * L.th * d)) / R;
  const th = base + A, knee = st(hip, th, L.th);
  return [th, Math.atan2(tg[0] - knee[0], tg[1] - knee[1]) / R];
}

/** Posiciones de todas las articulaciones a partir del vector de ángulos y la cadera. */
function joints(g, hip) {
  const [t, h, c, sup, au, af, bu, bf, lt, ls, mt, ms, fn, fm] = g;
  const sh = st(hip, t, L.to), head = st(sh, t + h, L.ne + L.he), back = t + 90 - 180 * sup;
  const ctrl = st([(hip[0] + sh[0]) / 2, (hip[1] + sh[1]) / 2], back, c);
  const e1 = st(sh, au, L.ua), h1 = st(e1, af, L.fa), e2 = st(sh, bu, L.ua), h2 = st(e2, bf, L.fa);
  const k1 = st(hip, lt, L.th), a1 = st(k1, ls, L.sh), t1 = st(a1, fn, L.ft);
  const k2 = st(hip, mt, L.th), a2 = st(k2, ms, L.sh), t2 = st(a2, fm, L.ft);
  const p0 = st(head, t + h + 55 - 110 * sup, 8), p1 = st(p0, back, 5);
  return { hip, sh, head, ctrl, e1, h1, e2, h2, k1, a1, t1, k2, a2, t2, p0, p1: [p1[0], p1[1] + 6] };
}

/** Convierte una pose legible en { g: ángulos, hip: posición de cadera ya apoyada en el piso }. */
function keyOf(p) {
  const sup = p.sup ? 1 : 0, t = p.t ?? 180, a = p.a ?? [5, 8], b = p.b ?? a;
  let l = p.l ?? [0, 0], m = p.m ?? l, hip = [0, 0];
  if (p.fix) { hip = p.fix; if (p.lt) l = ik(hip, p.lt); if (p.mt) m = ik(hip, p.mt); }
  const f = p.f, fd = s => (sup ? s - 90 : s + 90);
  const fn = Array.isArray(f) ? f[0] : f ?? fd(l[1]), fm = Array.isArray(f) ? f[1] : f ?? fd(m[1]);
  const g = [t, p.h ?? 0, p.c ?? 0, sup, a[0], a[1], b[0], b[1], l[0], l[1], m[0], m[1], fn, fm];
  if (!p.fix) {
    const j = joints(g, hip);
    const ys = [j.a1, j.t1, j.a2, j.t2, j.k1, j.k2, j.h1, j.h2, j.e1, j.e2, j.sh, j.hip].map(q => q[1]);
    ys.push(j.head[1] + 5);
    const cx = p.cx === 'hip' ? 0 : p.cx === 'hands' ? (j.h1[0] + j.h2[0]) / 2 : (j.a1[0] + j.a2[0]) / 2;
    hip = [100 + (p.x || 0) - cx, FLOOR - Math.max(...ys) - (p.lift || 0)];
  }
  return { g, hip };
}

const el = (tag, at, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in at) n.setAttribute(k, at[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const pts = (...ps) => ps.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
const ease = u => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

const figs = new Set();
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const io = new IntersectionObserver(es => es.forEach(e => { if (e.target._fig) e.target._fig.on = e.isIntersecting; }));

function loop(now) {
  for (const f of figs) {
    if (!f.host.isConnected) { figs.delete(f); io.unobserve(f.host); continue; }
    if (f.on) f.tick(now);
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

/** Dibuja los elementos fijos de la escena: piso, colchoneta, cajón o bici. */
function scene(svg, props, color) {
  el('line', { x1: 14, y1: 141, x2: 186, y2: 141, stroke: '#00000014', 'stroke-width': 2, 'stroke-linecap': 'round' }, svg);
  if (props.includes('mat')) el('rect', { x: 22, y: 139, width: 156, height: 5, rx: 2.5, fill: color, opacity: 0.45 }, svg);
  if (props.includes('caja')) el('rect', { x: 100, y: 123, width: 46, height: 18, rx: 3, fill: '#D9C7A8' }, svg);
  if (props.includes('bici')) {
    const b = el('g', { fill: 'none', stroke: '#9A94AB', 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
    el('circle', { cx: 142, cy: 116, r: 21, stroke: color, 'stroke-width': 5 }, b);
    el('circle', { cx: 142, cy: 116, r: 4, fill: color, stroke: 'none' }, b);
    el('path', { d: 'M90 82 L100 120 L142 116 M100 120 L72 139 M142 116 L160 139 M66 139 H166 M134 72 L128 117 M128 70 H140 M82 81 H97' }, b);
    el('circle', { cx: 100, cy: 120, r: 9, 'stroke-width': 2.5 }, b);
  }
}

/**
 * Monta una figura animada dentro de host.
 * ex.k = poses clave, ex.ms = duración de cada transición, ex.pp = ida y vuelta, ex.lin = giro continuo.
 */
export function mountFig(host, ex, color) {
  const keys = (ex.k && ex.k.length ? ex.k : [{}]).map(keyOf);
  const raw = ex.k || [{}];
  let props = [].concat(ex.prop || []);
  const floorWork = raw.some(p => p.sup || p.cx === 'hands' || (p.cx === 'hip' && (p.t ?? 180) < 131));
  if (floorWork && !props.includes('nomat')) props.push('mat');
  const svg = el('svg', { viewBox: '0 0 200 150', 'aria-hidden': 'true' });
  scene(svg, props, color);
  const limb = (stroke, w) => el('polyline', { fill: 'none', stroke, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const armF = limb(FAR, 6.5), legF = limb(FAR, 7.5);
  const torso = el('path', { fill: 'none', stroke: color, 'stroke-width': 12, 'stroke-linecap': 'round' }, svg);
  const pony = limb(INK, 4.5), head = el('circle', { r: L.he, fill: INK }, svg);
  const legN = limb(INK, 7.5), armN = limb(INK, 6.5);
  const gear = [];
  if (props.includes('mancuernas')) gear.push(...['h2', 'h1'].map(k => ({ k, n: el('circle', { r: 5, fill: '#5B556E' }, svg) })));
  if (props.includes('kettlebell')) gear.push({ k: 'hm', dy: 7, n: el('circle', { r: 7.5, fill: '#5B556E' }, svg) });
  if (props.includes('pelota')) gear.push({ k: 'hm', n: el('circle', { r: 8.5, fill: color, stroke: INK, 'stroke-width': 1.5 }, svg) });

  const draw = (g, hip) => {
    const j = joints(g, hip);
    armF.setAttribute('points', pts(j.sh, j.e2, j.h2));
    legF.setAttribute('points', pts(j.hip, j.k2, j.a2, j.t2));
    torso.setAttribute('d', `M${pts(j.hip)} Q${pts(j.ctrl)} ${pts(j.sh)}`);
    pony.setAttribute('points', pts(j.p0, j.p1));
    head.setAttribute('cx', j.head[0].toFixed(1)); head.setAttribute('cy', j.head[1].toFixed(1));
    legN.setAttribute('points', pts(j.hip, j.k1, j.a1, j.t1));
    armN.setAttribute('points', pts(j.sh, j.e1, j.h1));
    j.hm = [(j.h1[0] + j.h2[0]) / 2, (j.h1[1] + j.h2[1]) / 2];
    for (const q of gear) { q.n.setAttribute('cx', j[q.k][0].toFixed(1)); q.n.setAttribute('cy', (j[q.k][1] + (q.dy || 0)).toFixed(1)); }
  };

  const n = keys.length;
  const seq = ex.pp && n > 2 ? [...keys.keys(), ...[...keys.keys()].slice(1, -1).reverse()] : [...keys.keys()];
  const ms = ex.ms || 850, hold = ex.lin ? 0 : ex.hold ?? 180, per = ms + hold, t0 = performance.now() - Math.random() * 400;
  const tick = now => {
    const tau = now - t0, i = Math.floor(tau / per) % seq.length;
    const A = keys[seq[i]], B = keys[seq[(i + 1) % seq.length]];
    let u = Math.min(1, (tau % per) / ms);
    if (!ex.lin) u = ease(u);
    const g = A.g.map((v, x) => {
      let d = B.g[x] - v;
      if (ex.lin) d = ((d + 540) % 360) - 180;
      return v + d * u;
    });
    draw(g, [A.hip[0] + (B.hip[0] - A.hip[0]) * u, A.hip[1] + (B.hip[1] - A.hip[1]) * u]);
  };
  const first = keys[Math.min(ex.show ?? 1, n - 1)];
  draw(first.g, first.hip);
  host.appendChild(svg);
  if (n > 1 && !still) {
    const f = { host, tick, on: false };
    host._fig = f; figs.add(f); io.observe(host);
  }
}
