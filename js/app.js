// Clase Lista: planificador de clases para profes de funcional, pilates y spinning.
import { EX, TIPOS, EST, FASES, NIVELES, ZONAS, MATERIALES } from './data.js';
import { mountFig } from './figure.js';
import { generar, vacia, nuevoItem, bloque, uid, desdeRutina } from './gen.js';

const LS = 'claselista.v1';
const DURACIONES = [30, 45, 60, 75, 90];
const HORAS = Array.from({ length: 18 }, (_, i) => i + 6);
const MINUTOS = ['00', '15', '30', '45'];
const DIAS_VISIBLES = 14;
const COL_INT = ['', '#9CC5B5', '#B9CF8E', '#E9C46A', '#EE9B5A', '#D9603B'];
const SEG_MIN = 5, SEG_MAX = 1800;
const NADA = { id: '', n: 'Ejercicio eliminado', t: [], f: [], z: '', mat: '', niv: 1, k: [{}], d: '', tip: '' };
const RUTINAS = await import('./rutinas.js').then(m => m.RUTINAS, () => []);

const db = { clases: [], custom: [], favs: [], rutinas: [], borradas: [], ...JSON.parse(localStorage.getItem(LS) || '{}') };
const save = () => localStorage.setItem(LS, JSON.stringify(db));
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
const diaCorto = s => (s === hoy() ? 'Hoy' : s === mas(hoy(), 1) ? 'Mañana' : cap(fecha(s, { weekday: 'short', day: 'numeric' })));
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
const unidad = c => (c.tipo === 'spinning' ? 'tramos' : 'ejercicios');
const route = () => location.hash.split('/').slice(1);
const esRutina = () => route()[0] === 'rutina';
const cur = () => (esRutina() ? db.rutinas : db.clases).find(c => c.id === route()[1]);
const colBloque = (c, b) => (b.fase === 'est' ? EST.c : TIPOS[c.tipo].c);
const go = h => { location.hash = h; };

/** Copia las rutinas predeterminadas que falten, salvo las que la profe borró. */
function sembrar(forzar) {
  if (forzar) db.borradas = [];
  const hay = new Set(db.rutinas.map(r => r.pre));
  RUTINAS.filter(r => !hay.has(r.id) && !db.borradas.includes(r.id)).forEach(r =>
    db.rutinas.push({ id: uid(), pre: r.id, tipo: r.tipo, nombre: r.n, desc: r.desc || '', dur: r.dur, nivel: r.nivel, notas: '', bloques: desdeRutina(r) }));
  save();
}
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
  blank: '<rect x="5" y="4" width="14" height="16" rx="3"/><path d="M12 9v6M9 12h6"/>', filter: '<path d="M4 7h16M7 12h10M10 17h4"/>',
};
const ico = (k, s = 22, w = 2) => `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICO[k]}</svg>`;
const tabbar = r => `<nav class="tabbar" aria-label="Secciones">${[['', 'home', 'Inicio'], ['agenda', 'cal', 'Agenda'], ['rutinas', 'layers', 'Rutinas'], ['lib', 'grid', 'Ejercicios']]
  .map(([h, i, n]) => `<a href="#/${h}" class="${(r || '') === h ? 'on' : ''}">${ico(i)}<span>${n}</span></a>`).join('')}</nav>`;
const topbar = (back, title, right = '<span class="round"></span>') => `<header class="bar"><a class="round" href="${back}" aria-label="Volver">${ico('back', 26, 2.4)}</a><h1>${title}</h1>${right}</header>`;

