// Rutas de la API. Todo lo que entra se valida aquí.
import { hoy, historialMrr, mrrEn } from './datos.js';
import { cifrar, comprobar, claveTemporal, abrirSesion, cerrarSesion, usuarioDe, huella, excedido, olvidar } from './acceso.js';

export class Fallo extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}
const mal = (m) => { throw new Fallo(400, m); };

const vacio = (v) => v === undefined || v === null || v === '';
const texto = (max = 200) => (v, n) => {
  if (typeof v !== 'string') mal(`${n}: valor no válido.`);
  if (v.trim().length > max) mal(`${n}: demasiado largo.`);
  return v.trim() || null;
};
const uno = (...op) => (v, n) => (op.includes(v) ? v : mal(`${n}: valor no válido.`));
const fecha = (v, n) => {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) mal(`${n}: fecha no válida.`);
  const d = new Date(`${v}T00:00:00Z`);
  if (isNaN(d) || d.toISOString().slice(0, 10) !== v) mal(`${n}: fecha no válida.`);
  return v;
};
const hora = (v, n) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : mal(`${n}: hora no válida.`));
const centimos = (v, n) => (Number.isSafeInteger(v) && v >= 0 && v <= 1e12 ? v : mal(`${n}: importe no válido.`));
const id = (v, n) => (Number.isSafeInteger(v) && v > 0 ? v : mal(`${n}: valor no válido.`));
const si = (v) => (v ? 1 : 0);
const correo = (v, n = 'Correo') => {
  const t = texto()(v, n);
  if (t && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) mal(`${n}: no parece un correo.`);
  return t?.toLowerCase() ?? null;
};
// Admite la dirección completa o «usuario/repositorio»; guarda lo segundo.
const repositorio = (v, n) => {
  const t = texto()(v, n);
  const m = t?.match(/^(?:(?:https?:\/\/)?(?:www\.)?github\.com\/|git@github\.com:)?([\w-]+\/[\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i);
  if (t && !m) mal(`${n}: escribe la dirección de GitHub o «usuario/repositorio».`);
  return m?.[1] ?? null;
};
const c = (etiqueta, valida, obligatorio = false) => ({ etiqueta, valida, obligatorio });

const notas = c('Notas', texto(5000));
const persona = {
  contacto: c('Contacto', texto()), email: c('Correo', correo), telefono: c('Teléfono', texto(40)),
  responsable_id: c('Responsable', id), notas,
};
export const ENTIDADES = {
  clientes: {
    nombre: c('Nombre', texto(), true), ...persona, desde: c('Cliente desde', fecha),
    fase: c('Fase', uno('incorporacion', 'desarrollo', 'marcha', 'pausa', 'baja'), true),
  },
  cuotas: {
    cliente_id: c('Cliente', id, true), concepto: c('Concepto', texto(), true), importe: c('Importe', centimos, true),
    periodicidad: c('Periodicidad', uno('mensual', 'trimestral', 'anual'), true),
    inicio: c('Empieza', fecha, true), fin: c('Termina', fecha),
  },
  potenciales: {
    empresa: c('Empresa', texto(), true), ...persona,
    fase: c('Fase', uno('nuevo', 'reunion', 'propuesta', 'negociacion', 'ganado', 'perdido'), true),
    contactado: c('Contactado', si), ultimo_contacto: c('Último contacto', fecha), valor: c('Valor', centimos),
    origen: c('Origen', texto()), proximo_paso: c('Próximo paso', texto()), proxima_fecha: c('Fecha del próximo paso', fecha),
  },
  proyectos: {
    cliente_id: c('Cliente', id), potencial_id: c('Potencial', id), repositorio: c('Repositorio', repositorio), responsable_id: c('Responsable', id), nombre: c('Nombre', texto(), true),
    estado: c('Estado', uno('propuesto', 'en_curso', 'revision', 'entregado', 'cancelado'), true),
    presupuesto: c('Presupuesto', centimos), inicio: c('Inicio', fecha), entrega: c('Entrega', fecha), notas,
  },
  tareas: {
    proyecto_id: c('Proyecto', id), estado: c('Fase', uno('propuesto', 'en_curso', 'revision', 'entregado')), texto: c('Tarea', texto(300), true), hecha: c('Hecha', si),
    responsable_id: c('Responsable', id), fecha: c('Fecha', fecha),
  },
  facturas: {
    cliente_id: c('Cliente', id, true), proyecto_id: c('Proyecto', id), numero: c('Número', texto(40)),
    concepto: c('Concepto', texto(), true), base: c('Base', centimos, true), iva: c('IVA', uno(0, 4, 10, 21), true),
    emision: c('Emisión', fecha), vencimiento: c('Vencimiento', fecha), cobro: c('Cobro', fecha),
  },
  reuniones: {
    titulo: c('Título', texto(), true), fecha: c('Fecha', fecha, true), hora_inicio: c('Empieza', hora, true),
    hora_fin: c('Termina', hora), lugar: c('Lugar', texto(500)), cliente_id: c('Cliente', id), potencial_id: c('Potencial', id), notas,
    asistentes: c('Asistentes', (v) => (Array.isArray(v) && v.length <= 100 && v.every((x) => Number.isSafeInteger(x)) ? JSON.stringify([...new Set(v)]) : mal('Asistentes: valor no válido.'))),
  },
};

function limpiar(entidad, cuerpo, parcial) {
  const fila = {};
  for (const [campo, def] of Object.entries(ENTIDADES[entidad])) {
    if (!(campo in cuerpo)) {
      if (!parcial && def.obligatorio) mal(`Falta: ${def.etiqueta.toLowerCase()}.`);
      continue;
    }
    const v = vacio(cuerpo[campo]) ? null : def.valida(cuerpo[campo], def.etiqueta);
    if (v === null && def.obligatorio) mal(`Falta: ${def.etiqueta.toLowerCase()}.`);
    fila[campo] = v;
  }
  if (fila.asistentes === null) fila.asistentes = '[]';
  if (fila.contactado === null) fila.contactado = 0;
  if (fila.hecha === null) fila.hecha = 0;
  return fila;
}

// En una tarea, estar hecha y estar en la fase Entregado es lo mismo.
function casarTarea(f, previo) {
  if (f.estado) f.hecha = si(f.estado === 'entregado');
  else {
    delete f.estado;
    if (f.hecha === 1) f.estado = 'entregado';
    else if (f.hecha === 0 && previo?.estado === 'entregado') f.estado = 'en_curso';
  }
}

// Reglas que dependen de varios campos o tablas.
async function coherencia(db, entidad, f, previo) {
  if (entidad === 'cuotas' && f.fin && f.fin < f.inicio) mal('La cuota no puede terminar antes de empezar.');
  if (entidad === 'reuniones') {
    if (f.hora_fin && f.hora_fin <= f.hora_inicio) mal('La reunión debe terminar después de empezar.');
  }
  if (['reuniones', 'proyectos'].includes(entidad) && f.cliente_id && f.potencial_id) mal('Elige un cliente o un potencial, no los dos.');
  if (entidad === 'facturas') {
    if (f.proyecto_id && (await db.una('SELECT cliente_id FROM proyectos WHERE id = ?', f.proyecto_id))?.cliente_id !== f.cliente_id) mal('Ese proyecto no es de este cliente.');
    if (f.vencimiento && f.emision && f.vencimiento < f.emision) mal('El vencimiento no puede ser anterior a la emisión.');
    if (f.cobro && !f.emision) mal('Pon la fecha de emisión antes de marcarla como cobrada.');
  }
  if (entidad === 'proyectos' && previo && f.cliente_id !== previo.cliente_id
    && (await db.una('SELECT 1 FROM facturas WHERE proyecto_id = ?', previo.id))) mal('Este proyecto ya tiene facturas; no puede cambiar de cliente.');
}

// La cuota mensual de la ficha del cliente. Si cambia, la anterior se cierra
// hoy y empieza otra, para que los meses pasados conserven su importe.
async function ponerCuota(db, clienteId, valor, desde) {
  const importe = vacio(valor) ? 0 : centimos(valor, 'Cuota mensual');
  const dia = hoy();
  const abiertas = await db.filas('SELECT * FROM cuotas WHERE cliente_id = ? AND (fin IS NULL OR fin > ?)', clienteId, dia);
  if (abiertas.length > 1 || (abiertas[0] && abiertas[0].periodicidad !== 'mensual')) mal('Este cliente tiene varias cuotas o una que no es mensual. Cámbialas en su ficha, en Cuotas.');
  const [actual] = abiertas;
  if ((actual?.importe ?? 0) === importe) return;
  if (actual && actual.inicio >= dia) {
    if (importe) await actualizar(db, 'cuotas', actual.id, { importe });
    else await db.filas('DELETE FROM cuotas WHERE id = ?', actual.id);
    return;
  }
  if (actual) await actualizar(db, 'cuotas', actual.id, { fin: dia });
  if (importe) await insertar(db, 'cuotas', { cliente_id: clienteId, concepto: actual?.concepto ?? 'Cuota mensual', importe, periodicidad: 'mensual', inicio: actual ? dia : desde ?? dia });
}

// Guarda desde cuándo está en pausa: ese tiempo no suma al MRR.
async function anotarPausa(db, clienteId, antes, ahora) {
  if (antes === ahora) return;
  if (ahora === 'pausa') await insertar(db, 'pausas', { cliente_id: clienteId, fase_previa: antes && antes !== 'baja' ? antes : 'marcha', inicio: hoy() });
  else if (antes === 'pausa') {
    await db.filas('DELETE FROM pausas WHERE cliente_id = ? AND fin IS NULL AND inicio >= ?', clienteId, hoy());
    await db.filas('UPDATE pausas SET fin = ? WHERE cliente_id = ? AND fin IS NULL', hoy(), clienteId);
  }
}

function traducir(e) {
  if (e instanceof Fallo) return e;
  if (e.code === '23505') return new Fallo(409, String(e.message).includes('numero') ? 'Ya hay una factura con ese número.' : 'Ese usuario ya existe.');
  if (e.code === '23503' || e.code === '22003') return new Fallo(409, 'No se puede: hay datos relacionados (proyectos o facturas) o algo que ya no existe.');
  return e;
}

async function insertar(db, entidad, f) {
  const k = Object.keys(f);
  return (await db.una(`INSERT INTO ${entidad} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')}) RETURNING id`, ...Object.values(f))).id;
}
async function actualizar(db, entidad, ident, f) {
  const k = Object.keys(f);
  if (k.length) await db.filas(`UPDATE ${entidad} SET ${k.map((x) => `${x} = ?`).join(',')} WHERE id = ?`, ...Object.values(f), ident);
}
async function buscar(db, entidad, ident) {
  const fila = Number.isSafeInteger(ident) && ident > 0 && ident < 2 ** 31 && await db.una(`SELECT * FROM ${entidad} WHERE id = ?`, ident);
  if (!fila) throw new Fallo(404, 'Ya no existe. Puede que alguien lo haya borrado.');
  return fila;
}

// Para estrenar el CRM con los datos de otra copia. El orden respeta las relaciones.
const TABLAS = ['usuarios', 'clientes', 'cuotas', 'pausas', 'potenciales', 'proyectos', 'tareas', 'facturas', 'reuniones'];

const publico = (u) => ({ id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol, color: u.color, activo: u.activo, cambiar_clave: u.cambiar_clave });
const claveValida = (v) => (typeof v === 'string' && v.length >= 10 && v.length <= 200 ? v : mal('La contraseña debe tener al menos 10 caracteres.'));

const usuarioValido = (v) => {
  const t = String(v ?? '').trim().toLowerCase();
  return /^[a-z0-9._-]{2,40}$/.test(t) ? t : mal('El usuario debe tener entre 2 y 40 letras sin acentos, números, puntos o guiones.');
};

export function crearApi(db) {
  const hayUsuarios = async (con = db) => Boolean(await con.una('SELECT 1 FROM usuarios LIMIT 1'));
  const quedaAdmin = async (con) => await con.una("SELECT 1 FROM usuarios WHERE rol = 'admin' AND activo = 1") || mal('Tiene que quedar al menos un administrador activo.');

  // Estrenar el CRM exige el código cuya huella está en «instalacion», y solo
  // vale mientras no haya ninguna cuenta.
  async function estrenar(codigo, ip, fn) {
    if (await excedido(db, `estrenar:${ip}`)) throw new Fallo(429, 'Demasiados intentos. Espera 15 minutos.');
    return db.bloque(async (con) => {
      if (await hayUsuarios(con)) throw new Fallo(403, 'El CRM ya está configurado.');
      if (!(await con.una('SELECT 1 FROM instalacion WHERE huella = ?', huella(String(codigo ?? ''))))) throw new Fallo(403, 'El código inicial no es correcto.');
      await con.filas('DELETE FROM instalacion');
      return fn(con);
    });
  }

  async function todo() {
    const r = { hoy: hoy() };
    for (const e of Object.keys(ENTIDADES)) r[e] = await db.filas(`SELECT * FROM ${e} ORDER BY id`);
    for (const m of r.reuniones) m.asistentes = JSON.parse(m.asistentes);
    r.usuarios = (await db.filas('SELECT * FROM usuarios ORDER BY nombre')).map(publico);
    r.pausas = await db.filas('SELECT * FROM pausas ORDER BY id');
    r.mrr = mrrEn(r.cuotas, r.hoy, r.pausas);
    r.historial = historialMrr(r.cuotas, r.hoy, r.pausas);
    return r;
  }

  // Devuelve { datos, ficha }: ficha nueva para abrir sesión, '' para cerrarla.
  async function atender(metodo, partes, cuerpo, ficha, ip = '') {
    const [recurso, ident, accion] = partes;
    const ruta = `${metodo} ${partes.join('/')}`;
    const yo = await usuarioDe(db, ficha);

    if (ruta === 'GET estado') return { datos: { configurado: Boolean(yo) || await hayUsuarios(), usuario: yo && publico(yo) } };

    if (ruta === 'POST configurar') {
      const nombre = texto(80)(cuerpo.nombre ?? '', 'Nombre') ?? mal('Falta: nombre.');
      const usuario = usuarioValido(cuerpo.usuario);
      const clave = claveValida(cuerpo.clave);
      return estrenar(cuerpo.codigo, ip, async (con) => ({ datos: {}, ficha: await abrirSesion(con, await insertar(con, 'usuarios', { nombre, usuario, clave: await cifrar(clave), rol: 'admin' })) }));
    }

    if (ruta === 'POST importar') {
      return estrenar(cuerpo.codigo, ip, async (con) => {
        const cuenta = {};
        for (const t of TABLAS) {
          const filas = cuerpo.tablas?.[t] ?? mal(`Falta la tabla ${t}.`);
          for (const fila of filas) {
            if (!Object.keys(fila).every((k) => /^[a-z_]+$/.test(k))) mal('Columna no válida.');
            await insertar(con, t, fila);
          }
          await con.filas(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), greatest((SELECT max(id) FROM ${t}), 1), EXISTS (SELECT 1 FROM ${t}))`);
          cuenta[t] = filas.length;
        }
        await quedaAdmin(con);
        return { datos: { cuenta } };
      });
    }

    if (ruta === 'POST entrar') {
      const usuario = String(cuerpo.usuario ?? '').trim().toLowerCase().slice(0, 200);
      const clave = String(cuerpo.clave ?? '').slice(0, 200);
      // Por usuario y conexión, para que nadie de fuera pueda dejar sin entrar a otro; y un tope por usuario.
      const cerca = `entrar:${usuario}|${ip}`;
      const lejos = `entrar:${usuario}`;
      if (await excedido(db, cerca) || await excedido(db, lejos, 100)) throw new Fallo(429, 'Demasiados intentos. Espera 15 minutos.');
      const u = await db.una('SELECT * FROM usuarios WHERE usuario = ? AND activo = 1', usuario);
      if (!(await comprobar(clave, u?.clave))) throw new Fallo(401, 'El usuario o la contraseña no son correctos.');
      await olvidar(db, cerca, lejos);
      return { datos: {}, ficha: await abrirSesion(db, u.id) };
    }

    if (ruta === 'POST salir') { await cerrarSesion(db, ficha); return { datos: {}, ficha: '' }; }

    if (!yo) throw new Fallo(401, 'Tu sesión ha terminado. Vuelve a entrar.');

    if (ruta === 'POST perfil/clave') {
      const k = `clave:${yo.id}`;
      const nueva = claveValida(cuerpo.nueva);
      if (await excedido(db, k)) throw new Fallo(429, 'Demasiados intentos. Espera 15 minutos.');
      if (!(await comprobar(String(cuerpo.actual ?? '').slice(0, 200), yo.clave))) throw new Fallo(400, 'La contraseña actual no es correcta.');
      await olvidar(db, k);
      if (nueva === cuerpo.actual) mal('Elige una contraseña distinta de la actual.');
      const clave = await cifrar(nueva);
      await actualizar(db, 'usuarios', yo.id, { clave, cambiar_clave: 0 });
      await db.filas('DELETE FROM sesiones WHERE usuario_id = ?', yo.id); // cierra los demás dispositivos
      return { datos: {}, ficha: await abrirSesion(db, yo.id) };
    }

    if (yo.cambiar_clave) throw new Fallo(403, 'Primero cambia la contraseña temporal.');

    if (ruta === 'GET datos') return { datos: await todo() };

    if (ruta === 'PUT perfil') {
      const nombre = texto(80)(cuerpo.nombre ?? '', 'Nombre') ?? mal('Falta: nombre.');
      const color = Number.isInteger(cuerpo.color) && cuerpo.color >= 0 && cuerpo.color < 6 ? cuerpo.color : yo.color;
      await actualizar(db, 'usuarios', yo.id, { nombre, color });
      return { datos: {} };
    }

    if (recurso === 'usuarios') {
      if (yo.rol !== 'admin') throw new Fallo(403, 'Solo un administrador puede gestionar el equipo.');
      if (metodo === 'POST' && !ident) {
        const nombre = texto(80)(cuerpo.nombre ?? '', 'Nombre') ?? mal('Falta: nombre.');
        const usuario = usuarioValido(cuerpo.usuario);
        const rol = uno('admin', 'miembro')(cuerpo.rol, 'Permisos');
        const temporal = claveTemporal();
        const color = (await db.una('SELECT count(*) n FROM usuarios')).n % 6;
        await insertar(db, 'usuarios', { nombre, usuario, rol, color, clave: await cifrar(temporal), cambiar_clave: 1 });
        return { datos: { temporal } };
      }
      const u = await buscar(db, 'usuarios', Number(ident));
      if (metodo === 'PUT' && !accion) {
        await db.bloque(async (db) => {
          const f = {};
          if ('rol' in cuerpo) f.rol = uno('admin', 'miembro')(cuerpo.rol, 'Permisos');
          if ('activo' in cuerpo) f.activo = si(cuerpo.activo);
          await actualizar(db, 'usuarios', u.id, f);
          await quedaAdmin(db);
          if (f.activo === 0) await db.filas('DELETE FROM sesiones WHERE usuario_id = ?', u.id);
        });
        return { datos: {} };
      }
      if (metodo === 'POST' && accion === 'restablecer') {
        if (u.id === yo.id) mal('Cambia tu contraseña desde tu perfil.');
        const temporal = claveTemporal();
        await actualizar(db, 'usuarios', u.id, { clave: await cifrar(temporal), cambiar_clave: 1 });
        await db.filas('DELETE FROM sesiones WHERE usuario_id = ?', u.id);
        await olvidar(db, `entrar:${u.usuario}`);
        return { datos: { temporal } };
      }
    }

    if (metodo === 'POST' && recurso === 'potenciales' && accion === 'convertir') {
      return db.bloque(async (db) => {
        const p = await buscar(db, 'potenciales', Number(ident));
        if (p.cliente_id) mal('Ya se convirtió en cliente.');
        const cliente = await insertar(db, 'clientes', {
          nombre: p.empresa, contacto: p.contacto, email: p.email, telefono: p.telefono,
          responsable_id: p.responsable_id, notas: p.notas, desde: hoy(), fase: 'incorporacion',
        });
        await actualizar(db, 'potenciales', p.id, { fase: 'ganado', cliente_id: cliente });
        await db.filas('UPDATE proyectos SET cliente_id = ?, potencial_id = NULL WHERE potencial_id = ?', cliente, p.id);
        return { datos: { id: cliente } };
      });
    }

    if (Object.hasOwn(ENTIDADES, recurso) && !accion) {
      if (metodo === 'POST' && !ident) {
        const f = limpiar(recurso, cuerpo, false);
        if (recurso === 'tareas') casarTarea(f);
        await coherencia(db, recurso, f);
        return db.bloque(async (db) => {
          const nuevo = await insertar(db, recurso, f);
          if (recurso === 'clientes') {
            await ponerCuota(db, nuevo, cuerpo.cuota_mensual, f.desde);
            await anotarPausa(db, nuevo, null, f.fase);
          }
          return { datos: { id: nuevo } };
        });
      }
      if (metodo === 'PUT' && ident) {
        return db.bloque(async (db) => {
          const previo = await buscar(db, recurso, Number(ident));
          const f = limpiar(recurso, cuerpo, true);
          if (recurso === 'tareas') casarTarea(f, previo);
          await coherencia(db, recurso, { ...previo, ...f }, previo);
          await actualizar(db, recurso, previo.id, f);
          if (recurso === 'clientes') {
            if ('cuota_mensual' in cuerpo) await ponerCuota(db, previo.id, cuerpo.cuota_mensual, null);
            if (f.fase) await anotarPausa(db, previo.id, previo.fase, f.fase);
          }
          // Un cliente de baja deja de sumar al MRR desde hoy.
          if (recurso === 'clientes' && f.fase === 'baja' && previo.fase !== 'baja') {
            await db.filas('UPDATE cuotas SET fin = greatest(inicio, ?) WHERE cliente_id = ? AND (fin IS NULL OR fin > ?)', hoy(), previo.id, hoy());
          }
          return { datos: {} };
        });
      }
      if (metodo === 'DELETE' && ident) {
        return db.bloque(async (db) => {
          const { id: borrar } = await buscar(db, recurso, Number(ident));
          // Con «todo», el cliente se borra junto con sus facturas y proyectos.
          if (recurso === 'clientes' && cuerpo.todo === true) {
            await db.filas('DELETE FROM facturas WHERE cliente_id = ?', borrar);
            await db.filas('DELETE FROM proyectos WHERE cliente_id = ?', borrar);
          }
          await db.filas(`DELETE FROM ${recurso} WHERE id = ?`, borrar);
          return { datos: {} };
        });
      }
    }
    throw new Fallo(404, 'No existe.');
  }

  return async (...args) => {
    try { return await atender(...args); } catch (e) { throw traducir(e); }
  };
}
