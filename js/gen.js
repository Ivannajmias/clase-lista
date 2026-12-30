// Generador de propuestas de clase según tipo, duración e intensidad.
import { EX } from './data.js';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const SEG_DEF = { cal: 60, pri: 45, est: 40 };
const SEG_PILATES = 90, MIN_CAL = 4, MIN_EST = 4;
const ZONAS_CIRCUITO = ['Piernas', 'Pecho', 'Core', 'Cardio', 'Glúteos', 'Espalda', 'Hombros', 'Cuerpo completo', 'Brazos', 'Core'];
const TRABAJO = { 1: [40, 20], 2: [45, 15], 3: [50, 10] };
const RUTA = {
  1: ['sp_llano', 'sp_escalada', 'sp_recuperacion', 'sp_saltos', 'sp_llano', 'sp_escalada_pie', 'sp_recuperacion'],
  2: ['sp_llano', 'sp_escalada', 'sp_escalada_pie', 'sp_recuperacion', 'sp_intervalos', 'sp_saltos', 'sp_recuperacion', 'sp_progresiva', 'sp_llano_pie', 'sp_sprint', 'sp_recuperacion'],
  3: ['sp_escalada', 'sp_escalada_pie', 'sp_sprint', 'sp_recuperacion', 'sp_intervalos', 'sp_progresiva', 'sp_sprint_escalada', 'sp_recuperacion', 'sp_tabata', 'sp_llano_pie', 'sp_recuperacion'],
};

const byId = id => EX.find(x => x.id === id);
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);

/** Crea un ítem de clase a partir de un ejercicio, con sus valores por defecto. */
export function nuevoItem(ex, fase, tipo) {
  const seg = ex.seg || (tipo === 'pilates' && fase === 'pri' ? SEG_PILATES : SEG_DEF[fase] || SEG_DEF.pri);
  return { id: uid(), ex: ex.id, seg, reps: ex.reps || '', nota: '', rpm: ex.rpm || '', res: ex.res || '' };
}

export const bloque = (nombre, fase, items = [], extra = {}) => ({ id: uid(), nombre, fase, rondas: 1, descanso: 0, items, ...extra });

/** Elige n ejercicios entre los más comunes de la lista, con algo de azar para variar. */
function elegir(lista, n) {
  const top = lista.slice(0, Math.max(n, Math.ceil(n * 1.8)));
  const set = new Set(shuffle(top).slice(0, n));
  return lista.filter(x => set.has(x));
}

const pool = (tipo, fase, nivel) => EX.filter(x => x.t.includes(tipo) && x.f.includes(fase) && x.niv <= nivel);

function funcional(dur, nivel) {
  const cal = Math.max(MIN_CAL, Math.round(dur * 0.15)), est = Math.max(MIN_EST, Math.round(dur * 0.12));
  const tabata = dur >= 45;
  let main = dur - cal - est - (tabata ? 4 : 0);
  const rondas = main > 30 ? 4 : 3, n = Math.min(10, Math.max(4, Math.floor(main / rondas)));
  const [seg, descanso] = TRABAJO[nivel];
  const cand = pool('funcional', 'pri', nivel), usados = new Set();
  const circuito = [];
  for (let i = 0; circuito.length < n && i < 40; i++) {
    const z = ZONAS_CIRCUITO[i % ZONAS_CIRCUITO.length];
    const ops = cand.filter(x => x.z === z && !usados.has(x.id)).slice(0, 4);
    if (!ops.length) continue;
    const ex = shuffle(ops)[0];
    usados.add(ex.id);
    circuito.push({ ...nuevoItem(ex, 'pri', 'funcional'), seg });
  }
  const out = [
    bloque('Calentamiento', 'cal', elegir(pool('funcional', 'cal', nivel), cal).map(x => nuevoItem(x, 'cal', 'funcional'))),
    bloque('Circuito', 'pri', circuito, { rondas, descanso }),
  ];
  if (tabata) {
    const fin = shuffle(cand.filter(x => !usados.has(x.id) && ['Cardio', 'Cuerpo completo', 'Core'].includes(x.z))).slice(0, 2);
    out.push(bloque('Final Tabata', 'pri', fin.map(x => ({ ...nuevoItem(x, 'pri', 'funcional'), seg: 20 })), { rondas: 4, descanso: 10 }));
  }
  out.push(bloque('Estiramiento', 'est', elegir(pool('funcional', 'est', 3), Math.round(est * 60 / SEG_DEF.est)).map(x => nuevoItem(x, 'est', 'funcional'))));
  return out;
}