/** Fila de opciones. act = acción al tocar; cada opción es [valor, texto, subtexto]. */
const pills = (act, k, ops, val, cls = '') => `<div class="pills ${cls}">${ops.map(([v, n, s]) =>
  `<button class="pill ${String(val) === String(v) ? 'on' : ''}" data-act="${act}" data-k="${k}" data-v="${esc(v)}" aria-pressed="${String(val) === String(v)}">${esc(n)}${s ? `<small>${esc(s)}</small>` : ''}</button>`).join('')}</div>`;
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
    <div class="cls-m">${conFig && c.hora ? `<b class="hora">${c.hora}</b>` : ''}<b>${esc(c.nombre)}</b><small>${conFig || !c.hora ? '' : c.hora + ' · '}${nItems(c)} ${unidad(c)} · ${NIVELES[c.nivel].toLowerCase()}</small></div>
    <span class="dot" style="background:${t.c}"></span>${ico('next', 18)}</a>`;
}

/** Selector de día y hora con botones, sin teclado ni ruedas. s = { fecha, h, m }. */
function cuando(act, s) {
  const dias = Array.from({ length: DIAS_VISIBLES }, (_, i) => mas(hoy(), i));
  return `<h2 class="q">¿Qué día?</h2>
    ${pills(act, 'fecha', dias.map((d, i) => [d, i ? cap(fecha(d, { weekday: 'short' })).slice(0, 3) : 'Hoy', dt(d).getDate()]), s.fecha, 'row dias')}
    <h2 class="q">¿A qué hora?</h2>
    ${pills(act, 'h', HORAS.map(h => [h, h]), s.h, 'g6')}
    <div class="mins"><span>Minutos</span>${pills(act, 'm', MINUTOS.map(m => [m, ':' + m]), s.m, 'g4')}</div>`;
}
const horaDe = s => (s.h === '' || s.h == null ? '' : `${pad(s.h)}:${s.m || '00'}`);

/** Aplica los filtros de biblioteca o del selector sobre todos los ejercicios. */
function filtrar(f) {
  const q = f.q.trim().toLowerCase();
  return exAll().filter(x => (!f.tipo || x.t.includes(f.tipo)) && (!f.fase || x.f.includes(f.fase)) && (!f.z || x.z === f.z)
    && (!f.mat || x.mat === f.mat) && (!f.fav || db.favs.includes(x.id)) && (!q || x.n.toLowerCase().includes(q)));
}
function filtros(f) {
  const base = exAll().filter(x => (!f.tipo || x.t.includes(f.tipo)) && (!f.fase || x.f.includes(f.fase)));
  const uniq = k => [...new Set(base.map(x => x[k]))].map(v => [v, v]);
  const extra = [f.fase, f.mat, f.fav].filter(Boolean).length;
  return `<label class="buscar">${ico('search', 20)}<input type="search" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" value="${esc(f.q)}" data-q></label>
    ${chips('z', uniq('z'), f.z, 'Todos')}
    <div class="sub-f"><small>${filtrar(f).length} resultados · los más usados primero</small><button class="txt" data-act="masFiltros" aria-expanded="${ui.masFiltros}">${ico('filter', 18)}Filtros${extra ? ` (${extra})` : ''}</button></div>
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
  const h = hoy(), con = db.clases.filter(c => c.fecha);
  const prox = con.filter(c => c.fecha >= h).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  const sin = db.clases.filter(c => !c.fecha), p = prox[0], t = p && TIPOS[p.tipo];
  const hero = p ? `<section class="card hero-c"><div class="hero-t">${fig(getEx(t.demo), p.tipo, 'lg')}
      <div><span class="tag" style="background:${t.bg};color:${t.tc}">${diaCorto(p.fecha)}${p.hora ? ' · ' + p.hora : ''}</span><h2>${esc(p.nombre)}</h2><small>${nItems(p)} ${unidad(p)} · intensidad ${NIVELES[p.nivel].toLowerCase()}</small></div></div>
      <div class="fila"><a class="btn grow" href="#/dar/${p.id}">${ico('play', 18)}Dar la clase</a><a class="btn sec" href="#/clase/${p.id}">Editar</a></div></section>`
    : `<section class="card hero-v"><b>No tenés clases agendadas</b><small>Elegí un tipo de clase acá abajo y en dos pasos queda lista.</small></section>`;
  const sec = (tit, l, link) => (l.length ? `<div class="sec-h"><h2 class="lab">${tit}</h2>${link || ''}</div><div class="lista">${l.map(c => clsCard(c)).join('')}</div>` : '');
  return `<header class="hero"><p>${cap(fecha(h))}</p><h1>${p && p.fecha === h ? 'Hola, ¿lista para hoy?' : 'Hola, ¿qué planificamos?'}</h1></header>
    ${hero}
    <div class="sec-h"><h2 class="lab">Planificar una clase nueva</h2></div>
    <div class="tipos">${Object.entries(TIPOS).map(([k, x]) => `<button class="tipo" data-act="nueva" data-tipo="${k}">${fig(getEx(x.demo), k)}<b style="color:${x.tc}">${x.n}</b></button>`).join('')}</div>
    ${sec('Lo que sigue', prox.slice(1, 5), '<a class="txt" href="#/agenda">Ver agenda</a>')}${sec('Sin fecha', sin)}
    <div class="copia"><button class="link" data-act="exportar">Guardar copia</button><label class="link">Restaurar copia<input type="file" accept="application/json" data-importar hidden></label></div>`;
}

