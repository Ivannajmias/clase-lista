// MyClass: planificador de clases para profes de funcional, pilates y spinning.
import { EX, TIPOS, EST, FASES, NIVELES, ZONAS, MATERIALES } from './data.js';
import { mountFig } from './figure.js';
import { medirBpm } from './bpm.js';
import { generar, vacia, nuevoItem, bloque, uid, desdeRutina } from './gen.js';

const LS = 'claselista.v1';
const DURACIONES = [30, 45, 60, 75, 90];
const HORAS = Array.from({ length: 35 }, (_, i) => `${String(6 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const FRANJAS = [['m', 'Mañana', 12], ['t', 'Tarde', 18], ['n', 'Noche', 24]];
const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const MARGEN_MIN = 3;
const REPS_DEF = 12;
const UNDO_MS = 6000;
const DIAS_SIN_ANIO = 300;
const AJUSTE_MIN = 15;
const MIN_DIA = 1440;
const DIAS_VISIBLES = 14;
const COL_INT = ['', '#9CC5B5', '#B9CF8E', '#E9C46A', '#EE9B5A', '#D9603B'];
const SEG_MIN = 5, SEG_MAX = 1800;
const TABS = ['', 'agenda', 'rutinas', 'lib'];
const API_CANCIONES = 'api/canciones?q=';
const TOL_BPM = 5;
const SUGERIDAS = 20;
const RANGO_PASO = 5;
const TAPS_MIN = 4;
const TAP_PAUSA_MS = 2000;
const SIN_GUARDAR = { rutinas: 'No se guardarán los cambios de la rutina. ¿Salir igual?', clases: 'No se guardarán los cambios de la clase. ¿Salir igual?', nueva: 'Si salís sin guardar, esta clase se borra. ¿Salir igual?' };
const NADA = { id: '', n: 'Ejercicio eliminado', t: [], f: [], z: '', mat: '', niv: 1, k: [{}], d: '', tip: '' };
const RUTINAS = await import('./rutinas.js').then(m => m.RUTINAS, () => []);
const BASE = await import('./canciones.js').then(m => m.CANCIONES.map(([id, n, art, seg, bpm]) => ({ id: 'dz' + id, n, art, seg, bpm })), () => []);

const db = { clases: [], custom: [], favs: [], rutinas: [], borradas: [], canciones: [], ...JSON.parse(localStorage.getItem(LS) || '{}') };
// La copia previa de la clase o rutina en edición (snap) se guarda también, para poder descartar tras una recarga.
const save = () => localStorage.setItem(LS, JSON.stringify({ ...db, snap: ui.snap }));
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ui = {
  sheet: null, run: null, open: null, nueva: null, masFiltros: false,
  lib: { tipo: '', q: '', fase: '', z: '', mat: '', fav: false },
  rut: { tab: 'pre', tipo: '' },
  ag: null,
};

// ---- Utilidades -------------------------------------------------------------
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoy = () => iso(new Date());
const dt = s => new Date(s + 'T12:00');
const mas = (s, n) => { const d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
const fecha = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => dt(s).toLocaleDateString('es', o);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const lejos = s => s < hoy() || s > mas(hoy(), DIAS_SIN_ANIO);
const diaCorto = s => (s === hoy() ? 'Hoy' : s === mas(hoy(), 1) ? 'Mañana' : cap(fecha(s, { weekday: 'short', day: 'numeric', month: 'short', ...(lejos(s) && { year: 'numeric' }) })));
const cant = (n, uno, varios = uno + 's') => `${n} ${n === 1 ? uno : varios}`;
const repsTxt = r => (/^[\d\s–-]+$/.test(r || '') ? `${r} repeticiones` : r);
const franjaDe = h => FRANJAS.find(f => +h.slice(0, 2) < f[2])[0];
const dur = s => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)}:${pad(s % 60)}` : `${s / 60} min`);
const reloj = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;
const exAll = () => [...EX, ...db.custom];

/** Busca un ejercicio. Los creados por la profe toman el dibujo del ejercicio base. */
function getEx(id) {
  const x = exAll().find(e => e.id === id);
  if (!x) return NADA;
  if (!x.base) return x;
  const b = EX.find(e => e.id === x.base) || NADA;
  return { ...b, ...x, k: b.k };
}
const colEx = (ex, tipo) => (ex.f[0] === 'est' ? EST : TIPOS[tipo && ex.t.includes(tipo) ? tipo : ex.t[0]] || EST);
const fig = (ex, tipo, cls = '') => `<i class="fig ${cls}" data-fig="${esc(ex.id)}" data-c="${colEx(ex, tipo).c}" style="--bg:${colEx(ex, tipo).bg}"></i>`;
const segBloque = b => b.rondas * b.items.reduce((s, i) => s + i.seg + b.descanso, 0);
const segClase = c => c.bloques.reduce((s, b) => s + segBloque(b), 0);
const nItems = c => c.bloques.reduce((s, b) => s + b.items.length, 0);
const unidad = (c, n = nItems(c)) => cant(n, c.tipo === 'spinning' ? 'tramo' : 'ejercicio');
const route = () => location.hash.split('/').slice(1);
const esRutina = () => route()[0] === 'rutina';
const cur = () => (esRutina() ? db.rutinas : db.clases).find(c => c.id === route()[1]);
const colBloque = (c, b) => (b.fase === 'est' ? EST.c : TIPOS[c.tipo].c);
const go = h => { location.hash = h; };
const origen = () => ui.origen || '#/';

// ---- Música: una canción por tramo ------------------------------------------
const cancion = it => db.canciones.find(m => m.id === it.mus);
/** Cadencia del tramo como [mínimo, máximo] en rpm, o null si el tramo no tiene cadencia. */
const cadencia = it => { const m = String(it.rpm || getEx(it.ex).rpm || '').match(/\d+/g); return m && [+m[0], +(m[1] || m[0])]; };
/** Una canción encaja si su pulso, o la mitad (se pedalea a medio tiempo), cae en la cadencia del tramo. */
const encaja = (bpm, r) => !!r && [bpm, bpm / 2].some(v => v >= r[0] - TOL_BPM && v <= r[1] + TOL_BPM);
const pideBpm = r => `${r[0]}-${r[1]} BPM, o ${r[0] * 2}-${r[1] * 2} pedaleando a medio tiempo`;
const txtEncaje = (bpm, r) => (!+bpm ? 'Falta el ritmo de la canción: escribilo o marcalo con el botón.' : `${bpm} BPM. ${encaja(+bpm, r) ? 'Va bien con la cadencia de este tramo.' : `No coincide con la cadencia. Para este tramo: ${pideBpm(r)}.`}`);
/** Parte de la canción que suena en un tramo: una ventana del largo del tramo, que la profe mueve. */
const ventana = (it, m) => Math.min(it.seg, m.seg);
const txtRango = (de, win) => `Suena desde ${reloj(de)} hasta ${reloj(de + win)}`;
const pct = (v, m) => `${v / m.seg * 100}%`;
const filaCancion = (m, r, act, extra = '') => `<div class="cn"><button class="cn-m" data-act="${act}" data-id="${esc(m.id)}"><i class="pt ${!m.bpm ? '' : encaja(m.bpm, r) ? 'ok' : 'no'}"></i><span><b>${esc(m.n)}</b><small>${esc([m.art, m.seg && reloj(m.seg), m.bpm && m.bpm + ' BPM'].filter(Boolean).join(' · '))}</small></span></button>${extra}</div>`;

/** Copia las rutinas predeterminadas que falten, salvo las que la profe borró. */
function sembrar(forzar) {
  if (forzar) db.borradas = [];
  const hay = new Set(db.rutinas.map(r => r.pre));
  RUTINAS.filter(r => !hay.has(r.id) && !db.borradas.includes(r.id)).forEach(r =>
    db.rutinas.push({ id: uid(), pre: r.id, tipo: r.tipo, nombre: r.n, desc: r.desc || '', dur: r.dur, nivel: r.nivel, notas: '', bloques: desdeRutina(r) }));
  save();
}
// Tras una recarga (el teléfono puede cerrar la app al cambiar a otra) la edición sigue donde estaba, todavía sin guardar.
// Si se volvió a entrar por otra pantalla, lo no guardado se descarta, igual que al salir.
if (db.snap) { ui.snap = db.snap; if (route()[1] !== ui.snap.id) revertir(); }
delete db.snap;
sembrar();