function pilates(dur, nivel) {
  const cal = Math.max(MIN_CAL, Math.round(dur * 0.15)), est = Math.max(MIN_EST, Math.round(dur * 0.1));
  const n = Math.floor((dur - cal - est) * 60 / SEG_PILATES);
  const main = elegir(pool('pilates', 'pri', nivel), n).sort((a, b) => (a.ord ?? 50) - (b.ord ?? 50));
  const seg = Math.max(SEG_PILATES, Math.round((dur - cal - est) * 60 / Math.max(1, main.length) / 15) * 15);
  return [
    bloque('Preparación', 'cal', elegir(pool('pilates', 'cal', 3), cal).map(x => nuevoItem(x, 'cal', 'pilates'))),
    bloque('Serie principal', 'pri', main.map(x => ({ ...nuevoItem(x, 'pri', 'pilates'), seg }))),
    bloque('Estiramiento', 'est', elegir(pool('pilates', 'est', 3), Math.round(est * 60 / SEG_DEF.est)).map(x => nuevoItem(x, 'est', 'pilates'))),
  ];
}

function spinning(dur, nivel) {
  const cal = Math.max(5, Math.round(dur * 0.12)), est = Math.max(MIN_EST, Math.round(dur * 0.1));
  const item = (id, seg) => ({ ...nuevoItem(byId(id), 'pri', 'spinning'), ...(seg ? { seg } : {}) });
  let left = (dur - cal - est - 3) * 60;
  const ruta = [];
  for (let i = 0; left >= 60; i++) {
    const it = item(RUTA[nivel][i % RUTA[nivel].length]);
    it.seg = Math.min(it.seg, left);
    left -= it.seg;
    ruta.push(it);
  }
  return [
    bloque('Calentamiento', 'cal', [item('sp_calentamiento', (cal - 2) * 60), item('sp_llano', 120)]),
    bloque('Ruta', 'pri', ruta),
    bloque('Vuelta a la calma', 'est', [item('sp_vuelta_calma', 180),
      ...elegir(pool('spinning', 'est', 3).filter(x => x.mat !== 'Bici' && ['Piernas', 'Cadera', 'Glúteos', 'Espalda'].includes(x.z)), Math.round(est * 60 / SEG_DEF.est)).map(x => nuevoItem(x, 'est', 'spinning'))]),
  ];
}

const GEN = { funcional, pilates, spinning };
/** Devuelve los bloques propuestos para una clase. */
export const generar = (tipo, dur, nivel) => GEN[tipo](dur, nivel);
/** Devuelve los bloques vacíos de una clase, listos para llenar a mano. */
export const vacia = () => [bloque('Calentamiento', 'cal'), bloque('Parte principal', 'pri'), bloque('Estiramiento', 'est')];

/** Convierte los bloques de una rutina en bloques nuevos de clase, con ids propios y valores por defecto. */
export const desdeRutina = (r) => r.bloques.map(b => bloque(b.nombre, b.fase,
  b.items.filter(i => byId(i.ex) || String(i.ex).startsWith('c_')).map(i => ({ ...nuevoItem(byId(i.ex) || { id: i.ex }, b.fase, r.tipo), ...i, id: uid() })),
  { rondas: b.rondas || 1, descanso: b.descanso || 0 }));