function vNueva(paso) {
  const n = ui.nueva ||= nuevaDef();
  const head = `${topbar(paso === '2' ? (n.modo === 'R' ? '#/rutinas' : '#/nueva/1') : '#/', 'Nueva clase', `<span class="paso">Paso ${paso} de 2</span>`)}<div class="prog"><i style="width:${paso * 50}%"></i></div>`;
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
  const base = r ? `<section class="card rut-sel"><small>Rutina elegida</small><b>${esc(r.nombre)}</b><small>${Math.round(segClase(r) / 60)} min · ${NIVELES[r.nivel]} · ${nItems(r)} ${unidad(r)}</small></section>`
    : `<h2 class="q">¿Cuánto dura?</h2>${pills('set', 'dur', DURACIONES.map(d => [d, d, 'min']), n.dur, 'g5 big')}
      <h2 class="q">¿Qué intensidad?</h2>${pills('set', 'nivel', [1, 2, 3].map(x => [x, NIVELES[x]]), n.nivel, 'g3')}`;
  const res = [r ? '' : `${n.dur} min`, r ? '' : NIVELES[n.nivel], n.fecha ? `${diaCorto(n.fecha)}${horaDe(n) ? ' a las ' + horaDe(n) : ''}` : 'sin fecha'].filter(Boolean).join(' · ');
  return `${head}${base}${cuando('set', n)}
    <div class="pie col"><b class="res">${res}</b><button class="btn" data-act="crearClase">Crear clase</button><button class="txt c" data-act="crearClase" data-sin="1">Decidir fecha y hora después</button></div>`;
}
const nuevaDef = () => ({ tipo: 'funcional', modo: 'R', rutina: '', dur: 60, nivel: 2, fecha: hoy(), h: '', m: '00' });

function vRutinas() {
  const s = ui.rut, pick = ui.nueva?.pick;
  const list = db.rutinas.filter(r => !!r.pre === (s.tab === 'pre') && (!s.tipo || r.tipo === s.tipo));
  const faltan = RUTINAS.some(r => !db.rutinas.some(x => x.pre === r.id));
  const card = r => { const t = TIPOS[r.tipo]; return `<article class="card rut">
      <div class="rut-h"><a href="#/rutina/${r.id}"><small class="tp" style="color:${t.tc}"><span class="dot" style="background:${t.c}"></span>${t.n}</small><b>${esc(r.nombre)}</b><small>${Math.round(segClase(r) / 60)} min · ${NIVELES[r.nivel]} · ${nItems(r)} ${unidad(r)}</small></a>
      <button class="btn mini" data-act="usar" data-id="${r.id}">Usar</button></div>
      ${r.desc ? `<p>${esc(r.desc)}</p>` : ''}${reparto(r)}
      <div class="rut-a"><a class="txt" href="#/rutina/${r.id}">Ver y editar</a><button class="txt" data-act="dupRutina" data-id="${r.id}">Duplicar</button><button class="txt peligro" data-act="delRutina" data-id="${r.id}">Borrar</button></div></article>`; };
  return `${pick ? topbar('#/nueva/1', 'Elegí una rutina') : '<header class="hero"><h1>Rutinas</h1><p>Clases listas para usar tal cual o adaptar.</p></header>'}
    ${pills('filt', 'tab', [['pre', 'Predeterminadas'], ['mias', 'Mis rutinas']], s.tab, 'seg')}
    ${chips('tipo', Object.entries(TIPOS).map(([k, t]) => [k, t.n]), s.tipo, 'Todas')}
    <div class="lista g">${list.map(card).join('') || `<p class="vacio">${s.tab === 'pre' ? 'No quedan rutinas predeterminadas de este tipo.' : 'Todavía no guardaste rutinas propias de este tipo.'}</p>`}</div>
    <p class="nota">${ico('layers', 22)}<span>Para guardar una rutina propia, abrí cualquier clase y tocá <b>Guardar como rutina</b> en el menú de tres puntos.</span></p>
    ${faltan ? '<button class="txt c" data-act="restaurarRutinas">Recuperar rutinas predeterminadas borradas</button>' : ''}`;
}

function vAgenda() {
  const h = hoy(), a = ui.ag ||= { modo: 'semana', ws: mas(h, -((dt(h).getDay() + 6) % 7)), y: dt(h).getFullYear(), m: dt(h).getMonth(), sel: h };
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
      <div class="cal card">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<em>${d}</em>`).join('')}${cells}</div>
      <h2 class="lab">${cap(fecha(a.sel))}</h2><div class="lista">${delDia(a.sel).map(c => clsCard(c, true)).join('')}${plan(a.sel)}</div>${fab}`;
  }
  const dias = Array.from({ length: 7 }, (_, i) => mas(a.ws, i));
  const f = (d, o) => fecha(d, o);
  return `${head}<div class="mes"><button class="round" data-act="semana" data-d="-7" aria-label="Semana anterior">${ico('back')}</button><b>${f(dias[0], { day: 'numeric', month: 'short' })} – ${f(dias[6], { day: 'numeric', month: 'short' })}</b><button class="round" data-act="semana" data-d="7" aria-label="Semana siguiente">${ico('next')}</button></div>
    <div class="sem card">${dias.map(d => `<button class="dia ${d === a.sel ? 'sel' : ''} ${d === h ? 'hoy' : ''}" data-act="dia" data-d="${d}"><small>${f(d, { weekday: 'narrow' }).toUpperCase()}</small>${dt(d).getDate()}${dots(d)}</button>`).join('')}</div>
    ${dias.filter(d => delDia(d).length || d >= h).map(d => `<h2 class="lab" id="d${d}">${d === h ? 'Hoy · ' : ''}${f(d, { weekday: 'long', day: 'numeric' })}</h2><div class="lista">${delDia(d).map(c => clsCard(c, true)).join('') || plan(d)}</div>`).join('') || '<p class="vacio">Semana sin clases.</p>'}${fab}`;
}

