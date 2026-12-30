import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { envolver, historialMrr, mrrEn, hoy } from '../supabase/functions/crm/datos.js';
import { huella } from '../supabase/functions/crm/acceso.js';
import { crearManejador } from '../supabase/functions/crm/servir.js';

const ESQUEMA = ['0001_inicial', '0002_usuario', '0003_proyecto_potencial'].map((n) => readFileSync(new URL(`../supabase/migrations/${n}.sql`, import.meta.url), 'utf8')).join('\n');
const PAGINA = 'https://crm.test';

// Un Postgres de verdad en memoria y la misma API que corre en Supabase.
async function montar() {
  const pg = new PGlite({ parsers: { 20: Number } });
  await pg.exec('CREATE ROLE anon; CREATE ROLE authenticated; GRANT USAGE ON SCHEMA public TO anon, authenticated; ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO anon, authenticated;');
  await pg.exec(ESQUEMA);
  const lanzar = (c) => async (t, v) => (await c.query(t, v)).rows;
  const db = envolver(lanzar(pg), (fn) => pg.transaction((t) => fn(lanzar(t))));
  await db.filas('INSERT INTO instalacion VALUES (?)', huella('codigo'));
  const manejar = crearManejador(db, [PAGINA]);
  const persona = () => {
    let ficha = '';
    return async (metodo, ruta, cuerpo, extra = {}) => {
      const r = await manejar(new Request(`https://x.test/crm/${ruta}`, {
        method: metodo, headers: { ...(ficha && { 'x-ficha': ficha }), origin: PAGINA, ...extra },
        body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo ?? {}),
      }));
      const d = await r.json();
      if (d.ficha !== undefined) ficha = d.ficha;
      return { estado: r.status, ...d };
    };
  };
  return { pg, db, manejar, persona, cerrar: () => pg.close() };
}
const ADMIN = { nombre: 'Ana', usuario: 'ana', clave: 'clave-de-prueba-1', codigo: 'codigo' };

test('MRR: normaliza periodicidades y respeta inicio y fin', () => {
  const q = [
    { importe: 10000, periodicidad: 'mensual', inicio: '2026-01-15', fin: null },
    { importe: 30000, periodicidad: 'trimestral', inicio: '2026-03-01', fin: '2026-06-01' },
    { importe: 120000, periodicidad: 'anual', inicio: '2026-02-01', fin: null },
  ];
  assert.equal(mrrEn(q, '2026-01-14'), 0);
  assert.equal(mrrEn(q, '2026-03-01'), 30000);
  assert.equal(mrrEn(q, '2026-06-01'), 20000);
  const h = historialMrr(q, '2026-06-10');
  assert.equal(h.length, 12);
  assert.deepEqual([h[0].mes, h[11].mes], ['2025-07', '2026-06']);
  assert.deepEqual(h.slice(5).map((x) => x.importe), [0, 10000, 20000, 30000, 30000, 30000, 20000]);
});

test('acceso: configuración única, sesión, clave temporal y permisos', async () => {
  const { persona, cerrar } = await montar();
  try {
    const admin = persona();
    const nadie = persona();
    assert.equal((await nadie('GET', 'datos')).estado, 401);
    assert.equal((await admin('POST', 'configurar', { ...ADMIN, clave: 'corta' })).estado, 400);
    assert.equal((await admin('POST', 'configurar', ADMIN)).estado, 200);
    assert.equal((await nadie('POST', 'configurar', ADMIN)).estado, 403);
    assert.equal((await admin('POST', 'salir', {}, { origin: 'https://otro.test' })).estado, 403);

    assert.equal((await admin('POST', 'usuarios', { nombre: 'Leo', usuario: 'león pérez', rol: 'miembro' })).estado, 400);
    assert.equal((await admin('POST', 'usuarios', { nombre: 'Otra', usuario: 'Ana', rol: 'miembro' })).estado, 409);
    const { temporal } = await admin('POST', 'usuarios', { nombre: 'Leo', usuario: 'leo', rol: 'miembro' });
    const leo = persona();
    assert.equal((await leo('POST', 'entrar', { usuario: ' LEO ', clave: temporal })).estado, 200);
    assert.equal((await leo('GET', 'datos')).estado, 403);
    assert.equal((await leo('POST', 'perfil/clave', { actual: temporal, nueva: 'otra-clave-larga' })).estado, 200);
    const d = await leo('GET', 'datos');
    assert.equal(d.estado, 200);
    assert.ok(!JSON.stringify(d.usuarios).includes('"clave"'));
    assert.equal((await leo('POST', 'usuarios', { nombre: 'X', usuario: 'x1', rol: 'admin' })).estado, 403);

    const yo = d.usuarios.find((u) => u.rol === 'admin');
    assert.equal((await admin('PUT', `usuarios/${yo.id}`, { activo: 0 })).estado, 400);
    const otro = d.usuarios.find((u) => u.rol === 'miembro');
    assert.equal((await admin('PUT', `usuarios/${otro.id}`, { activo: 0 })).estado, 200);
    assert.equal((await leo('GET', 'datos')).estado, 401);
    assert.equal((await leo('POST', 'entrar', { usuario: 'leo', clave: 'otra-clave-larga' })).estado, 401);
  } finally { await cerrar(); }
});

