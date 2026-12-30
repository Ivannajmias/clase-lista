// Muestra cada pose clave de cada ejercicio en estático, para revisar los dibujos de un vistazo.
// Uso: http://localhost:5179/tools/galeria.html?desde=0&hasta=40 o ?ids=saw,seal
import { EX } from '../js/data.js';
import { mountFig } from '../js/figure.js';

const q = new URLSearchParams(location.search), desde = +q.get('desde') || 0, hasta = +q.get('hasta') || EX.length;
const ids = q.get('ids')?.split(',');
const g = document.getElementById('g');
for (const ex of EX.slice(desde, hasta).filter(x => !ids || ids.includes(x.id))) {
  const c = document.createElement('div'), r = document.createElement('div'), b = document.createElement('b');
  c.className = 'c'; r.className = 'r'; b.textContent = ex.n;
  const keys = ex.lin ? ex.k.filter((_, i) => i % 2 === 0) : ex.k;
  for (const k of keys.slice(0, 4)) {
    const i = document.createElement('i');
    mountFig(i, { k: [k], prop: ex.prop }, '#E2733F');
    r.appendChild(i);
  }
  c.style.maxWidth = keys.slice(0, 4).length * 94 + 8 + 'px';
  c.append(b, r); g.appendChild(c);
}