// ---- Componentes ------------------------------------------------------------
const ICO = {
  home: '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  layers: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M5 9l7 7 7-7"/>', up: '<path d="M5 15l7-7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.500"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>', grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
  more: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>', heart: '<path d="M12 20s-7-4.400-7-9.600A4 4 0 0 1 12 8a4 4 0 0 1 7 2.400C19 15.600 12 20 12 20z"/>',
  spark: '<path d="M12 4l1.800 4.700 4.700 1.800-4.700 1.800L12 17l-1.800-4.700-4.700-1.800 4.700-1.800z"/><path d="M18.500 16v3M17 17.500h3"/>',
  nota: '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>',
  blank: '<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M12 9v6M9 12h6"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
};
const ico = (k, s = 22, w = 2) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICO[k]}</svg>`;
const tabbar = r => `<nav class="tabbar" aria-label="Secciones">${[['', 'home', 'Inicio'], ['agenda', 'cal', 'Agenda'], ['rutinas', 'layers', 'Rutinas'], ['lib', 'grid', 'Ejercicios']]
  .map(([h, i, n]) => `<a href="#/${h}" class="${(r || '') === h ? 'on' : ''}">${ico(i)}<span>${n}</span></a>`).join('')}</nav>`;
const topbar = (back, title, right = '<span class="round"></span>') => `<header class="bar">${back[0] === '#' ? `<a class="round" href="${back}" aria-label="Volver">${ico('back', 26, 2.4)}</a>` : `<button class="round" data-act="${back}" aria-label="Volver">${ico('back', 26, 2.4)}</button>`}<h1>${title}</h1>${right}</header>`;

/** Fila de opciones. act = acción al tocar; cada opción es [valor, texto, subtexto]. */
const pills = (act, k, ops, val, cls = '', extra = '') => `<div class="pills ${cls}">${ops.map(([v, n, s]) =>
  `<button class="pill ${String(val) === String(v) ? 'on' : ''}" data-act="${act}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${String(val) === String(v)}">${esc(n)}${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('')}${extra}</div>`;
const chips = (k, ops, val, todos) => pills('filt', k, (todos ? [['', todos]] : []).concat(ops), val, 'row');
const reparto = c => {
  const col = b => (b.fase === 'est' ? EST.c : TIPOS[c.tipo].c);
  return `<div class="reparto" role="img" aria-label="Reparto del tiempo por bloque">${c.bloques.filter(b => segBloque(b)).map(b => `<i style="flex:${segBloque(b)};background:${col(b)};opacity:${b.fase === 'cal' ? 0.45 : 1}"></i>`).join('')}</div>`;
};

function clsCard(c, conFig) {
  const t = TIPOS[c.tipo], d = c.fecha ? dt(c.fecha) : null;
  const lead = conFig ? fig(getEx(t.demo), c.tipo, 'md')
    : `<div class="when">${d ? `<small>${d.toLocaleDateString('es', { weekday: 'short' }).slice(0, 3)}</small><b>${d.getDate()}</b>` : '<b>·</b>'}</div>`;
  return `<a class="cls" href="#/clase/${c.id}">${lead}
    <div class="cls-m">${conFig && c.hora ? `<b class="hora">${c.hora}</b>` : ''}<b>${esc(c.nombre)}</b><small>${conFig || !c.hora ? '' : c.hora + ' · '}${unidad(c)} · ${NIVELES[c.nivel].toLowerCase()}</small></div>
    <span class="dot" style="background:${t.c}"></span>${ico('next', 18)}</a>`;
}

/** Suma minutos a una hora 'HH:MM' sin salirse del día. */
const sumarMin = (hora, d) => {
  const [h, m] = hora.split(':').map(Number), t = Math.max(0, Math.min(MIN_DIA - AJUSTE_MIN, h * 60 + m + d));
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
};
/** Selector de día y hora: fila de días, franja del día y sus horas. s = { fecha, hora, franja, falta }. */
function cuando(act, s) {
  const prox = Array.from({ length: DIAS_VISIBLES }, (_, i) => mas(hoy(), i));
  const dias = [...new Set([...prox, s.fecha].filter(Boolean))].sort();
  const fr = s.franja || (s.hora ? franjaDe(s.hora) : FRANJAS[0][0]);
  const horas = [...new Set([...HORAS, s.hora].filter(Boolean))].sort().filter(h => franjaDe(h) === fr);
  const etq = d => (d === hoy() ? 'Hoy' : d === mas(hoy(), 1) ? 'Mañana' : prox.includes(d) ? cap(fecha(d, { weekday: 'short' })).slice(0, 3) : cap(fecha(d, { month: 'short' })).slice(0, 3));
  const otro = `<label class="pill otro">Otro<small>día</small><input type="date" data-fecha="${act}" value="${esc(s.fecha)}" aria-label="Elegir otro día"></label>`;
  const fino = d => `<button class="pill" data-act="${act}" data-k="hora" data-v="${sumarMin(s.hora, d)}">${d > 0 ? '+' : '−'}${AJUSTE_MIN} min</button>`;
  return `<h2 class="q">¿Qué día?</h2>
    ${pills(act, 'fecha', dias.map(d => [d, etq(d), dt(d).getDate()]), s.fecha, 'row dias', otro)}
    <h2 class="q">¿A qué hora?</h2>
    ${pills(act, 'franja', FRANJAS.map(f => [f[0], f[1]]), fr, 'g3')}
    ${pills(act, 'hora', horas.map(h => [h, h]), s.hora, 'g4 horas')}
    ${s.hora ? `<div class="fino">${fino(-AJUSTE_MIN)}<b>${s.hora}</b>${fino(AJUSTE_MIN)}</div>` : ''}
    ${s.falta ? '<p class="aviso" role="alert">Falta elegir la hora de la clase.</p>' : ''}`;
}

/** Aplica los filtros de biblioteca o del selector sobre todos los ejercicios. */
function filtrar(f) {
  const q = f.q.trim().toLowerCase();
  return exAll().filter(x => (!f.tipo || x.t.includes(f.tipo)) && (!f.fase || x.f.includes(f.fase)) && (!f.z || x.z === f.z)
    && (!f.mat || x.mat === f.mat) && (!f.fav || db.favs.includes(x.id)) && (!q || x.n.toLowerCase().includes(q)));
}
const nRes = f => `${cant(filtrar(f).length, 'resultado')} · los más usados primero`;
function filtros(f) {
  const base = exAll().filter(x => (!f.tipo || x.t.includes(f.tipo)) && (!f.fase || x.f.includes(f.fase)));
  const uniq = k => [...new Set(base.map(x => x[k]))].map(v => [v, v]);
  const extra = [f.fase, f.mat, f.fav].filter(Boolean).length;
  return `<label class="buscar">${ico('search', 20)}<input type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" value="${esc(f.q)}" data-q></label>
    ${chips('z', uniq('z'), f.z, 'Todos')}
    <div class="sub-f"><small>${nRes(f)}</small><button class="txt" data-act="masFiltros" aria-expanded="${ui.masFiltros}">${ico('filter', 18)}Filtros${extra ? ` (${extra})` : ''}</button></div>
    ${ui.masFiltros ? `<div class="mas-f">${chips('fase', Object.entries(FASES), f.fase, 'Cualquier momento')}${chips('mat', uniq('mat'), f.mat, 'Cualquier material')}${chips('fav', [[true, 'Solo favoritos']], f.fav)}</div>` : ''}`;
}
function grid(f, pick) {
  const list = filtrar(f);
  if (!list.length) return '<p class="vacio">No hay ejercicios con esos filtros.</p>';
  const b = pick && cur().bloques.find(x => x.id === pick.b);
  return list.map(x => {
    const on = b && b.items.some(i => i.ex === x.id);
    return `<div class="ex ${on ? 'on' : ''}"><button class="ex-m" data-act="det" data-id="${esc(x.id)}">${fig(x, f.tipo)}<b>${esc(x.n)}</b><small>${esc(x.z)} · ${esc(x.mat.toLowerCase())}</small></button>
      ${pick ? `<button class="badge" data-act="pick" data-id="${esc(x.id)}" aria-pressed="${!!on}" aria-label="${on ? 'Quitar' : 'Agregar'} ${esc(x.n)}">${ico(on ? 'check' : 'plus', 20, 2.8)}</button>` : ''}</div>`;
  }).join('');
}

// ---- Vistas -----------------------------------------------------------------
function vHome() {
  const h = hoy(), deHoy = db.clases.filter(c => c.fecha === h).sort((a, b) => a.hora.localeCompare(b.hora));
  const card = p => { const t = TIPOS[p.tipo]; return `<section class="card hero-c"><div class="hero-t">${fig(getEx(t.demo), p.tipo, 'lg')}
      <div><span class="tag" style="background:${t.bg};color:${t.tc}">Hoy${p.hora ? ' · ' + p.hora : ''}</span><h2>${esc(p.nombre)}</h2><small>${unidad(p)} · intensidad ${NIVELES[p.nivel].toLowerCase()}</small></div></div>
      <div class="fila"><a class="btn grow" href="#/dar/${p.id}">${ico('play', 18)}Dar la clase</a><a class="btn sec" href="#/clase/${p.id}">Editar</a></div></section>`; };
  return `<header class="hero"><p>${cap(fecha(h))}</p><h1>${deHoy.length ? 'Hola, ¿lista para hoy?' : 'Hola, ¿qué planificamos?'}</h1></header>
    ${deHoy.map(card).join('') || '<section class="card hero-v"><b>Hoy no tenés clases</b><small>Las clases de otros días están en la Agenda.</small></section>'}
    <div class="sec-h"><h2 class="lab">Planificar una clase nueva</h2></div>
    <div class="tipos">${Object.entries(TIPOS).map(([k, x]) => `<button class="tipo" data-act="nueva" data-tipo="${k}">${fig(getEx(x.demo), k)}<b style="color:${x.tc}">${x.n}</b></button>`).join('')}</div>
    <div class="copia"><button class="link" data-act="exportar">Guardar copia de seguridad</button><label class="link">Restaurar copia<input type="file" accept="application/json" data-importar hidden></label></div>`;
}

function vNueva(paso) {
  const n = ui.nueva ||= nuevaDef();
  const head = `${topbar(paso === '2' ? (n.modo === 'R' ? '#/rutinas' : '#/nueva/1') : origen(), 'Nueva clase', `<span class="paso">Paso ${paso} de 2</span>`)}<div class="prog"><i style="width:${paso * 50}%"></i></div>`;
  if (paso !== '2') {
    const modo = (k, i, tit, d, badge = '') => `<button class="modo ${n.modo === k ? 'on' : ''}" data-act="set" data-k="modo" data-v="${k}" aria-pressed="${n.modo === k}"><span class="mi">${ico(i, 24)}</span><span><b>${tit}${badge}</b><small>${d}</small></span></button>`;
    return `${head}<h2 class="q">¿Qué clase vas a dar?</h2>
      <div class="tipos">${Object.entries(TIPOS).map(([k, x]) => `<button class="tipo ${n.tipo === k ? 'on' : ''}" data-act="set" data-k="tipo" data-v="${k}" aria-pressed="${n.tipo === k}">${fig(getEx(x.demo), k)}<b style="color:${x.tc}">${x.n}</b>${n.tipo === k ? `<span class="tick">${ico('check', 15, 3)}</span>` : ''}</button>`).join('')}</div>
      <h2 class="q">¿Cómo querés empezar?</h2>
      ${modo('R', 'layers', 'Desde una rutina', 'Elegí una clase ya armada y ajustala a tu gusto.', '<em>Lo más rápido</em>')}
      ${modo('A', 'spark', 'Que la app la arme', 'Propuesta automática según duración e intensidad.')}
      ${modo('V', 'blank', 'En blanco', 'Empezás de cero y sumás los ejercicios vos.')}
      <div class="pie"><button class="btn" data-act="nuevaSig">Continuar${ico('next', 18, 2.6)}</button></div>`;
  }
  const r = n.modo === 'R' && db.rutinas.find(x => x.id === n.rutina);
  const base = r ? `<section class="card rut-sel"><small>Rutina elegida</small><b>${esc(r.nombre)}</b><small>${Math.round(segClase(r) / 60)} min · ${NIVELES[r.nivel]} · ${unidad(r)}</small></section>`
    : `<h2 class="q">¿Cuánto dura?</h2>${pills('set', 'dur', DURACIONES.map(d => [d, d, 'min']), n.dur, 'g5 big')}
      <h2 class="q">¿Qué intensidad?</h2>${pills('set', 'nivel', [1, 2, 3].map(x => [x, NIVELES[x]]), n.nivel, 'g3')}`;
  const res = [r ? '' : `${n.dur} min`, r ? '' : NIVELES[n.nivel], `${diaCorto(n.fecha)}${n.hora ? ' a las ' + n.hora : ''}`].filter(Boolean).join(' · ');
  return `${head}${base}${cuando('set', n)}
    <div class="pie col"><b class="res">${res}</b><button class="btn" data-act="crearClase">Crear clase</button><button class="txt c" data-act="crearClase" data-sin="1">Decidir fecha y hora después</button></div>`;
}
const nuevaDef = () => ({ tipo: 'funcional', modo: 'R', rutina: '', dur: 60, nivel: 2, fecha: hoy(), hora: '', falta: false });

function vRutinas() {
  const s = ui.rut, pick = ui.nueva?.pick;
  const deTipo = db.rutinas.filter(r => !s.tipo || r.tipo === s.tipo), nPre = deTipo.filter(r => r.pre).length;
  const list = deTipo.filter(r => !!r.pre === (s.tab === 'pre'));
  const faltan = RUTINAS.some(r => !db.rutinas.some(x => x.pre === r.id));
  const card = r => { const t = TIPOS[r.tipo]; return `<article class="card rut">
      <div class="rut-h"><a href="#/rutina/${r.id}"><small class="tp" style="color:${t.tc}"><span class="dot" style="background:${t.c}"></span>${t.n}</small><b>${esc(r.nombre)}</b><small>${Math.round(segClase(r) / 60)} min · ${NIVELES[r.nivel]} · ${unidad(r)}</small></a>
      <button class="btn mini" data-act="usar" data-id="${r.id}">Usar</button></div>
      ${r.desc ? `<p>${esc(r.desc)}</p>` : ''}${reparto(r)}
      <div class="rut-a"><a class="txt" href="#/rutina/${r.id}">Ver y editar</a><button class="txt" data-act="dupRutina" data-id="${r.id}">Duplicar</button><button class="txt peligro" data-act="delRutina" data-id="${r.id}">Borrar</button></div></article>`; };
  return `${pick ? topbar('#/nueva/1', 'Elegí una rutina') : '<header class="hero"><h1>Rutinas</h1><p>Clases listas para usar tal cual o adaptar.</p></header>'}
    ${pills('filt', 'tab', [['pre', `Predeterminadas (${nPre})`], ['mias', `Mis rutinas (${deTipo.length - nPre})`]], s.tab, 'seg')}
    ${chips('tipo', Object.entries(TIPOS).map(([k, t]) => [k, t.n]), s.tipo, 'Todas')}
    ${s.tab === 'mias' && !pick ? `<button class="btn sec" data-act="crearRutina">${ico('plus', 18, 2.6)}Crear rutina</button>` : ''}
    <div class="lista g">${list.map(card).join('') || `<p class="vacio">${s.tab === 'pre' ? 'No quedan rutinas predeterminadas de este tipo.' : 'Todavía no guardaste rutinas propias de este tipo.'}</p>`}</div>
    <p class="nota">${ico('layers', 22)}<span>Para guardar una rutina propia, abrí cualquier clase y tocá <b>Guardar como rutina</b> en el menú de tres puntos.</span></p>
    ${faltan ? '<button class="txt c" data-act="restaurarRutinas">Recuperar rutinas predeterminadas borradas</button>' : ''}`;
}

/** Posiciona la agenda en la semana y el mes de una fecha. */
function agendaEn(f, modo = ui.ag?.modo || 'semana') {
  ui.ag = { modo, dia: hoy(), ws: mas(f, -((dt(f).getDay() + 6) % 7)), y: dt(f).getFullYear(), m: dt(f).getMonth(), sel: f };
}
function vAgenda() {
  const h = hoy();
  if (ui.ag?.dia !== h) agendaEn(h);
  const a = ui.ag, sinF = db.clases.filter(x => !x.fecha);
  const sinFecha = sinF.length ? `<h2 class="lab">Sin fecha</h2><div class="lista">${sinF.map(c => clsCard(c, true)).join('')}</div>` : '';
  const por = {};
  db.clases.forEach(x => x.fecha && (por[x.fecha] ||= []).push(x));
  const delDia = d => (por[d] || []).sort((x, y) => x.hora.localeCompare(y.hora));
  const dots = d => `<span>${delDia(d).slice(0, 3).map(x => `<i style="background:${TIPOS[x.tipo].c}"></i>`).join('')}</span>`;
  const plan = d => `<button class="add" data-act="nueva" data-fecha="${d}">${ico('plus', 18, 2.6)}Planificar una clase</button>`;
  const head = `<header class="hero row"><h1>Agenda</h1>${pills('agModo', 'modo', [['semana', 'Semana'], ['mes', 'Mes']], a.modo, 'seg sm')}</header>`;
  const fab = `<button class="fab" data-act="nueva" data-fecha="${a.sel}" aria-label="Nueva clase">${ico('plus', 28, 2.6)}</button>`;
  if (a.modo === 'mes') {
    const first = new Date(a.y, a.m, 1), off = (first.getDay() + 6) % 7, n = new Date(a.y, a.m + 1, 0).getDate();
    let cells = '<i></i>'.repeat(off);
    for (let d = 1; d <= n; d++) { const s = `${a.y}-${pad(a.m + 1)}-${pad(d)}`; cells += `<button class="dia ${s === a.sel ? 'sel' : ''} ${s === h ? 'hoy' : ''}" data-act="dia" data-d="${s}">${d}${dots(s)}</button>`; }
    return `${head}<div class="mes"><button class="round" data-act="mes" data-d="-1" aria-label="Mes anterior">${ico('back')}</button><b>${cap(first.toLocaleDateString('es', { month: 'long', year: 'numeric' }))}</b><button class="round" data-act="mes" data-d="1" aria-label="Mes siguiente">${ico('next')}</button></div>
      <div class="cal card">${DIAS.map(d => `<em>${d}</em>`).join('')}${cells}</div>
      <h2 class="lab">${cap(fecha(a.sel))}</h2><div class="lista">${delDia(a.sel).map(c => clsCard(c, true)).join('')}${plan(a.sel)}</div>${sinFecha}${fab}`;
  }
  const dias = Array.from({ length: 7 }, (_, i) => mas(a.ws, i));
  const f = (d, o) => fecha(d, o);
  return `${head}<div class="mes"><button class="round" data-act="semana" data-d="-7" aria-label="Semana anterior">${ico('back')}</button><b>${f(dias[0], { day: 'numeric', month: 'short' })} – ${f(dias[6], { day: 'numeric', month: 'short' })}</b><button class="round" data-act="semana" data-d="7" aria-label="Semana siguiente">${ico('next')}</button></div>
    <div class="sem card">${dias.map((d, i) => `<button class="dia ${d === a.sel ? 'sel' : ''} ${d === h ? 'hoy' : ''}" data-act="dia" data-d="${d}"><small>${DIAS[i]}</small>${dt(d).getDate()}${dots(d)}</button>`).join('')}</div>
    ${dias.filter(d => delDia(d).length || d >= h).map(d => `<h2 class="lab" id="d${d}">${d === h ? 'Hoy · ' : ''}${f(d, { weekday: 'long', day: 'numeric' })}</h2><div class="lista">${delDia(d).map(c => clsCard(c, true)).join('') || plan(d)}</div>`).join('') || '<p class="vacio">Semana sin clases.</p>'}${sinFecha}${fab}`;
}

function vLib() {
  const f = ui.lib;
  return `<header class="hero row"><div><h1>Ejercicios</h1><p>${exAll().length} con animación y explicación.</p></div><button class="btn sec mini" data-act="crear">${ico('plus', 16, 2.8)}Nuevo</button></header>
    ${chips('tipo', Object.entries(TIPOS).map(([k, t]) => [k, t.n]), f.tipo, 'Todos los tipos')}
    ${filtros(f)}<div class="grid" id="grid">${grid(f)}</div>`;
}

function vClase() {
  const c = cur(), rut = esRutina();
  if (!c) return `<p class="vacio">No se encontró.</p><a class="btn" href="#/">Volver</a>`;
  const t = TIPOS[c.tipo], total = segClase(c), sp = c.tipo === 'spinning';
  if (ui.openDe !== c.id) { ui.openDe = c.id; ui.open = c.bloques[0]?.id; }
  if (ui.snap?.id !== c.id) ui.snap = { id: c.id, col: rut ? 'rutinas' : 'clases', json: JSON.stringify(c), nueva: ui.rutNueva === c.id };
  const tramos = c.bloques.flatMap(b => b.items).filter(i => getEx(i.ex).int);
  const perfil = !total ? '' : sp ? `<p class="perfil-t"><b>Intensidad tramo por tramo</b><span>más alto, más fuerte</span></p><div class="perfil" role="img" aria-label="Intensidad de cada tramo de la clase, en orden">${tramos.map(i => `<i style="flex:${i.seg};--h:${getEx(i.ex).int * 20}%;--k:${COL_INT[getEx(i.ex).int]}"></i>`).join('')}</div>` : reparto(c);
  const musica = (b, i) => {
    const m = cancion(i), r = cadencia(i);
    return `<button class="mus ${m ? 'hay' : ''}" data-act="cancion" data-b="${b.id}" data-i="${i.id}">${m ? `<i class="pt ${!m.bpm ? '' : encaja(m.bpm, r) ? 'ok' : 'no'}"></i><span>${esc(m.n)}${m.art ? ' · ' + esc(m.art) : ''}</span><small>${i.de ? 'desde ' + reloj(i.de) : m.bpm ? m.bpm + ' BPM' : ''}</small>` : `${ico('nota', 16, 2.2)}Canción`}</button>`;
  };
  const item = (b, i) => {
    const ex = getEx(i.ex), sub = [sp && i.rpm && `${i.rpm} rpm`, sp && i.res && `resist. ${i.res}`, !b.reps && repsTxt(i.reps), i.nota].filter(Boolean).join(' · ');
    return `<div class="it" data-i="${i.id}"><button class="grip" aria-label="Arrastrar para reordenar ${esc(ex.n)}">${ico('grip', 20, 3)}</button>${fig(ex, c.tipo, 'sm')}
      <button class="it-m" data-act="item" data-b="${b.id}" data-i="${i.id}"><b>${esc(ex.n)}</b><small>${esc(sub || ex.z)}</small></button>
      <button class="tpo" data-act="item" data-b="${b.id}" data-i="${i.id}" aria-label="Cambiar duración de ${esc(ex.n)}">${b.reps && parseInt(i.reps) ? parseInt(i.reps) + ' rep' : dur(i.seg)}</button>
      <button class="x" data-act="quitar" data-b="${b.id}" data-i="${i.id}" aria-label="Quitar ${esc(ex.n)}">${ico('x', 18)}</button>${sp && cadencia(i) ? musica(b, i) : ''}</div>`;
  };
  const par = (b, k, v, l) => `<button class="par" data-act="param" data-b="${b.id}" data-k="${k}"><b>${v}</b><small>${l}</small></button>`;
  const comun = b => (b.items.length && b.items.every(i => i.seg === b.items[0].seg) ? dur(b.items[0].seg) : 'Varía');
  const comunReps = b => (b.items.length && b.items.every(i => i.reps === b.items[0].reps) ? parseInt(b.items[0].reps) || '–' : 'Varía');
  const blk = b => {
    const col = colBloque(c, b), sub = `${cant(b.items.length, sp && b.fase !== 'est' ? 'tramo' : 'ejercicio')} · ${dur(segBloque(b))}`;
    const h = `<span class="bar-c" style="background:${col};opacity:${b.fase === 'cal' ? 0.45 : 1}"></span><span class="blk-t"><b>${esc(b.nombre)}</b><small>${sub}</small></span>`;
    const grip = `<button class="grip" aria-label="Arrastrar para mover el bloque ${esc(b.nombre)}">${ico('grip', 20, 3)}</button>`;
    if (b.id !== ui.open) return `<div class="card blk" data-blk="${b.id}">${grip}<button class="blk-b" data-act="abrir" data-b="${b.id}" aria-expanded="false">${h}${ico('down', 20)}</button></div>`;
    return `<section class="card blk open" data-blk="${b.id}"><div class="blk-h">${grip}<span class="bar-c" style="background:${col}"></span><span class="blk-t"><input value="${esc(b.nombre)}" data-bb="${b.id}" aria-label="Nombre del bloque"><small>${sub}</small></span>
        <button class="x" data-act="abrir" data-b="${b.id}" aria-expanded="true" aria-label="Plegar bloque">${ico('up', 20)}</button></div>
      ${sp ? '' : pills('modoBlk', b.id, [['', 'Por tiempo'], ['1', 'Por repeticiones']], b.reps ? '1' : '', 'seg sm')}
      ${sp ? '' : `<div class="pars">${par(b, 'rondas', b.rondas, b.rondas === 1 ? 'ronda' : 'rondas')}${b.reps ? par(b, 'reps', comunReps(b), 'repes c/u') : par(b, 'seg', comun(b), 'por ejercicio')}${par(b, 'descanso', b.descanso ? b.descanso + ' s' : 'Sin', 'descanso')}</div>`}
      <div class="its" data-b="${b.id}">${b.items.map(i => item(b, i)).join('')}</div>
      <button class="add" style="--c:${col}" data-act="picker" data-b="${b.id}">${ico('plus', 18, 2.6)}Agregar ${sp && b.fase !== 'est' ? 'tramo' : 'ejercicio'}</button>
      <button class="txt c chico" data-act="delblk" data-b="${b.id}">Eliminar bloque</button></section>`;
  };
  const dif = c.dur - Math.round(total / 60);
  const falta = !total || Math.abs(dif) < MARGEN_MIN ? '' : `<p class="aviso suave">${dif > 0 ? `Faltan ${dif} min para llegar a los ${c.dur}.${sp ? '' : ' Sumá ejercicios o más rondas.'}` : `Te pasás ${-dif} min de los ${c.dur}.`}</p>`;
  const cuandoTxt = c.fecha ? `${diaCorto(c.fecha)}${c.hora ? ' · ' + c.hora : ''}` : 'Sin fecha';
  return `${topbar(rut ? 'salirRutina' : origen(), `<input value="${esc(c.nombre)}" data-bind="nombre" aria-label="Nombre">`, `<button class="round" data-act="menu" aria-label="Más opciones">${ico('more', 24, 3)}</button>`)}
    <section class="card resumen"><div class="tiempo"><b style="color:${t.tc}">${Math.round(total / 60)}</b><span>de ${c.dur} min planificados</span></div>${perfil}${falta}
      <div class="fila w">${rut ? `<span class="pill-s">Rutina de ${t.n.toLowerCase()}</span>` : `<button class="pill-s" data-act="cuando">${ico('cal', 18)}${cuandoTxt}</button>`}<button class="pill-s" data-act="ajustes">${c.dur} min · ${NIVELES[c.nivel].toLowerCase()}</button></div></section>
    <div class="blks">${c.bloques.map(blk).join('')}</div>
    <button class="txt chico" data-act="addblk">${ico('plus', 16, 2.8)}Sumar bloque</button>
    <textarea placeholder="Notas: música, materiales, recordatorios" data-bind="notas" aria-label="Notas">${esc(c.notas)}</textarea>
    <button class="txt c chico" data-act="menu">${rut ? 'Más opciones: duplicar o borrar' : 'Más opciones: duplicar, guardar como rutina o eliminar'}</button>
    <div class="pie">${rut ? `<div class="fila"><button class="btn sec" data-act="descartar">Descartar</button><button class="btn grow" data-act="guardarRutinaEd">Guardar</button></div>` : `<div class="fila"><a class="btn sec" href="#/dar/${c.id}">${ico('play', 18)}Dar la clase</a><button class="btn grow" data-act="guardarClase">Guardar</button></div>`}</div>
    ${ui.undo ? `<div class="toast" role="status"><span>Quitado de la clase</span><button data-act="deshacer">Deshacer</button></div>` : ''}`;
}

/** Aplana la clase en pasos consecutivos, repitiendo rondas e intercalando descansos. */
function pasos(c) {
  const out = [];
  for (const b of c.bloques) for (let r = 1; r <= b.rondas; r++) b.items.forEach((it, x) => {
    out.push({ b, it, r, x, seg: it.seg });
    if (b.descanso) out.push({ b, it, r, x, seg: b.descanso, rest: true });
  });
  return out;
}
function vDar() {
  const c = cur(), ps = c ? pasos(c) : [];
  if (!c) return `<p class="vacio">No se encontró.</p><a class="btn" href="#/">Volver</a>`;
  if (!ps.length) return `<p class="vacio">La clase no tiene ejercicios.</p><a class="btn" href="#/">Volver</a>`;
  if (ui.run && ui.run.id !== c.id) stop();
  // Si salió a mitad de la clase, retoma en el mismo ejercicio.
  const desde = ui.pos?.id === c.id && ui.pos.i < ps.length ? ui.pos.i : 0;
  const run = ui.run ||= { id: c.id, i: desde, left: ps[desde].seg, play: false };
  const salida = ui.antesDar || `#/clase/${c.id}`;
  if (run.fin) return `<div class="dar" style="--c:${TIPOS[c.tipo].tc}"><header><span class="round"></span><div><b>${esc(c.nombre)}</b></div><span class="round"></span></header>
    ${fig(getEx(TIPOS[c.tipo].demo), c.tipo, 'xl')}<h1>Clase terminada</h1><p class="sub">${Math.round(segClase(c) / 60)} min · ${unidad(c)}</p>
    <a class="btn" href="${salida}">Volver</a><button class="txt c" data-act="reiniciar">Empezar de nuevo</button></div>`;
  const p = ps[run.i], sig = ps.slice(run.i + 1).find(x => !x.rest), ex = getEx(p.it.ex), sx = sig && getEx(sig.it.ex), mus = !p.rest && cancion(p.it), musSig = sig && cancion(sig.it);
  const porReps = p.b.reps && !p.rest && parseInt(p.it.reps);
  const sub = p.rest ? 'Respirá y tomá agua.' : [p.it.rpm && `${p.it.rpm} rpm`, p.it.res && `resistencia ${p.it.res}`, repsTxt(p.it.reps), p.it.nota].filter(Boolean).join(' · ') || ex.tip;
  return `<div class="dar" style="--c:${TIPOS[c.tipo].tc}">
    <header><a class="round" href="${salida}" aria-label="Salir de la clase">${ico('x', 24, 2.4)}</a><div><b>${esc(p.b.nombre)}</b><small>${p.b.rondas > 1 ? `Ronda ${p.r} de ${p.b.rondas} · ` : ''}${p.x + 1} de ${p.b.items.length}</small></div><span class="round"></span></header>
    <div class="prog"><i style="width:${(run.i + 1) / ps.length * 100}%"></i></div>
    ${fig(p.rest && sx ? sx : ex, c.tipo, 'xl')}<h1>${p.rest ? 'Descanso' : esc(ex.n)}</h1><p class="sub">${esc(sub)}</p>${mus ? `<p class="suena">${ico('nota', 18, 2.2)}${esc(mus.n)}${mus.art ? ' · ' + esc(mus.art) : ''}${p.it.de ? ' · desde ' + reloj(p.it.de) : ''}</p>` : ''}
    <div class="cd" id="cd">${porReps ? parseInt(p.it.reps) + '<small>repes</small>' : reloj(run.left)}</div>
    ${sx ? `<div class="sig">${fig(sx, c.tipo, 'mini')}<span><small>Sigue${musSig ? ' · ' + esc(musSig.n) : ''}</small><b>${esc(sx.n)}</b></span></div>` : '<div class="sig fin"><b>Último ejercicio</b></div>'}
    <div class="ctl"><button data-act="paso" data-d="-1" aria-label="Anterior">${ico('back', 26, 2.4)}</button><button class="play" data-act="play" aria-label="${run.play ? 'Pausar' : 'Empezar'}">${ico(run.play ? 'pause' : 'play', 34, 3)}</button><button data-act="paso" data-d="1" aria-label="Siguiente">${ico('next', 26, 2.4)}</button></div></div>`;
}

// ---- Hojas (paneles inferiores) ---------------------------------------------
const stepper = (v, lab) => `<div class="stp"><span>${lab}</span><div><button class="round f" data-act="stp" data-d="-1" aria-label="Menos">${ico('minus', 20, 2.6)}</button><b id="stpv">${v}</b><button class="round f" data-act="stp" data-d="1" aria-label="Más">${ico('plus', 20, 2.6)}</button></div></div>`;
const PARAM = { rondas: ['Rondas', 1, 1, 12, v => v], seg: ['Tiempo por ejercicio', 5, SEG_MIN, SEG_MAX, dur], reps: ['Repeticiones por ejercicio', 1, 1, 50, v => v + ' rep.'], descanso: ['Descanso entre ejercicios', 5, 0, 120, v => (v ? v + ' s' : 'Sin descanso')] };
const AYUDA = { rondas: 'Cuántas veces se repite el bloque completo.', seg: 'Se aplica a todos los ejercicios del bloque.', reps: 'Se aplica a todos los ejercicios del bloque. El tiempo del bloque pasa a ser estimado.', descanso: 'Pausa después de cada ejercicio.' };
const SHEETS = {
  picker: s => `<div class="sh-top"><button class="round" data-act="close" aria-label="Cerrar">${ico('x', 24, 2.4)}</button><h3>Agregar a ${esc(cur().bloques.find(b => b.id === s.b).nombre.toLowerCase())}</h3></div>
    ${filtros(s)}<div class="grid" id="grid">${grid(s, s)}</div>
    <div class="sh-pie"><b id="cnt">${cur().bloques.find(b => b.id === s.b).items.length} en el bloque</b><button class="btn mini" data-act="close">Listo</button></div>`,
  det: s => {
    const ex = getEx(s.id), c = cur(), b = s.b && c.bloques.find(x => x.id === s.b), it = s.i && b.items.find(i => i.id === s.i);
    const campo = (k, lab, ph) => `<label class="lab-i">${lab}<input value="${esc(it[k])}" placeholder="${ph}" data-it="${k}"></label>`;
    const pas = ex.d.split(/(?<=\.)\s+/).filter(Boolean);
    const enBloque = b && !it && b.items.some(i => i.ex === ex.id);
    return `<div class="sh-top"><button class="round" data-act="back" aria-label="Volver">${ico('back', 26, 2.4)}</button><span class="grow"></span><button class="round ${db.favs.includes(ex.id) ? 'fav' : ''}" data-act="fav" data-id="${esc(ex.id)}" aria-pressed="${db.favs.includes(ex.id)}" aria-label="Favorito">${ico('heart', 24)}</button></div>
      ${fig(ex, c && c.tipo, 'xl')}<h3 class="big">${esc(ex.n)}</h3>
      <div class="tags">${[ex.z, ex.mat, NIVELES[ex.niv] && 'Intensidad ' + NIVELES[ex.niv].toLowerCase(), ex.rpm && ex.rpm + ' rpm', ex.res && 'Resistencia ' + ex.res].filter(Boolean).map(v => `<span>${esc(v)}</span>`).join('')}</div>
      ${it ? `${stepper(dur(it.seg), b.reps ? 'Tiempo estimado' : 'Duración')}${ex.rpm ? `<div class="dos">${campo('rpm', 'Cadencia (rpm)', '80-90')}${campo('res', 'Resistencia', '5-6')}</div>` : campo('reps', 'Repeticiones (opcional)', 'Ej: 12 o 8 por lado')}${campo('nota', 'Nota (opcional)', 'Ej: canción, variante, material')}` : ''}
      ${pas.length ? `<h2 class="lab">Cómo se hace</h2><ol class="pasos">${pas.map((p, i) => `<li><span>${i + 1}</span>${esc(p)}</li>`).join('')}</ol>` : ''}
      ${ex.tip ? `<p class="tip"><b>Para corregir:</b> ${esc(ex.tip)}</p>` : ''}
      ${ex.custom ? `<button class="txt c peligro" data-act="delEx" data-id="${esc(ex.id)}">Eliminar ejercicio propio</button>` : ''}
      <div class="pie in">${b && !it ? `<button class="btn" data-act="pickDet" data-id="${esc(ex.id)}">${ico(enBloque ? 'x' : 'plus', 18, 2.8)}${enBloque ? 'Quitar de la clase' : 'Agregar a la clase'}</button>` : `<button class="btn" data-act="back">Listo</button>`}</div>`;
  },
  cancion: s => {
    const it = blk(s).items.find(i => i.id === s.i), r = cadencia(it), m = s.sel;
    const cab = `<div class="sh-top"><button class="round" data-act="close" aria-label="Cerrar">${ico('x', 24, 2.4)}</button><h3>Canción para ${esc(getEx(it.ex).n.toLowerCase())}</h3></div>`;
    if (m) {
      const pie = '<div class="pie in"><div class="fila"><button class="btn sec" data-act="cancionOtra">Elegir otra</button><button class="btn grow" data-act="cancionOk">Guardar</button></div></div>';
      // Una canción escrita a mano solo lleva el nombre.
      if (m.id.startsWith('m_')) return `${cab}<label class="lab-i">Canción<input value="${esc(m.n)}" data-mus="n" maxlength="80"></label>${pie}`;
      const corr = s.corr || !m.bpm, win = ventana(it, m);
      return `${cab}<div class="cn-sel"><b>${esc(m.n)}</b><small>${esc(m.art)}</small></div>
        ${m.prev ? `<audio controls preload="none" src="${esc(m.prev)}"></audio>` : ''}
        <p class="tip" id="encaje">${esc(txtEncaje(m.bpm, r))}</p>
        ${corr ? `<div class="dos"><label class="lab-i">Ritmo (BPM)<input value="${m.bpm || ''}" data-mus="bpm" inputmode="numeric" maxlength="3" placeholder="Ej: 90"></label></div>
          <button class="btn sec tap" data-act="ritmo">Marcar el ritmo tocando<small>Con la canción sonando, tocá acá al compás, como aplaudiendo. Con 4 toques lo calcula.</small></button>`
          : '<button class="txt c chico" data-act="corregirRitmo">¿El ritmo no coincide? Corregirlo</button>'}
        ${!m.seg ? '' : s.todo ? '' : win < it.seg ? `<p class="rango-t">La canción dura ${reloj(m.seg)}, menos que el tramo (${dur(it.seg)}).</p>` : `<h2 class="lab">Qué parte suena en el tramo (${dur(it.seg)})</h2><div class="rango" style="--a:${pct(s.de, m)};--b:${pct(s.de + win, m)}"><input type="range" data-rango="${win}" min="0" max="${m.seg - win}" step="${RANGO_PASO}" value="${s.de}" aria-label="Desde qué momento suena la canción"></div>
          <p class="rango-t" id="rangot">${txtRango(s.de, win)}</p>`}
        ${m.seg ? `<label class="chk"><input type="checkbox" data-mus="todo" ${s.todo ? 'checked' : ''}>Usar la canción entera: el tramo pasa a durar ${reloj(m.seg)}</label>` : ''}
        ${pie}`;
    }
    const mias = db.canciones.filter(x => encaja(x.bpm, r)), ids = new Set(db.canciones.map(x => x.id));
    const sug = BASE.filter(x => !ids.has(x.id) && encaja(x.bpm, r)).slice(0, SUGERIDAS);
    return `${cab}<form id="fbuscar" class="busca"><input name="q" value="${esc(s.q)}" placeholder="Buscar canción o artista" aria-label="Buscar canción" enterkeyhint="search" maxlength="80"><button class="btn mini">Buscar</button></form>
      ${s.estado ? `<p class="vacio">${s.estado}</p>` : ''}${(s.res || []).map(x => filaCancion(x, r, 'cancionRes')).join('')}
      ${s.res ? '' : `${mias.length ? `<h2 class="lab">Mis canciones para este tramo</h2>${mias.map(x => filaCancion(x, r, 'cancionMia', `<button class="x" data-act="cancionBorrar" data-id="${esc(x.id)}" aria-label="Borrar ${esc(x.n)} de mis canciones">${ico('x', 18)}</button>`)).join('')}` : ''}
        ${sug.length ? `<h2 class="lab">Conocidas que van con este tramo (${r[0]}-${r[1]} rpm)</h2>${sug.map(x => filaCancion(x, r, 'cancionSug')).join('')}` : ''}`}
      <form id="fnombre" class="busca chico"><input name="n" placeholder="¿No está? Escribí el nombre" aria-label="Nombre de la canción" maxlength="80"><button class="btn sec mini">Usar</button></form>
      ${it.mus ? '<button class="txt c peligro" data-act="cancionQuitar">Quitar la canción de este tramo</button>' : ''}`;
  },
  param: s => { const [lab, , , , fmt] = PARAM[s.p]; return `<h3>${lab}</h3>${stepper(fmt(s.v), 'Valor')}<small class="ayuda">${AYUDA[s.p]}</small><button class="btn" data-act="paramOk">Listo</button>`; },
  cuando: s => `<h3>Fecha y hora</h3>${cuando('setSheet', s)}<button class="btn" data-act="cuandoOk">Guardar</button><button class="txt c" data-act="cuandoOk" data-sin="1">Dejar sin fecha</button>`,
  ajustes: s => `<h3>Duración e intensidad</h3><h2 class="q">¿Cuánto dura?</h2>${pills('setSheet', 'dur', DURACIONES.map(d => [d, d, 'min']), s.dur, 'g5 big')}
    <h2 class="q">¿Qué intensidad?</h2>${pills('setSheet', 'nivel', [1, 2, 3].map(x => [x, NIVELES[x]]), s.nivel, 'g3')}<button class="btn" data-act="ajustesOk">Guardar</button>`,
  crearRutina: () => `<h3>¿De qué es la rutina?</h3><div class="tipos">${Object.entries(TIPOS).map(([k, x]) => `<button class="tipo" data-act="nuevaRutina" data-tipo="${k}">${fig(getEx(x.demo), k)}<b style="color:${x.tc}">${x.n}</b></button>`).join('')}</div>
    <small class="ayuda">Arranca con tres bloques vacíos. Después sumás los ejercicios.</small>`,
  crear: () => {
    const sel = (n, lab, ops) => `<label class="lab-i">${lab}<select name="${n}">${ops.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
    return `<h3>Crear ejercicio</h3><form id="fcrear"><label class="lab-i">Nombre<input name="n" required maxlength="60"></label>
      ${sel('t', 'Tipo de clase', Object.entries(TIPOS).map(([k, t]) => [k, t.n]))}${sel('f', 'Momento de la clase', Object.entries(FASES))}
      ${sel('z', 'Zona', ZONAS.map(z => [z, z]))}${sel('mat', 'Material', MATERIALES.map(m => [m, m]))}${sel('base', 'Dibujo parecido a', EX.map(x => [x.id, x.n]))}
      <label class="lab-i">Cómo se hace<textarea name="d" maxlength="400"></textarea></label><button class="btn">Guardar</button></form>`;
  },
  menu: () => (esRutina() ? `<h3>Opciones de la rutina</h3><button class="btn sec" data-act="dupRutina" data-id="${cur().id}">Duplicar rutina</button><button class="btn sec peligro" data-act="delRutina" data-id="${cur().id}">Borrar rutina</button>`
    : `<h3>Opciones de la clase</h3><a class="btn" href="#/dar/${cur().id}">${ico('play', 18)}Dar la clase ahora</a><button class="btn sec" data-act="guardarRutina">Guardar como rutina</button>${cur().bloques.some(b => b.items.some(cancion)) ? '<button class="btn sec" data-act="copiarLista">Copiar lista de canciones</button>' : ''}<button class="btn sec" data-act="regen">Armar otra propuesta</button>
      <button class="btn sec" data-act="duplicar">Duplicar clase</button><button class="btn sec peligro" data-act="delClase">Eliminar clase</button>`) + '<button class="txt c" data-act="close">Cerrar</button>',
};

// ---- Render -----------------------------------------------------------------
function mount() {
  document.querySelectorAll('[data-fig]:empty').forEach(n => mountFig(n, getEx(n.dataset.fig), n.dataset.c));
  // Cada fila deslizable arranca centrada en lo elegido, porque el render la reinicia.
  document.querySelectorAll('.pills.row').forEach(f => {
    const p = f.querySelector('.on');
    if (p) f.scrollLeft = p.offsetLeft - (f.clientWidth - p.offsetWidth) / 2;
  });
}
function renderSheet() {
  const s = ui.sheet, antes = $('#sheet .panel'), igual = s && antes?.classList.contains(s.k) ? 'quieto' : '', top = antes?.scrollTop;
  $('#sheet').innerHTML = s ? `<div class="backdrop ${igual}" data-act="close"></div><div class="panel ${s.k} ${igual}" role="dialog" aria-modal="true">${SHEETS[s.k](s)}</div>` : '';
  if (igual) $('#sheet .panel').scrollTop = top;
  document.body.classList.toggle('lock', !!s);
  mount();
}
function render() {
  const [r, id] = route(), V = { clase: vClase, rutina: vClase, dar: vDar, agenda: vAgenda, lib: vLib, rutinas: vRutinas, nueva: () => vNueva(id) };
  if (r !== 'dar') stop();
  if (!['nueva', 'rutinas'].includes(r)) ui.nueva = null;
  if (ui.snap && id !== ui.snap.id) ui.snap = null;
  if (TABS.includes(r || '') && !ui.nueva?.pick) ui.origen = '#/' + (r || '');
  const sinTabs = ['clase', 'rutina', 'dar', 'nueva'].includes(r) || (r === 'rutinas' && ui.nueva?.pick);
  $('#app').className = r || 'home';
  $('#app').innerHTML = (V[r] || vHome)() + (sinTabs ? '' : tabbar(r));
  renderSheet();
}
const open = s => { ui.sheet = s; renderSheet(); };
const done = () => { save(); render(); };

// ---- Temporizador de "Dar la clase" -----------------------------------------
let timer = 0, wake = null;
function stop() { clearInterval(timer); timer = 0; if (ui.run) ui.pos = ui.run.fin ? null : { id: ui.run.id, i: ui.run.i }; ui.run = null; wake?.release?.(); wake = null; }
function tick() {
  const run = ui.run;
  if (!run?.play) return;
  // Un ejercicio por repeticiones no tiene reloj: se pasa a mano.
  const p = pasos(cur())[run.i];
  if (p.b.reps && !p.rest && parseInt(p.it.reps)) return;
  if (--run.left > 0) { $('#cd').textContent = reloj(run.left); return; }
  navigator.vibrate?.(200);
  ir(1);
}
function ir(d) {
  const ps = pasos(cur()), run = ui.run, i = run.i + d;
  if (i < 0) return;
  if (i >= ps.length) { run.play = false; run.fin = true; render(); return; }
  run.i = i; run.left = ps[i].seg; render();
}

// ---- Edición de clases y rutinas: nada queda guardado hasta tocar Guardar -----
const enSnap = () => db[ui.snap.col || 'rutinas'];
const sucia = () => { const r = ui.snap && enSnap().find(x => x.id === ui.snap.id); return !!r && JSON.stringify(r) !== ui.snap.json; };
/** Pregunta antes de perder lo no guardado. Una clase recién creada avisa siempre, porque salir la borra. */
const puedeSalir = () => {
  const s = ui.snap, clase = s.col === 'clases', hay = enSnap().some(x => x.id === s.id);
  if (!hay || !(sucia() || (clase && s.nueva))) return true;
  return confirm(clase && s.nueva ? SIN_GUARDAR.nueva : SIN_GUARDAR[s.col || 'rutinas']);
};
/** Deshace los cambios sin guardar de lo que está en edición. Lo recién creado se quita de la lista. */
function revertir() {
  const l = enSnap(), i = l.findIndex(r => r.id === ui.snap.id);
  if (i >= 0) { if (ui.snap.nueva) l.splice(i, 1); else l[i] = JSON.parse(ui.snap.json); }
  ui.snap = ui.rutNueva = null; save();
}
/** Da por guardado lo que está en edición. */
const confirmar = () => { ui.snap = ui.rutNueva = null; save(); };

/** Deja una canción elegida en la hoja, sonando desde el principio. */
const elegirCancion = m => { const s = ui.sheet; Object.assign(s, { sel: { ...m }, taps: [], corr: false, de: 0, todo: false }); renderSheet(); return s.sel; };
const pintarEncaje = (extra = '') => { const s = ui.sheet; $('#encaje').textContent = txtEncaje(s.sel.bpm, cadencia(blk(s).items.find(i => i.id === s.i))) + extra; };

// ---- Acciones ---------------------------------------------------------------
const blk = d => cur().bloques.find(b => b.id === d.b);
const num = (k, v) => (['dur', 'nivel'].includes(k) ? +v : v);
const fijar = (s, d) => { s[d.k] = num(d.k, d.v); s.falta = false; if (d.k === 'hora') s.franja = franjaDe(d.v); };
const copia = (o, extra) => ({ ...structuredClone(o), id: uid(), ...extra });
let tUndo = 0;
const A = {
  close() { ui.sheet = null; render(); },
  back() { const p = ui.sheet.prev; if (p) open(p); else A.close(); },
  nueva(d) { ui.nueva = { ...nuevaDef(), tipo: d.tipo || 'funcional', fecha: d.fecha || hoy() }; go('#/nueva/1'); },
  set(d) { fijar(ui.nueva, d); if (d.k === 'tipo') ui.nueva.rutina = ''; render(); },
  setSheet(d) { fijar(ui.sheet, d); renderSheet(); },
  nuevaSig() {
    const n = ui.nueva;
    if (n.modo !== 'R') return go('#/nueva/2');
    n.pick = true; ui.rut.tipo = n.tipo; ui.rut.tab = 'pre'; go('#/rutinas');
  },
  usar(d) {
    const r = db.rutinas.find(x => x.id === d.id);
    ui.nueva = { ...(ui.nueva || nuevaDef()), tipo: r.tipo, modo: 'R', rutina: r.id, dur: r.dur, nivel: r.nivel, pick: true };
    route()[0] === 'nueva' ? render() : go('#/nueva/2');
  },
  crearClase(d) {
    const n = ui.nueva;
    if (!n) return;
    const r = n.modo === 'R' && db.rutinas.find(x => x.id === n.rutina), sin = d.sin;
    if (!sin && !n.hora) { n.falta = true; return render(); }
    const c = { id: uid(), tipo: n.tipo, nombre: r ? r.nombre : `${TIPOS[n.tipo].n} ${n.dur} min`, dur: r ? r.dur : n.dur, nivel: r ? r.nivel : n.nivel,
      fecha: sin ? '' : n.fecha, hora: sin ? '' : n.hora, notas: r ? r.notas || '' : '',
      bloques: r ? copia(r).bloques.map(b => ({ ...b, id: uid(), items: b.items.map(i => ({ ...i, id: uid() })) })) : n.modo === 'A' ? generar(n.tipo, n.dur, n.nivel) : vacia() };
    db.clases.push(c); save(); ui.nueva = null; ui.open = null; ui.rutNueva = c.id; go('#/clase/' + c.id);
  },
  filt(d) {
    const r = route()[0], s = ui.sheet ? ui.sheet : r === 'rutinas' ? ui.rut : ui.lib;
    s[d.k] = d.k === 'fav' ? !s.fav : d.v;
    if (d.k === 'tipo' || d.k === 'fase') s.z = s.mat = '';
    ui.sheet ? renderSheet() : render();
  },
  masFiltros() { ui.masFiltros = !ui.masFiltros; ui.sheet ? renderSheet() : render(); },
  menu() { open({ k: 'menu' }); },
  regen() {
    const c = cur();
    if (!confirm('Se reemplazan los ejercicios actuales por una propuesta nueva. ¿Seguir?')) return;
    c.bloques = generar(c.tipo, c.dur, c.nivel); ui.sheet = null; ui.open = null; done();
  },
  duplicar() { const c = copia(cur(), { fecha: '', hora: '' }); c.nombre += ' (copia)'; db.clases.push(c); confirmar(); ui.sheet = null; ui.rutNueva = c.id; go('#/clase/' + c.id); },
  delClase() {
    if (!confirm('¿Eliminar esta clase? No se puede deshacer.')) return;
    db.clases = db.clases.filter(c => c.id !== route()[1]); confirmar(); ui.sheet = null; go('#/');
  },
  guardarRutina() {
    const { fecha: _f, hora: _h, ...c } = copia(cur());
    // Abre la rutina nueva para ponerle nombre; Descartar la quita.
    db.rutinas.push({ ...c, pre: '', desc: '' }); confirmar(); ui.sheet = null; ui.rutNueva = c.id; ui.rut = { tab: 'mias', tipo: '' }; go('#/rutina/' + c.id);
  },
  dupRutina(d) { const r = copia(db.rutinas.find(x => x.id === d.id), { pre: '' }); r.nombre += ' (copia)'; db.rutinas.push(r); save(); ui.sheet = null; ui.rut.tab = 'mias'; if (ui.snap) revertir(); ui.rutNueva = r.id; go('#/rutina/' + r.id); },
  delRutina(d) {
    const r = db.rutinas.find(x => x.id === d.id);
    if (!confirm(`¿Borrar la rutina "${r.nombre}"? Las clases ya creadas con ella no cambian.`)) return;
    if (r.pre) db.borradas.push(r.pre);
    db.rutinas = db.rutinas.filter(x => x !== r); save(); ui.sheet = null;
    esRutina() ? go('#/rutinas') : render();
  },
  restaurarRutinas() { sembrar(true); render(); },
  abrir(d) { ui.open = ui.open === d.b ? '' : d.b; render(); },
  picker(d) { const b = blk(d); ui.masFiltros = false; open({ k: 'picker', b: b.id, tipo: cur().tipo, fase: b.fase, q: '', z: '', mat: '', fav: false }); },
  pick(d, el) {
    const s = ui.sheet.k === 'picker' ? ui.sheet : ui.sheet.prev, b = blk(s), x = b.items.findLastIndex(i => i.ex === d.id);
    if (x >= 0) b.items.splice(x, 1); else b.items.push(nuevoItem(getEx(d.id), b.fase, cur().tipo));
    save();
    if (!el) return;
    el.closest('.ex').classList.toggle('on', x < 0); el.innerHTML = ico(x < 0 ? 'check' : 'plus', 20, 2.8); el.setAttribute('aria-pressed', x < 0);
    $('#cnt').textContent = `${b.items.length} en el bloque`;
  },
  pickDet(d) { A.pick({ id: d.id }); A.back(); },
  det(d) { const s = ui.sheet; open({ k: 'det', id: d.id, b: s?.k === 'picker' ? s.b : '', prev: s }); },
  item(d) { const it = blk(d).items.find(i => i.id === d.i); open({ k: 'det', id: it.ex, b: d.b, i: d.i }); },
  fav(d) { db.favs = db.favs.includes(d.id) ? db.favs.filter(x => x !== d.id) : [...db.favs, d.id]; save(); renderSheet(); },
  quitar(d) {
    const b = blk(d), x = b.items.findIndex(i => i.id === d.i);
    ui.undo = { b: b.id, x, it: b.items.splice(x, 1)[0] };
    clearTimeout(tUndo); tUndo = setTimeout(() => { ui.undo = null; $('.toast')?.remove(); }, UNDO_MS); done();
  },
  deshacer() { const u = ui.undo, b = cur()?.bloques.find(v => v.id === u.b); if (b) b.items.splice(u.x, 0, u.it); ui.undo = null; done(); },
  stp(d) {
    const s = ui.sheet;
    if (s.k === 'param') { const [, paso, min, max, fmt] = PARAM[s.p]; s.v = Math.max(min, Math.min(max, s.v + paso * d.d)); $('#stpv').textContent = fmt(s.v); return; }
    const it = blk(s).items.find(i => i.id === s.i), paso = cur().tipo === 'spinning' ? 30 : it.seg < 60 || (it.seg === 60 && d.d < 0) ? 5 : 15;
    it.seg = Math.max(SEG_MIN, Math.min(SEG_MAX, it.seg + paso * d.d)); save(); $('#stpv').textContent = dur(it.seg);
  },
  /** Pasa el bloque a trabajar por repeticiones o por tiempo. Por repeticiones, cada ejercicio sin cantidad toma la habitual. */
  modoBlk(d) { const b = cur().bloques.find(x => x.id === d.k); b.reps = !!d.v; if (b.reps) b.items.forEach(i => { if (!parseInt(i.reps)) i.reps = String(REPS_DEF); }); done(); },
  param(d) { const b = blk(d); open({ k: 'param', b: b.id, p: d.k, v: d.k === 'seg' ? (b.items[0]?.seg ?? 45) : d.k === 'reps' ? parseInt(b.items[0]?.reps) || REPS_DEF : b[d.k] }); },
  paramOk() { const s = ui.sheet, b = blk(s); if (s.p === 'seg') b.items.forEach(i => (i.seg = s.v)); else if (s.p === 'reps') b.items.forEach(i => (i.reps = String(s.v))); else b[s.p] = s.v; ui.sheet = null; done(); },
  cuando() { const c = cur(); open({ k: 'cuando', fecha: c.fecha || hoy(), hora: c.hora, falta: false }); },
  cuandoOk(d) {
    const c = cur(), s = ui.sheet;
    if (!d.sin && !s.hora) { s.falta = true; return renderSheet(); }
    c.fecha = d.sin ? '' : s.fecha; c.hora = d.sin ? '' : s.hora; ui.sheet = null; done();
  },
  guardarClase() { const c = cur(); confirmar(); if (c.fecha === hoy()) return go('#/'); agendaEn(c.fecha || hoy()); go('#/agenda'); },
  crearRutina() { open({ k: 'crearRutina' }); },
  nuevaRutina(d) {
    const r = { id: uid(), pre: '', tipo: d.tipo, nombre: `Rutina de ${TIPOS[d.tipo].n.toLowerCase()}`, desc: '', dur: 60, nivel: 2, notas: '', bloques: vacia() };
    db.rutinas.push(r); save(); ui.sheet = null; ui.rutNueva = r.id; ui.rut.tab = 'mias'; go('#/rutina/' + r.id);
  },
  guardarRutinaEd() { confirmar(); ui.rut.tab = cur().pre ? 'pre' : 'mias'; go('#/rutinas'); },
  descartar() { revertir(); go('#/rutinas'); },
  salirRutina() { if (puedeSalir()) A.descartar(); },
  addblk() { const b = bloque('Bloque nuevo', 'pri'); cur().bloques.push(b); ui.open = b.id; done(); },
  delblk(d) {
    const c = cur(), b = blk(d);
    if (b.items.length && !confirm(`¿Eliminar el bloque "${b.nombre}" con sus ejercicios?`)) return;
    c.bloques = c.bloques.filter(x => x !== b); done();
  },
  play() {
    const run = ui.run; run.play = !run.play;
    if (run.play && !timer) timer = setInterval(tick, 1000);
    if (run.play) navigator.wakeLock?.request('screen').then(w => (wake = w)).catch(() => {});
    render();
  },
  paso(d) { ir(+d.d); },
  reiniciar() { ui.run = ui.pos = null; render(); },
  agModo(d) { agendaEn(ui.ag.sel, d.v); render(); },
  dia(d) { ui.ag.sel = d.d; render(); document.getElementById('d' + d.d)?.scrollIntoView({ block: 'center' }); },
  mes(d) { const a = ui.ag, n = new Date(a.y, a.m + +d.d, 1); a.y = n.getFullYear(); a.m = n.getMonth(); render(); },
  semana(d) { ui.ag.ws = mas(ui.ag.ws, +d.d); render(); },
  cancion(d) { const m = cancion(blk(d).items.find(i => i.id === d.i)), it = blk(d).items.find(i => i.id === d.i), de = it.de || 0; open({ k: 'cancion', b: d.b, i: d.i, q: '', res: null, estado: '', sel: m ? { ...m } : null, todo: false, taps: [], de: m?.seg ? Math.min(de, m.seg - ventana(it, m)) : 0 }); },
  /** Busca en el catálogo en línea. Sin conexión queda la carga a mano. */
  async buscar(q) {
    const s = ui.sheet;
    if (!q.trim()) return;
    Object.assign(s, { q, res: null, estado: 'Buscando…' }); renderSheet();
    const res = await fetch(API_CANCIONES + encodeURIComponent(q.trim())).then(r => (r.ok ? r.json() : Promise.reject())).catch(() => null);
    if (ui.sheet !== s) return;
    Object.assign(s, { res, estado: !res ? 'No se pudo buscar. Probá de nuevo o cargala a mano.' : res.length ? '' : 'Sin resultados.' }); renderSheet();
  },
  /** Elige un resultado. Si el catálogo no trae el ritmo, lo mide con la muestra de audio. */
  async cancionRes(d) {
    const s = ui.sheet, m = elegirCancion(s.res.find(x => x.id === d.id));
    if (m.bpm || !m.prev) return;
    $('#encaje').textContent = 'Midiendo el ritmo de la canción…';
    const bpm = await medirBpm(m.prev);
    if (ui.sheet !== s || s.sel !== m || m.bpm) return;
    m.bpm = bpm; $('[data-mus=bpm]').value = bpm || ''; pintarEncaje(bpm ? ' Ritmo calculado por la app: si no te cierra, marcalo vos.' : '');
  },
  cancionMia(d) { elegirCancion(db.canciones.find(x => x.id === d.id)); },
  /** Elige una sugerida y, si hay conexión, trae su muestra de audio. */
  async cancionSug(d) {
    const s = ui.sheet, m = elegirCancion(BASE.find(x => x.id === d.id));
    const [t] = await fetch(API_CANCIONES.replace('q=', 'id=') + m.id).then(r => (r.ok ? r.json() : [])).catch(() => []);
    if (t?.prev && ui.sheet === s && s.sel === m) { m.prev = t.prev; renderSheet(); }
  },
  /** Deja en el tramo una canción que no está en el catálogo, solo con su nombre. */
  cancionNombre(n) { if (!n.trim()) return; ui.sheet.sel = { id: 'm_' + uid(), n, art: '', bpm: 0, seg: 0 }; A.cancionOk(); },
  corregirRitmo() { ui.sheet.corr = true; renderSheet(); },
  cancionOtra() { Object.assign(ui.sheet, { sel: null, res: null, estado: '' }); renderSheet(); },
  cancionBorrar(d) { db.canciones = db.canciones.filter(x => x.id !== d.id); save(); renderSheet(); },
  cancionQuitar() { const it = blk(ui.sheet).items.find(i => i.id === ui.sheet.i); delete it.mus; delete it.de; save(); A.close(); },
  /** Calcula el pulso con los toques: promedio de los intervalos desde la última pausa larga. */
  ritmo() {
    const s = ui.sheet, t = performance.now();
    if (s.taps.length && t - s.taps.at(-1) > TAP_PAUSA_MS) s.taps = [];
    s.taps.push(t);
    if (s.taps.length < TAPS_MIN) return;
    s.sel.bpm = Math.round(60000 * (s.taps.length - 1) / (t - s.taps[0]));
    $('[data-mus=bpm]').value = s.sel.bpm; pintarEncaje();
  },
  cancionOk() {
    const s = ui.sheet, { prev: _p, ...m } = s.sel, it = blk(s).items.find(i => i.id === s.i);
    if (!m.n.trim()) return $('[data-mus=n]').focus();
    db.canciones = [...db.canciones.filter(x => x.id !== m.id), { ...m, n: m.n.trim(), art: m.art.trim() }];
    it.mus = m.id; it.de = s.de || 0;
    if (s.todo && m.seg) { it.seg = Math.max(SEG_MIN, Math.min(SEG_MAX, m.seg)); it.de = 0; }
    ui.sheet = null; done();
  },
  copiarLista(d, el) {
    const lista = cur().bloques.flatMap(b => b.items).filter(cancion).map((i, n) => { const m = cancion(i); return `${n + 1}. ${m.n}${m.art ? ' - ' + m.art : ''} (${getEx(i.ex).n}, ${i.de ? 'desde ' + reloj(i.de) + ', ' : ''}${dur(i.seg)})`; });
    navigator.clipboard?.writeText(lista.join('\n')).then(() => (el.textContent = 'Lista copiada'), () => (el.textContent = 'No se pudo copiar'));
  },
  crear() { open({ k: 'crear' }); },
  delEx(d) {
    if (!confirm('¿Eliminar este ejercicio propio?')) return;
    db.custom = db.custom.filter(x => x.id !== d.id); ui.sheet = null; done();
  },
  exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
    a.download = `myclass-${hoy()}.json`; a.click(); URL.revokeObjectURL(a.href);
  },
};

document.addEventListener('click', e => {
  if (e.target.dataset.fecha) e.target.showPicker?.();
  const t = e.target.closest('[data-act]');
  if (!t || !A[t.dataset.act]) return;
  A[t.dataset.act](t.dataset, t);
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  // Un nombre vacío vuelve al anterior.
  if ((d.bind === 'nombre' || d.bb) && !t.value.trim()) t.value = d.bb ? cur().bloques.find(b => b.id === d.bb).nombre : cur().nombre;
  else if (d.bind) { cur()[d.bind] = t.value; save(); }
  else if (d.bb) { cur().bloques.find(b => b.id === d.bb).nombre = t.value; save(); }
  else if (d.mus === 'todo') { ui.sheet.todo = t.checked; renderSheet(); }
  else if (d.mus) {
    ui.sheet.sel[d.mus] = d.mus === 'bpm' ? +t.value || 0 : t.value;
    if (d.mus === 'bpm') pintarEncaje();
  }
  else if (d.it) { const s = ui.sheet; blk(s).items.find(i => i.id === s.i)[d.it] = t.value; save(); }
  else if (d.fecha && t.value) A[d.fecha]({ k: 'fecha', v: t.value });
  else if ('importar' in d && t.files[0]) t.files[0].text().then(txt => {
    const n = JSON.parse(txt);
    if (!Array.isArray(n.clases) || !confirm(`Se reemplazan tus datos por la copia (${n.clases.length} clases). ¿Seguir?`)) return;
    Object.assign(db, { clases: n.clases, custom: n.custom || [], favs: n.favs || [], rutinas: n.rutinas || [], borradas: n.borradas || [], canciones: n.canciones || [] }); done();
  }).catch(() => alert('No se pudo leer la copia.'));
});
document.addEventListener('input', e => {
  const k = e.target.dataset.rango;
  if (k) {
    const s = ui.sheet, win = +k, caja = e.target.parentNode; s.de = +e.target.value;
    caja.style.setProperty('--a', pct(s.de, s.sel)); caja.style.setProperty('--b', pct(s.de + win, s.sel)); $('#rangot').textContent = txtRango(s.de, win);
    return;
  }
  if (!('q' in e.target.dataset)) return;
  const s = ui.sheet || ui.lib;
  s.q = e.target.value;
  $('#grid').innerHTML = grid(s, ui.sheet); (ui.sheet ? $('#sheet') : document).querySelector('.sub-f small').textContent = nRes(s); mount();
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  if (e.target.id === 'fbuscar') return A.buscar(f.q);
  if (e.target.id === 'fnombre') return A.cancionNombre(f.n);
  if (!f.n.trim()) return;
  db.custom.push({ id: 'c_' + uid(), n: f.n.trim(), t: [f.t], f: [f.f], z: f.z, mat: f.mat, niv: 1, d: f.d.trim(), tip: '', base: f.base, custom: true });
  ui.sheet = null; done();
});

// ---- Reordenar arrastrando --------------------------------------------------
let drag = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('.grip');
  if (!g) return;
  const list = g.closest('.its, .blks'), items = list.classList.contains('its');
  drag = { list, items, sel: items ? '.it' : ':scope > .blk', row: g.closest(items ? '.it' : '.blk') };
  drag.row.classList.add('drag'); g.setPointerCapture(e.pointerId); e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  const sig = [...drag.list.querySelectorAll(drag.sel)].filter(r => r !== drag.row).find(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
  if (sig !== drag.row.nextElementSibling) drag.list.insertBefore(drag.row, sig || null);
});
const soltar = () => {
  if (!drag) return;
  const orden = [...drag.list.querySelectorAll(drag.sel)].map(r => (drag.items ? r.dataset.i : r.dataset.blk));
  const arr = drag.items ? blk(drag.list.dataset).items : cur().bloques;
  arr.sort((x, y) => orden.indexOf(x.id) - orden.indexOf(y.id));
  drag = null; done();
};
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);

addEventListener('hashchange', e => {
  // Salir de una clase o rutina por cualquier camino (botón atrás del teléfono incluido) descarta lo no guardado.
  if (ui.snap && route()[1] !== ui.snap.id) {
    if (!puedeSalir()) return go(`#/${ui.snap.col === 'clases' ? 'clase' : 'rutina'}/${ui.snap.id}`);
    revertir();
  }
  const antes = '#' + (e.oldURL.split('#')[1] || '/');
  if (route()[0] === 'dar' && !antes.startsWith('#/dar')) ui.antesDar = antes;
  ui.sheet = ui.undo = null; render(); scrollTo(0, 0);
});
render();
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) {
  // Si ya había una versión instalada y llega otra, se recarga sola para mostrarla.
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => habia && location.reload());
  navigator.serviceWorker.register('sw.js');
}