test('acceso: bloquea tras diez fallos y exige el código inicial', async () => {
  const { persona, cerrar } = await montar();
  try {
    const p = persona();
    assert.equal((await p('POST', 'configurar', { ...ADMIN, codigo: 'otro' })).estado, 403);
    assert.equal((await p('POST', 'configurar', ADMIN)).estado, 200);
    const r = await Promise.all(Array.from({ length: 12 }, () => p('POST', 'entrar', { usuario: ADMIN.usuario, clave: 'mala' })));
    assert.equal(r.filter((x) => x.estado === 401).length, 10);
    assert.equal(r.filter((x) => x.estado === 429).length, 2);
  } finally { await cerrar(); }
});

test('datos: del potencial a la factura cobrada, y baja del cliente', async () => {
  const { persona, cerrar } = await montar();
  try {
    const p = persona();
    await p('POST', 'configurar', ADMIN);
    const pot = await p('POST', 'potenciales', { empresa: 'Uno', fase: 'nuevo', contactado: true, valor: 500000 });
    const cli = await p('POST', `potenciales/${pot.id}/convertir`);
    assert.equal((await p('POST', `potenciales/${pot.id}/convertir`)).estado, 400);
    const otro = await p('POST', 'clientes', { nombre: 'Dos', fase: 'marcha' });
    const pro = await p('POST', 'proyectos', { cliente_id: cli.id, nombre: 'Web', estado: 'en_curso', presupuesto: 100000 });
    const base = { concepto: 'Inicio', base: 50000, iva: 21, emision: '2026-01-01', vencimiento: '2026-01-31' };
    assert.equal((await p('POST', 'facturas', { ...base, cliente_id: otro.id, proyecto_id: pro.id })).estado, 400);
    const fac = await p('POST', 'facturas', { ...base, cliente_id: cli.id, proyecto_id: pro.id, numero: 'F-1' });
    assert.equal((await p('POST', 'facturas', { ...base, cliente_id: cli.id, numero: 'F-1' })).estado, 409);
    assert.equal((await p('PUT', `facturas/${fac.id}`, { cobro: '2026-02-01' })).estado, 200);
    assert.equal((await p('PUT', `facturas/${fac.id}`, { emision: null })).estado, 400);
    assert.equal((await p('PUT', `facturas/${fac.id}`, { emision: '2026-02-30' })).estado, 400);
    assert.equal((await p('DELETE', `clientes/${cli.id}`)).estado, 409);

    await p('POST', 'cuotas', { cliente_id: cli.id, concepto: 'Soporte', importe: 20000, periodicidad: 'mensual', inicio: '2026-01-01' });
    assert.equal((await p('GET', 'datos')).mrr, 20000);
    await p('PUT', `clientes/${cli.id}`, { fase: 'baja' });
    const d = await p('GET', 'datos');
    assert.equal(d.mrr, 0);
    assert.equal(d.cuotas[0].fin, hoy());
    assert.equal(d.facturas[0].cobro, '2026-02-01');
  } finally { await cerrar(); }
});