function vLib() {
  const f = ui.lib;
  return `<header class="hero"><h1>Ejercicios</h1><p>${exAll().length} ejercicios con animación y explicación.</p></header>
    ${chips('tipo', Object.entries(TIPOS).map(([k, t]) => [k, t.n]), f.tipo, 'Todos los tipos')}
    ${filtros(f)}<div class="grid" id="grid">${grid(f)}</div>
    <button class="btn sec" data-act="crear">${ico('plus', 18, 2.6)}Crear ejercicio propio</button>`;
}

function vClase() {
  const c = cur(), rut = esRutina();
  if (!c) return `<p class="vacio">No se encontró.</p><a class="btn" href="#/">Volver</a>`;
  const t = TIPOS[c.tipo], total = segClase(c), sp = c.tipo === 'spinning';
  if (!c.bloques.some(b => b.id === ui.open)) ui.open = (c.bloques.find(b => b.fase === 'pri') || c.bloques[0] || {}).id;
  const perfil = sp ? `<div class="perfil" role="img" aria-label="Perfil de intensidad de la ruta">${c.bloques.flatMap(b => b.items).filter(i => getEx(i.ex).int).map(i => `<i style="flex:${i.seg};--h:${getEx(i.ex).int * 20}%;--k:${COL_INT[getEx(i.ex).int]}"></i>`).join('')}</div>` : reparto(c);
  const item = (b, i) => {
    const ex = getEx(i.ex), sub = [sp && i.rpm && `${i.rpm} rpm`, sp && i.res && `resist. ${i.res}`, i.reps, i.nota].filter(Boolean).join(' · ');
    return `<div class="it" data-i="${i.id}"><button class="grip" aria-label="Arrastrar para reordenar ${esc(ex.n)}">${ico('grip', 20, 3)}</button>${fig(ex, c.tipo, 'sm')}
      <button class="it-m" data-act="item" data-b="${b.id}" data-i="${i.id}"><b>${esc(ex.n)}</b><small>${esc(sub || ex.z)}</small></button>
      <button class="tpo" data-act="item" data-b="${b.id}" data-i="${i.id}" aria-label="Cambiar duración de ${esc(ex.n)}">${dur(i.seg)}</button>
      <button class="x" data-act="quitar" data-b="${b.id}" data-i="${i.id}" aria-label="Quitar ${esc(ex.n)}">${ico('x', 18)}</button></div>`;
  };
  const par = (b, k, v, l) => `<button class="par" data-act="param" data-b="${b.id}" data-k="${k}"><b>${v}</b><small>${l}</small></button>`;
  const comun = b => (b.items.length && b.items.every(i => i.seg === b.items[0].seg) ? dur(b.items[0].seg) : 'Varía');
  const blk = b => {
    const col = colBloque(c, b), sub = `${b.items.length} ${sp && b.fase !== 'est' ? 'tramos' : 'ejercicios'} · ${dur(segBloque(b))}`;
    const h = `<span class="bar-c" style="background:${col};opacity:${b.fase === 'cal' ? 0.45 : 1}"></span><span class="blk-t"><b>${esc(b.nombre)}</b><small>${sub}</small></span>`;
    if (b.id !== ui.open) return `<button class="card blk" data-act="abrir" data-b="${b.id}" aria-expanded="false">${h}${ico('down', 20)}</button>`;
    return `<section class="card blk open"><div class="blk-h"><span class="bar-c" style="background:${col}"></span><span class="blk-t"><input value="${esc(b.nombre)}" data-bb="${b.id}" aria-label="Nombre del bloque"><small>${sub}</small></span>
        <button class="x" data-act="delblk" data-b="${b.id}" aria-label="Eliminar bloque">${ico('x', 18)}</button></div>
      ${sp ? '' : `<div class="pars">${par(b, 'rondas', b.rondas, b.rondas === 1 ? 'ronda' : 'rondas')}${par(b, 'seg', comun(b), 'por ejercicio')}${par(b, 'descanso', b.descanso ? b.descanso + ' s' : 'Sin', 'descanso')}</div>`}
      <div class="its" data-b="${b.id}">${b.items.map(i => item(b, i)).join('')}</div>
      <button class="add" style="--c:${col}" data-act="picker" data-b="${b.id}">${ico('plus', 18, 2.6)}Agregar ${sp && b.fase !== 'est' ? 'tramo' : 'ejercicio'}</button></section>`;
  };
  const cuandoTxt = c.fecha ? `${diaCorto(c.fecha)}${c.hora ? ' · ' + c.hora : ''}` : 'Sin fecha';
  return `${topbar(rut ? '#/rutinas' : '#/', `<input value="${esc(c.nombre)}" data-bind="nombre" aria-label="Nombre">`, `<button class="round" data-act="menu" aria-label="Más opciones">${ico('more', 24, 3)}</button>`)}
    <section class="card resumen"><div class="tiempo"><b style="color:${t.tc}">${Math.round(total / 60)}</b><span>de ${c.dur} min planificados</span></div>${perfil}
      <div class="fila w">${rut ? `<span class="pill-s">Rutina de ${t.n.toLowerCase()}</span>` : `<button class="pill-s" data-act="cuando">${ico('cal', 18)}${cuandoTxt}</button>`}<button class="pill-s" data-act="ajustes">${c.dur} min · ${NIVELES[c.nivel].toLowerCase()}</button></div></section>
    ${c.bloques.map(blk).join('')}
    <div class="masblk"><small>Sumar bloque</small>${Object.entries(FASES).map(([k, n]) => `<button class="pill" data-act="addblk" data-f="${k}">+ ${n}</button>`).join('')}</div>
    <textarea placeholder="Notas: música, materiales, recordatorios" data-bind="notas" aria-label="Notas">${esc(c.notas)}</textarea>
    <div class="pie">${rut ? `<button class="btn" data-act="usar" data-id="${c.id}">Usar esta rutina</button>` : `<a class="btn" href="#/dar/${c.id}">${ico('play', 18)}Dar la clase</a>`}</div>`;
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
  if (!ps.length) return `<p class="vacio">La clase no tiene ejercicios.</p><a class="btn" href="#/">Volver</a>`;
  const run = ui.run ||= { i: 0, left: ps[0].seg, play: false };
  const p = ps[run.i], sig = ps.slice(run.i + 1).find(x => !x.rest), ex = getEx(p.it.ex), sx = sig && getEx(sig.it.ex);
  const sub = p.rest ? 'Respirá y tomá agua.' : [p.it.rpm && `${p.it.rpm} rpm`, p.it.res && `resistencia ${p.it.res}`, p.it.reps, p.it.nota].filter(Boolean).join(' · ') || ex.tip;
  return `<div class="dar" style="--c:${TIPOS[c.tipo].tc}">
    <header><a class="round" href="#/clase/${c.id}" aria-label="Salir de la clase">${ico('x', 24, 2.4)}</a><div><b>${esc(p.b.nombre)}</b><small>${p.b.rondas > 1 ? `Ronda ${p.r} de ${p.b.rondas} · ` : ''}${p.x + 1} de ${p.b.items.length}</small></div><span class="round"></span></header>
    <div class="prog"><i style="width:${(run.i + 1) / ps.length * 100}%"></i></div>
    ${fig(p.rest && sx ? sx : ex, c.tipo, 'xl')}<h1>${p.rest ? 'Descanso' : esc(ex.n)}</h1><p class="sub">${esc(sub)}</p>
    <div class="cd" id="cd">${reloj(run.left)}</div>
    ${sx ? `<div class="sig">${fig(sx, c.tipo, 'mini')}<span><small>Sigue</small><b>${esc(sx.n)}</b></span></div>` : '<div class="sig fin"><b>Último ejercicio</b></div>'}
    <div class="ctl"><button data-act="paso" data-d="-1" aria-label="Anterior">${ico('back', 26, 2.4)}</button><button class="play" data-act="play" aria-label="${run.play ? 'Pausar' : 'Empezar'}">${ico(run.play ? 'pause' : 'play', 34, 3)}</button><button data-act="paso" data-d="1" aria-label="Siguiente">${ico('next', 26, 2.4)}</button></div></div>`;
}

