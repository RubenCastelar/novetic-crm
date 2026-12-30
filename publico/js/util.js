// Plantillas con escape automático, formato español y acceso a la API.
import { API } from './conexion.js';

class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const pinta = (v) => (v instanceof Html ? v.s : Array.isArray(v) ? v.map(pinta).join('') : v === null || v === undefined || v === false ? '' : String(v).replace(/[&<>"']/g, (c) => ESC[c]));
export const h = (t, ...v) => new Html(t.reduce((s, x, i) => s + x + (i < v.length ? pinta(v[i]) : ''), ''));

const fmt = (o) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', ...o });
const entero = fmt({ minimumFractionDigits: 0, maximumFractionDigits: 0 });
const conCentimos = fmt({ minimumFractionDigits: 2 });
export const euros = (c) => ((c ?? 0) % 100 === 0 ? entero : conCentimos).format((c ?? 0) / 100);

// «1.200,50», «1200.5» o «1.200» → céntimos
export function aCentimos(s) {
  let t = s.replace(/[\s€]/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Math.round(Number(t) * 100);
}
export const deCentimos = (c) => (c === null || c === undefined ? '' : (c / 100).toFixed(c % 100 ? 2 : 0).replace('.', ','));

const f = (o) => new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', ...o });
const FORMATOS = {
  corta: f({ day: 'numeric', month: 'short', year: 'numeric' }), dia: f({ day: 'numeric' }), mes: f({ month: 'short' }),
  semana: f({ weekday: 'long' }), completa: f({ day: 'numeric', month: 'long', year: 'numeric' }),
  soloMes: f({ month: 'long' }), mesLargo: f({ month: 'long', year: 'numeric' }), larga: f({ weekday: 'long', day: 'numeric', month: 'long' }),
};
export const fecha = (iso, tipo = 'corta') => (iso ? FORMATOS[tipo].format(new Date(`${iso}T00:00:00Z`)) : '');
export const sumarDias = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const sumarMeses = (ym, n) => { const [a, m] = ym.split('-').map(Number); return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); };

// La sesión se guarda en este dispositivo; «salir» la borra aquí y en el servidor.
const LLAVE = 'novetic-crm';
export async function api(metodo, ruta, cuerpo) {
  let r;
  try {
    const ficha = localStorage.getItem(LLAVE);
    r = await fetch(`${API}/${ruta}`, { method: metodo, headers: { 'Content-Type': 'application/json', ...(ficha && { 'x-ficha': ficha }) }, body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo ?? {}) });
  } catch { throw new Error('No hay conexión con el servidor.'); }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(datos.error ?? 'Algo ha fallado.'), { estado: r.status });
  if (datos.ficha) localStorage.setItem(LLAVE, datos.ficha);
  else if (datos.ficha === '') localStorage.removeItem(LLAVE);
  return datos;
}

let reloj;
export function aviso(t) {
  const el = document.getElementById('aviso');
  el.textContent = t;
  el.classList.add('ver');
  clearTimeout(reloj);
  reloj = setTimeout(() => el.classList.remove('ver'), 2600);
}

const TRAZOS = {
  inicio: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  calendario: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  clientes: 'M4 21V5l8-2v18M12 9h8v12M3 21h18M8 8v.01M8 12v.01M8 16v.01M16 13v.01M16 17v.01',
  potenciales: 'M3 5h18l-7 8.5V20l-4-2v-4.5z',
  proyectos: 'M3 6h6.5l2 2.5H21V19H3z',
  facturacion: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5',
  equipo: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3.5 2.8 3.5 5.5',
  hecho: 'M5 12.5l4.5 4.5L19 7.5',
  editar: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z',
  pausa: 'M9 6v12M15 6v12', reanudar: 'M8 5.5v13l10.5-6.5z',
  borrar: 'M5 7h14M10 7V4.5h4V7M7 7l.8 13h8.4L17 7M10.5 11v5.5M13.5 11v5.5',
  ver: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', ocultar: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4.5 4.5l15 15',
  sube: 'M7 17 17 7M9 7h8v8', baja: 'M7 7l10 10M17 9v8H9',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2l4.3 4.3',
  reloj: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2',
  panel: 'M4 5h16v14H4zM9.5 5v14', luna: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z', puntos: 'M6 12v.01M12 12v.01M18 12v.01',
  mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7',
};
export const ico = (n) => h`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${TRAZOS[n]}"/></svg>`;