test('proyectos: para un potencial, y pasan al cliente al convertirlo', async () => {
  const { persona, cerrar } = await montar();
  try {
    const p = persona();
    await p('POST', 'configurar', ADMIN);
    const pot = await p('POST', 'potenciales', { empresa: 'Uno', fase: 'nuevo' });
    const otro = await p('POST', 'potenciales', { empresa: 'Dos', fase: 'nuevo' });
    const cli = await p('POST', 'clientes', { nombre: 'Tres', fase: 'marcha' });
    const base = { nombre: 'Web', estado: 'propuesto' };
    assert.equal((await p('POST', 'proyectos', { ...base, cliente_id: cli.id, potencial_id: pot.id })).estado, 400);
    const pro = await p('POST', 'proyectos', { ...base, potencial_id: pot.id });
    const ajeno = await p('POST', 'proyectos', { ...base, potencial_id: otro.id });
    const ver = async (id) => { const x = (await p('GET', 'datos')).proyectos.find((y) => y.id === id); return [x.cliente_id, x.potencial_id]; };
    assert.deepEqual(await ver(pro.id), [null, pot.id]);
    const nuevo = await p('POST', `potenciales/${pot.id}/convertir`);
    assert.deepEqual(await ver(pro.id), [nuevo.id, null]);
    assert.deepEqual(await ver(ajeno.id), [null, otro.id]);
    assert.equal((await p('DELETE', `potenciales/${otro.id}`)).estado, 200);
    assert.deepEqual(await ver(ajeno.id), [null, null]);
  } finally { await cerrar(); }
});

test('publicación: solo desde la página del CRM y sin lectura directa de las tablas', async () => {
  const { pg, manejar, persona, cerrar } = await montar();
  try {
    await persona()('POST', 'configurar', ADMIN);
    assert.equal((await persona()('GET', 'estado', null, { origin: 'https://otra.test' })).estado, 403);
    const previa = await manejar(new Request('https://x.test/crm/datos', { method: 'OPTIONS', headers: { origin: PAGINA } }));
    assert.equal(previa.headers.get('access-control-allow-origin'), PAGINA);
    const { rows } = await pg.query("SELECT relname, relrowsecurity FROM pg_class WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace");
    assert.equal(rows.length, 12);
    assert.ok(rows.every((x) => x.relrowsecurity));
    for (const rol of ['anon', 'authenticated']) {
      await pg.exec(`SET ROLE ${rol}`);
      for (const { relname } of rows) await assert.rejects(pg.query(`SELECT * FROM ${relname}`), /permission denied/);
      await pg.exec('RESET ROLE');
    }
  } finally { await cerrar(); }
});

test('importar: conserva cuentas y datos, y solo vale una vez', async () => {
  const { persona, cerrar } = await montar();
  try {
    const { cifrar } = await import('../supabase/functions/crm/acceso.js');
    const tablas = Object.fromEntries(['usuarios', 'clientes', 'cuotas', 'pausas', 'potenciales', 'proyectos', 'tareas', 'facturas', 'reuniones'].map((t) => [t, []]));
    tablas.usuarios.push({ id: 3, nombre: 'Ana', usuario: ADMIN.usuario, clave: await cifrar(ADMIN.clave), rol: 'admin', color: 1, activo: 1, cambiar_clave: 0 });
    tablas.clientes.push({ id: 8, nombre: 'Uno', fase: 'marcha', responsable_id: 3 });
    const p = persona();
    assert.equal((await p('POST', 'importar', { codigo: 'mal', tablas })).estado, 403);
    assert.equal((await p('POST', 'importar', { codigo: 'codigo', tablas })).cuenta.clientes, 1);
    assert.equal((await p('POST', 'importar', { codigo: 'codigo', tablas })).estado, 403);
    assert.equal((await p('POST', 'entrar', ADMIN)).estado, 200);
    assert.equal((await p('POST', 'clientes', { nombre: 'Dos', fase: 'marcha' })).id, 9);
  } finally { await cerrar(); }
});

