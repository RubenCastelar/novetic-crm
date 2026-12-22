// Acceso a la base de datos (Postgres) y cálculos de ingresos.

// «consultar(texto, valores)» devuelve filas; «enBloque(fn)» abre una transacción.
export function envolver(consultar, enBloque) {
  const numerar = (t) => { let n = 0; return t.replace(/\?/g, () => `$${(n += 1)}`); };
  const crear = (c) => {
    const filas = async (t, ...v) => [...(await c(numerar(t), v))];
    return { filas, una: async (t, ...v) => (await filas(t, ...v))[0] };
  };
  // Las escrituras van de una en una: así dos personas a la vez no se pisan.
  return { ...crear(consultar), bloque: (fn) => enBloque(async (c) => { const t = crear(c); await t.filas('SELECT pg_advisory_xact_lock(4100)'); return fn(t); }) };
}

// La fecha es siempre la de España, aunque el servidor esté en otra zona.
export function hoy() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

const MESES = { mensual: 1, trimestral: 3, anual: 12 };

// «fin» es el primer día en que la cuota, o la pausa, ya no cuenta.
const vigente = (x, fecha) => x.inicio <= fecha && (!x.fin || x.fin > fecha);
export function mrrEn(cuotas, fecha, pausas = []) {
  const enPausa = new Set(pausas.filter((p) => vigente(p, fecha)).map((p) => p.cliente_id));
  let total = 0;
  for (const c of cuotas) {
    if (vigente(c, fecha) && !enPausa.has(c.cliente_id)) total += c.importe / MESES[c.periodicidad];
  }
  return Math.round(total);
}

// Doce puntos: el cierre de cada mes anterior y el día de hoy.
export function historialMrr(cuotas, fecha = hoy(), pausas = []) {
  const [a, m] = fecha.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const mes = new Date(Date.UTC(a, m - 12 + i, 1)).toISOString().slice(0, 7);
    const cierre = new Date(Date.UTC(a, m - 11 + i, 0)).toISOString().slice(0, 10);
    return { mes, importe: mrrEn(cuotas, i === 11 ? fecha : cierre, pausas) };
  });
}
