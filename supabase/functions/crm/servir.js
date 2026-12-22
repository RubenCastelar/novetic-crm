// Convierte peticiones web en llamadas a la API. No depende de dónde se ejecute.
import { crearApi, Fallo } from './api.js';

const MAXIMO = 5_000_000;

async function leerJson(req) {
  if (Number(req.headers.get('content-length')) > MAXIMO) throw new Fallo(413, 'Demasiados datos.');
  const t = await req.text();
  if (t.length > MAXIMO) throw new Fallo(413, 'Demasiados datos.');
  try {
    const v = JSON.parse(t || '{}');
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* se responde abajo */ }
  throw new Fallo(400, 'Datos no válidos.');
}

// «origenes»: las páginas desde las que se puede usar.
export function crearManejador(db, origenes) {
  const api = crearApi(db);
  return async (req) => {
    const origen = req.headers.get('origin');
    const cabeceras = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (origenes.includes(origen)) {
      Object.assign(cabeceras, { 'Access-Control-Allow-Origin': origen, 'Access-Control-Allow-Headers': 'content-type, x-ficha', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '86400' });
    }
    const responder = (estado, datos) => new Response(JSON.stringify(datos), { status: estado, headers: cabeceras });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
    try {
      if (origen && !origenes.includes(origen)) throw new Fallo(403, 'Origen no permitido.');
      const partes = decodeURIComponent(new URL(req.url).pathname).replace(/^.*?\/crm\//, '').split('/');
      const cuerpo = req.method === 'GET' ? {} : await leerJson(req);
      const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
      const r = await api(req.method, partes, cuerpo, req.headers.get('x-ficha'), ip);
      return responder(200, r.ficha === undefined ? r.datos : { ...r.datos, ficha: r.ficha });
    } catch (e) {
      if (e instanceof Fallo) return responder(e.estado, { error: e.message });
      console.error(e);
      return responder(500, { error: 'Algo ha fallado en el servidor.' });
    }
  };
}