// ---- Hojas (paneles inferiores) ---------------------------------------------
const stepper = (v, lab) => `<div class="stp"><span>${lab}</span><div><button class="round f" data-act="stp" data-d="-1" aria-label="Menos">${ico('minus', 20, 2.6)}</button><b id="stpv">${v}</b><button class="round f" data-act="stp" data-d="1" aria-label="Más">${ico('plus', 20, 2.6)}</button></div></div>`;
const PARAM = { rondas: ['Rondas', 1, 1, 12, v => v], seg: ['Tiempo por ejercicio', 5, SEG_MIN, SEG_MAX, dur], descanso: ['Descanso entre ejercicios', 5, 0, 120, v => (v ? v + ' s' : 'Sin descanso')] };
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
      ${pas.length ? `<h2 class="lab">Cómo se hace</h2><ol class="pasos">${pas.map((p, i) => `<li><span>${i + 1}</span>${esc(p)}</li>`).join('')}</ol>` : ''}
      ${ex.tip ? `<p class="tip"><b>Para corregir:</b> ${esc(ex.tip)}</p>` : ''}
      ${it ? `${stepper(dur(it.seg), 'Duración')}${ex.rpm ? `<div class="dos">${campo('rpm', 'Cadencia (rpm)', '80-90')}${campo('res', 'Resistencia', '5-6')}</div>` : campo('reps', 'Repeticiones (opcional)', 'Ej: 12 o 8 por lado')}${campo('nota', 'Nota (opcional)', 'Ej: canción, variante, material')}` : ''}
      ${ex.custom ? `<button class="txt c peligro" data-act="delEx" data-id="${esc(ex.id)}">Eliminar ejercicio propio</button>` : ''}
      <div class="pie in">${b && !it ? `<button class="btn" data-act="pickDet" data-id="${esc(ex.id)}">${ico(enBloque ? 'x' : 'plus', 18, 2.8)}${enBloque ? 'Quitar de la clase' : 'Agregar a la clase'}</button>` : `<button class="btn" data-act="back">Listo</button>`}</div>`;
  },
  param: s => { const [lab, , , , fmt] = PARAM[s.p]; return `<h3>${lab}</h3>${stepper(fmt(s.v), 'Valor')}${s.p === 'seg' ? '<small class="ayuda">Se aplica a todos los ejercicios del bloque.</small>' : ''}<button class="btn" data-act="paramOk">Listo</button>`; },
  cuando: s => `<h3>Fecha y hora</h3>${cuando('setSheet', s)}<button class="btn" data-act="cuandoOk">Guardar</button><button class="txt c" data-act="cuandoOk" data-sin="1">Dejar sin fecha</button>`,
  ajustes: s => `<h3>Duración e intensidad</h3><h2 class="q">¿Cuánto dura?</h2>${pills('setSheet', 'dur', DURACIONES.map(d => [d, d, 'min']), s.dur, 'g5 big')}
    <h2 class="q">¿Qué intensidad?</h2>${pills('setSheet', 'nivel', [1, 2, 3].map(x => [x, NIVELES[x]]), s.nivel, 'g3')}<button class="btn" data-act="ajustesOk">Guardar</button>`,
  crear: () => {
    const sel = (n, lab, ops) => `<label class="lab-i">${lab}<select name="${n}">${ops.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select></label>`;
    return `<h3>Crear ejercicio</h3><form id="fcrear"><label class="lab-i">Nombre<input name="n" required maxlength="60"></label>
      ${sel('t', 'Tipo de clase', Object.entries(TIPOS).map(([k, t]) => [k, t.n]))}${sel('f', 'Momento de la clase', Object.entries(FASES))}
      ${sel('z', 'Zona', ZONAS.map(z => [z, z]))}${sel('mat', 'Material', MATERIALES.map(m => [m, m]))}${sel('base', 'Dibujo parecido a', EX.map(x => [x.id, x.n]))}
      <label class="lab-i">Cómo se hace<textarea name="d" maxlength="400"></textarea></label><button class="btn">Guardar</button></form>`;
  },
  menu: () => (esRutina() ? `<h3>Opciones de la rutina</h3><button class="btn sec" data-act="dupRutina" data-id="${cur().id}">Duplicar rutina</button><button class="btn sec peligro" data-act="delRutina" data-id="${cur().id}">Borrar rutina</button>`
    : `<h3>Opciones de la clase</h3><button class="btn sec" data-act="guardarRutina">Guardar como rutina</button><button class="btn sec" data-act="regen">Armar otra propuesta</button>
      <button class="btn sec" data-act="duplicar">Duplicar clase</button><button class="btn sec peligro" data-act="delClase">Eliminar clase</button>`),
};

// ---- Render -----------------------------------------------------------------
function mount() {
  document.querySelectorAll('[data-fig]:empty').forEach(n => mountFig(n, getEx(n.dataset.fig), n.dataset.c));
}
function renderSheet() {
  const s = ui.sheet;
  $('#sheet').innerHTML = s ? `<div class="backdrop" data-act="close"></div><div class="panel ${s.k}" role="dialog" aria-modal="true">${SHEETS[s.k](s)}</div>` : '';
  document.body.classList.toggle('lock', !!s);
  mount();
}
function render() {
  const [r, id] = route(), V = { clase: vClase, rutina: vClase, dar: vDar, agenda: vAgenda, lib: vLib, rutinas: vRutinas, nueva: () => vNueva(id) };
  if (r !== 'dar') stop();
  if (!['nueva', 'rutinas'].includes(r)) ui.nueva = null;
  const sinTabs = ['clase', 'rutina', 'dar', 'nueva'].includes(r) || (r === 'rutinas' && ui.nueva?.pick);
  $('#app').className = r || 'home';
  $('#app').innerHTML = (V[r] || vHome)() + (sinTabs ? '' : tabbar(r));
  renderSheet();
}
const open = s => { ui.sheet = s; renderSheet(); };
const done = () => { save(); render(); };

// ---- Temporizador de "Dar la clase" -----------------------------------------
let timer = 0, wake = null;
function stop() { clearInterval(timer); timer = 0; ui.run = null; wake?.release?.(); wake = null; }
function tick() {
  const run = ui.run;
  if (!run?.play) return;
  if (--run.left > 0) { $('#cd').textContent = reloj(run.left); return; }
  navigator.vibrate?.(200);
  ir(1);
}
function ir(d) {
  const ps = pasos(cur()), run = ui.run, i = run.i + d;
  if (i < 0) return;
  if (i >= ps.length) { run.play = false; run.left = 0; render(); return; }
  run.i = i; run.left = ps[i].seg; render();
}

// ---- Acciones ---------------------------------------------------------------
const blk = d => cur().bloques.find(b => b.id === d.b);
const num = (k, v) => (['dur', 'nivel'].includes(k) ? +v : v);
const copia = (o, extra) => ({ ...structuredClone(o), id: uid(), ...extra });
const A = {
  close() { ui.sheet = null; render(); },
  back() { const p = ui.sheet.prev; if (p) open(p); else A.close(); },
  nueva(d) { ui.nueva = { ...nuevaDef(), tipo: d.tipo || 'funcional', fecha: d.fecha || hoy() }; go('#/nueva/1'); },
  set(d) { ui.nueva[d.k] = num(d.k, d.v); if (d.k === 'tipo') ui.nueva.rutina = ''; render(); },
  setSheet(d) { ui.sheet[d.k] = num(d.k, d.v); renderSheet(); },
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
    const n = ui.nueva, r = n.modo === 'R' && db.rutinas.find(x => x.id === n.rutina), sin = d.sin;
    const c = { id: uid(), tipo: n.tipo, nombre: r ? r.nombre : `${TIPOS[n.tipo].n} ${n.dur} min`, dur: r ? r.dur : n.dur, nivel: r ? r.nivel : n.nivel,
      fecha: sin ? '' : n.fecha, hora: sin ? '' : horaDe(n), notas: r ? r.notas || '' : '',
      bloques: r ? copia(r).bloques.map(b => ({ ...b, id: uid(), items: b.items.map(i => ({ ...i, id: uid() })) })) : n.modo === 'A' ? generar(n.tipo, n.dur, n.nivel) : vacia() };
    db.clases.push(c); save(); ui.nueva = null; ui.open = null; go('#/clase/' + c.id);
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
  duplicar() { const c = copia(cur(), { fecha: '', hora: '' }); c.nombre += ' (copia)'; db.clases.push(c); save(); ui.sheet = null; go('#/clase/' + c.id); },
  delClase() {
    if (!confirm('¿Eliminar esta clase? No se puede deshacer.')) return;
    db.clases = db.clases.filter(c => c.id !== route()[1]); save(); ui.sheet = null; go('#/');
  },
  guardarRutina() {
    const { fecha: _f, hora: _h, ...c } = copia(cur());
    db.rutinas.push({ ...c, pre: '', desc: '' }); save(); ui.sheet = null; ui.rut = { tab: 'mias', tipo: '' }; go('#/rutinas');
  },
  dupRutina(d) { const r = copia(db.rutinas.find(x => x.id === d.id), { pre: '' }); r.nombre += ' (copia)'; db.rutinas.push(r); save(); ui.sheet = null; ui.rut.tab = 'mias'; go('#/rutina/' + r.id); },
  delRutina(d) {
    const r = db.rutinas.find(x => x.id === d.id);
    if (!confirm(`¿Borrar la rutina "${r.nombre}"? Las clases ya creadas con ella no cambian.`)) return;
    if (r.pre) db.borradas.push(r.pre);
    db.rutinas = db.rutinas.filter(x => x !== r); save(); ui.sheet = null;
    esRutina() ? go('#/rutinas') : render();
  },
  restaurarRutinas() { sembrar(true); render(); },
  abrir(d) { ui.open = d.b; render(); },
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
  quitar(d) { const b = blk(d); b.items = b.items.filter(i => i.id !== d.i); done(); },
  stp(d) {
    const s = ui.sheet;
    if (s.k === 'param') { const [, paso, min, max, fmt] = PARAM[s.p]; s.v = Math.max(min, Math.min(max, s.v + paso * d.d)); $('#stpv').textContent = fmt(s.v); return; }
    const it = blk(s).items.find(i => i.id === s.i), paso = cur().tipo === 'spinning' ? 30 : it.seg < 60 || (it.seg === 60 && d.d < 0) ? 5 : 15;
    it.seg = Math.max(SEG_MIN, Math.min(SEG_MAX, it.seg + paso * d.d)); save(); $('#stpv').textContent = dur(it.seg);
  },
  param(d) { const b = blk(d); open({ k: 'param', b: b.id, p: d.k, v: d.k === 'seg' ? (b.items[0]?.seg ?? 45) : b[d.k] }); },
  paramOk() { const s = ui.sheet, b = blk(s); if (s.p === 'seg') b.items.forEach(i => (i.seg = s.v)); else b[s.p] = s.v; ui.sheet = null; done(); },
  cuando() { const c = cur(), [h, m] = (c.hora || ':').split(':'); open({ k: 'cuando', fecha: c.fecha || hoy(), h: h === '' ? '' : +h, m: m || '00' }); },
  cuandoOk(d) { const c = cur(), s = ui.sheet; c.fecha = d.sin ? '' : s.fecha; c.hora = d.sin ? '' : horaDe(s); ui.sheet = null; done(); },
  ajustes() { const c = cur(); open({ k: 'ajustes', dur: c.dur, nivel: c.nivel }); },
  ajustesOk() { const c = cur(); c.dur = ui.sheet.dur; c.nivel = ui.sheet.nivel; ui.sheet = null; done(); },
  addblk(d) { const b = bloque(FASES[d.f], d.f); cur().bloques.push(b); ui.open = b.id; done(); },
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
  agModo(d) { ui.ag.modo = d.v; render(); },
  dia(d) { ui.ag.sel = d.d; render(); document.getElementById('d' + d.d)?.scrollIntoView({ block: 'center' }); },
  mes(d) { const a = ui.ag, n = new Date(a.y, a.m + +d.d, 1); a.y = n.getFullYear(); a.m = n.getMonth(); render(); },
  semana(d) { ui.ag.ws = mas(ui.ag.ws, +d.d); render(); },
  crear() { open({ k: 'crear' }); },
  delEx(d) {
    if (!confirm('¿Eliminar este ejercicio propio?')) return;
    db.custom = db.custom.filter(x => x.id !== d.id); ui.sheet = null; done();
  },
  exportar() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
    a.download = `clase-lista-${hoy()}.json`; a.click(); URL.revokeObjectURL(a.href);
  },
};

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t || !A[t.dataset.act]) return;
  A[t.dataset.act](t.dataset, t);
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.bind) { cur()[d.bind] = t.value; save(); }
  else if (d.bb) { cur().bloques.find(b => b.id === d.bb).nombre = t.value; save(); }
  else if (d.it) { const s = ui.sheet; blk(s).items.find(i => i.id === s.i)[d.it] = t.value; save(); }
  else if ('importar' in d && t.files[0]) t.files[0].text().then(txt => {
    const n = JSON.parse(txt);
    if (!Array.isArray(n.clases) || !confirm(`Se reemplazan tus datos por la copia (${n.clases.length} clases). ¿Seguir?`)) return;
    Object.assign(db, { clases: n.clases, custom: n.custom || [], favs: n.favs || [], rutinas: n.rutinas || [], borradas: n.borradas || [] }); done();
  }).catch(() => alert('No se pudo leer la copia.'));
});
document.addEventListener('input', e => {
  if (!('q' in e.target.dataset)) return;
  const s = ui.sheet || ui.lib;
  s.q = e.target.value;
  $('#grid').innerHTML = grid(s, ui.sheet); mount();
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  db.custom.push({ id: 'c_' + uid(), n: f.n.trim(), t: [f.t], f: [f.f], z: f.z, mat: f.mat, niv: 1, d: f.d.trim(), tip: '', base: f.base, custom: true });
  ui.sheet = null; done();
});

// ---- Reordenar arrastrando --------------------------------------------------
let drag = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('.grip');
  if (!g) return;
  drag = { row: g.closest('.it'), list: g.closest('.its') };
  drag.row.classList.add('drag'); g.setPointerCapture(e.pointerId); e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  const sig = [...drag.list.querySelectorAll('.it')].filter(r => r !== drag.row).find(r => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
  if (sig !== drag.row.nextElementSibling) drag.list.insertBefore(drag.row, sig || null);
});
const soltar = () => {
  if (!drag) return;
  const b = blk(drag.list.dataset), orden = [...drag.list.querySelectorAll('.it')].map(r => r.dataset.i);
  b.items.sort((x, y) => orden.indexOf(x.id) - orden.indexOf(y.id));
  drag = null; done();
};
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);

addEventListener('hashchange', () => { ui.sheet = null; render(); scrollTo(0, 0); });
render();
if ('serviceWorker' in navigator && !['localhost', '127.0.0.1'].includes(location.hostname)) navigator.serviceWorker.register('sw.js');