test('clientes: cuota mensual, pausa sin perder historial y borrado completo', async () => {
  const { db, persona, cerrar } = await montar();
  try {
    const p = persona();
    await p('POST', 'configurar', ADMIN);
    const datos = () => p('GET', 'datos');
    const { id } = await p('POST', 'clientes', { nombre: 'Uno', fase: 'desarrollo', desde: '2026-01-10', cuota_mensual: 30000 });
    let d = await datos();
    assert.deepEqual([d.mrr, d.cuotas[0].inicio], [30000, '2026-01-10']);

    await p('PUT', `clientes/${id}`, { cuota_mensual: 40000 });
    d = await datos();
    assert.equal(d.mrr, 40000);
    assert.equal(d.cuotas.length, 2);
    assert.equal(d.historial[10].importe, 30000);
    await p('PUT', `clientes/${id}`, { cuota_mensual: 45000 }); // mismo día: corrige, no duplica
    assert.equal((await datos()).cuotas.length, 2);

    await p('PUT', `clientes/${id}`, { fase: 'pausa' });
    d = await datos();
    assert.deepEqual([d.mrr, d.historial[10].importe, d.pausas[0].fase_previa], [0, 30000, 'desarrollo']);
    await db.filas("UPDATE pausas SET inicio = '2026-02-01'");
    await p('PUT', `clientes/${id}`, { fase: 'desarrollo' });
    d = await datos();
    assert.deepEqual([d.mrr, d.historial[10].importe, d.pausas[0].fin], [45000, 0, hoy()]);

    await p('POST', 'cuotas', { cliente_id: id, concepto: 'Otra', importe: 1000, periodicidad: 'anual', inicio: '2026-01-01' });
    assert.equal((await p('PUT', `clientes/${id}`, { cuota_mensual: 1 })).estado, 400);

    const pro = await p('POST', 'proyectos', { cliente_id: id, nombre: 'Web', estado: 'en_curso' });
    await p('POST', 'facturas', { cliente_id: id, proyecto_id: pro.id, concepto: 'A', base: 100, iva: 21 });
    assert.equal((await p('DELETE', `clientes/${id}`)).estado, 409);
    assert.equal((await p('DELETE', `clientes/${id}`, { todo: true })).estado, 200);
    d = await datos();
    assert.deepEqual([d.clientes, d.cuotas, d.proyectos, d.facturas, d.pausas].map((x) => x.length), [0, 0, 0, 0, 0]);
  } finally { await cerrar(); }
});

test('proyectos: sin cliente, repositorio normalizado y tareas', async () => {
  const { persona, cerrar } = await montar();
  try {
    const p = persona();
    await p('POST', 'configurar', ADMIN);
    const { id } = await p('POST', 'proyectos', { nombre: 'Interno', estado: 'en_curso', repositorio: 'https://github.com/Ejemplo/mi.repo.git', responsable_id: 1 });
    const repo = async (v) => { const r = await p('PUT', `proyectos/${id}`, { repositorio: v }); return r.estado === 200 ? (await p('GET', 'datos')).proyectos[0].repositorio : r.estado; };
    assert.equal((await p('GET', 'datos')).proyectos[0].repositorio, 'Ejemplo/mi.repo');
    assert.equal(await repo('git@github.com:a/b.git'), 'a/b');
    assert.equal(await repo('github.com/a/b/tree/main'), 'a/b');
    assert.equal(await repo('a/b'), 'a/b');
    for (const malo of ['https://otro.test/a/b', 'javascript:alert(1)', 'solo']) assert.equal(await repo(malo), 400);

    const t = await p('POST', 'tareas', { proyecto_id: id, texto: 'Probar' });
    assert.equal((await p('PUT', `tareas/${t.id}`, { hecha: true, fecha: '2026-12-30' })).estado, 200);
    const tarea = async () => { const { hecha, estado } = (await p('GET', 'datos')).tareas[0]; return [hecha, estado]; };
    assert.deepEqual(await tarea(), [1, 'entregado']);
    await p('PUT', `tareas/${t.id}`, { hecha: false });
    assert.deepEqual(await tarea(), [0, 'en_curso']);
    await p('PUT', `tareas/${t.id}`, { estado: 'entregado' });
    await p('PUT', `tareas/${t.id}`, { texto: 'Otra' });
    assert.deepEqual(await tarea(), [1, 'entregado']);
    assert.equal((await p('PUT', `tareas/${t.id}`, { estado: 'cancelado' })).estado, 400);
    const suelta = await p('POST', 'tareas', { texto: 'Suelta', estado: 'revision' });
    assert.equal(suelta.estado, 200);
    assert.equal((await p('DELETE', `tareas/${suelta.id}`)).estado, 200);
    const cli = await p('POST', 'clientes', { nombre: 'Uno', fase: 'marcha' });
    const fac = { cliente_id: cli.id, proyecto_id: id, concepto: 'A', base: 1, iva: 21 };
    assert.equal((await p('POST', 'facturas', fac)).estado, 400);
    await p('PUT', `proyectos/${id}`, { cliente_id: cli.id });
    const f = await p('POST', 'facturas', fac);
    assert.equal(f.estado, 200);
    assert.equal((await p('DELETE', `proyectos/${id}`)).estado, 409);
    await p('DELETE', `facturas/${f.id}`);
    assert.equal((await p('DELETE', `proyectos/${id}`)).estado, 200);
    assert.equal((await p('GET', 'datos')).tareas.length, 0);
  } finally { await cerrar(); }
});
