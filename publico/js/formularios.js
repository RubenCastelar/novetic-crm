// Ventanas y formularios. Al editar solo se envían los campos cambiados,
// para no pisar lo que otra persona haya tocado a la vez.
import { h, api, aviso, aCentimos, deCentimos, sumarDias } from './util.js';
import { D, de, FASES, ETAPAS, ESTADOS, PERIODOS, abierto, cuotasAbiertas } from './modelo.js';
import { campoFecha } from './selector.js';
import { campoHora, campoDuracion, horarioInicial } from './hora.js';

const dialogo = document.getElementById('dialogo');
let sucio = false;
dialogo.addEventListener('input', (e) => { sucio = true; if (e.target.matches('textarea')) crecer(e.target); });
// Las notas ocupan lo que haga falta para leerse enteras; se desplaza la ventana, no el campo.
function crecer(t) {
  const arriba = dialogo.scrollTop;
  t.style.height = 'auto';
  t.style.height = `${t.scrollHeight + 2}px`;
  dialogo.scrollTop = arriba;
}
const puedeCerrar = () => !sucio || confirm('¿Salir sin guardar los cambios?');
dialogo.addEventListener('cancel', (e) => { if (!puedeCerrar()) e.preventDefault(); });
dialogo.addEventListener('mousedown', (e) => { if (e.target === dialogo && !dialogo.querySelector(':popover-open') && puedeCerrar()) dialogo.close(); });
dialogo.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]') && puedeCerrar()) dialogo.close(); });

const ops = (o) => Object.entries(o).map(([k, [n]]) => [k, n]);
const gente = (actual) => D.usuarios.filter((u) => u.activo || [actual].flat().includes(u.id));
const delCliente = (v) => D.proyectos.filter((p) => p.cliente_id === Number(v.cliente_id)).map((p) => [p.id, p.nombre]);
const listaClientes = (v) => D.clientes.filter((c) => c.fase !== 'baja' || c.id === v.cliente_id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((c) => [c.id, c.nombre]);

// [campo, etiqueta, tipo, extra]
const responsable = ['responsable_id', 'Responsable', 'lista', { vacio: 'Nadie', num: true, ops: (v) => gente(v.responsable_id).map((u) => [u.id, u.nombre]) }];
const contacto = [['contacto', 'Persona de contacto', 'text'], ['email', 'Correo', 'email'], ['telefono', 'Teléfono', 'tel'], responsable];
const notas = ['notas', 'Notas', 'area', { ancho: true }];
const clienteOblig = ['cliente_id', 'Cliente', 'lista', { vacio: 'Elige un cliente', num: true, req: true, ancho: true, ops: listaClientes }];

export const FORMAS = {
  clientes: { nombre: 'cliente', nuevo: () => ({ fase: 'incorporacion', desde: D.hoy, responsable_id: D.yo.id }), campos: [
    ['nombre', 'Nombre', 'text', { req: true, ancho: true }],
    ['fase', 'Fase', 'lista', { ops: () => ops(FASES), ayuda: 'En pausa no suma al MRR. Con Baja, sus cuotas terminan hoy.' }], ['desde', 'Cliente desde', 'date'],
    ['cuota_mensual', 'Cuota mensual sin IVA (€)', 'dinero', { ancho: true, ayuda: 'Suma al MRR y al ARR. Vacío si no paga cuota.' }], ...contacto, notas] },
  cuotas: { nombre: 'cuota', fem: true, nuevo: () => ({ periodicidad: 'mensual', inicio: D.hoy }), campos: [
    clienteOblig, ['concepto', 'Concepto', 'text', { req: true, ancho: true }],
    ['importe', 'Importe sin IVA (€)', 'dinero', { req: true }], ['periodicidad', 'Se cobra', 'lista', { ops: () => ops(PERIODOS) }],
    ['inicio', 'Empieza', 'date', { req: true }], ['fin', 'Termina', 'date', { ayuda: 'Vacío si sigue activa.' }]] },
  potenciales: { nombre: 'potencial', nuevo: () => ({ fase: 'nuevo', contactado: 0, responsable_id: D.yo.id }), campos: [
    ['empresa', 'Empresa', 'text', { req: true, ancho: true }],
    ['contactado', '¿Contactado?', 'opciones', { num: true, ops: [[1, 'Sí'], [0, 'No']] }], ['ultimo_contacto', 'Último contacto', 'date'],
    ['fase', 'Fase', 'lista', { ops: (v) => ops(ETAPAS).filter(([k]) => k !== 'ganado' || v.fase === 'ganado') }], ['valor', 'Valor estimado (€)', 'dinero'],
    ...contacto, ['proximo_paso', 'Próximo paso', 'text'], ['proxima_fecha', 'Para cuándo', 'date'], ['origen', 'Cómo llegó', 'text', { ancho: true }], notas] },
  proyectos: { nombre: 'proyecto', nuevo: () => ({ estado: 'en_curso', responsable_id: D.yo.id }), campos: [
    ['nombre', 'Nombre', 'text', { req: true, ancho: true }],
    ['con', 'Cliente o potencial', 'lista', { vacio: 'Ninguno', grupos: true }], responsable,
    ['repositorio', 'Repositorio de GitHub', 'text', { ancho: true, ayuda: 'La dirección completa o «usuario/repositorio».' }],
    ['estado', 'Fase', 'lista', { ops: () => ops(ESTADOS) }], ['entrega', 'Entrega estimada', 'date'],
    ['inicio', 'Inicio', 'date'], ['presupuesto', 'Presupuesto sin IVA (€)', 'dinero'], notas] },
  tareas: { nombre: 'tarea', fem: true, nuevo: () => ({ estado: 'propuesto' }), campos: [
    ['texto', 'Tarea', 'text', { req: true, ancho: true }],
    ['proyecto_id', 'Proyecto', 'lista', { vacio: 'Ninguno', num: true, ops: (v) => D.proyectos.filter((p) => abierto(p) || p.id === v.proyecto_id).map((p) => [p.id, p.nombre]) }],
    ['estado', 'Fase', 'lista', { ops: () => ops(ESTADOS).filter(([k]) => k !== 'cancelado') }], ['fecha', 'Para cuándo', 'date', { ayuda: 'Con fecha, sale en el calendario.' }], responsable] },
  facturas: { nombre: 'factura', fem: true, nuevo: () => ({ iva: 21, emision: D.hoy, vencimiento: sumarDias(D.hoy, 30) }), campos: [
    clienteOblig, ['proyecto_id', 'Proyecto', 'lista', { vacio: 'Sin proyecto', num: true, ancho: true, ops: delCliente }],
    ['concepto', 'Concepto', 'text', { req: true, ancho: true }],
    ['base', 'Importe sin IVA (€)', 'dinero', { req: true }], ['iva', 'IVA', 'lista', { num: true, ops: () => [21, 10, 4, 0].map((x) => [x, `${x} %`]) }],
    ['numero', 'Número', 'text'], ['emision', 'Emitida el', 'date', { ayuda: 'Vacío si aún no se ha emitido.' }],
    ['vencimiento', 'Vence el', 'date'], ['cobro', 'Cobrada el', 'date', { ayuda: 'Vacío si está pendiente.' }]] },
  reuniones: { nombre: 'reunión', fem: true, nuevo: ({ fecha = D.hoy }) => ({ fecha, ...horarioInicial(fecha === D.hoy), asistentes: [D.yo.id] }), campos: [
    ['titulo', 'Título', 'text', { req: true, ancho: true }], ['fecha', 'Día', 'date', { req: true, ancho: true }],
    ['hora_inicio', 'Empieza', 'time', { req: true }], ['hora_fin', 'Termina', 'time'], ['duracion', 'Duración', 'duracion'],
    ['con', 'Con', 'lista', { vacio: 'Interna', ancho: true, grupos: true }],
    ['lugar', 'Lugar o enlace', 'text', { ancho: true }],
    ['asistentes', 'Quién va', 'varios', { ancho: true, ops: (v) => gente(v.asistentes).map((u) => [u.id, u.nombre]) }], notas] },
};

const opcion = (actual) => ([v, n]) => h`<option value="${v}" ${String(v) === String(actual ?? '') && 'selected'}>${n}</option>`;
function control([campo, etiqueta, tipo, x = {}], v) {
  const val = v[campo];
  const req = x.req && 'required';
  const cl = `campo ${x.ancho ? 'ancho' : ''}`;
  const ayuda = x.ayuda && h`<span class="ayuda">${x.ayuda}</span>`;
  if (tipo === 'opciones' || tipo === 'varios') {
    const l = typeof x.ops === 'function' ? x.ops(v) : x.ops;
    const marcado = (k) => (tipo === 'varios' ? val?.includes(k) : k === val);
    return h`<fieldset class="${cl}"><legend>${etiqueta}</legend><div class="marcas">${l.map(([k, n]) => h`<label><input type="${tipo === 'varios' ? 'checkbox' : 'radio'}" name="${campo}" value="${k}" ${marcado(k) && 'checked'}><span>${n}</span></label>`)}</div></fieldset>`;
  }
  if (tipo === 'date') return h`<div class="${cl}">${campoFecha(campo, etiqueta, val, x.req)}${ayuda}</div>`;
  if (tipo === 'time') return h`<div class="${cl}">${campoHora(campo, etiqueta, val, x.req)}</div>`;
  if (tipo === 'duracion') return campoDuracion(v);
  let c;
  if (tipo === 'lista') {
    const cuerpo = x.grupos ? h`<optgroup label="Clientes">${listaClientes(v).map(([i, n]) => opcion(val)([`c${i}`, n]))}</optgroup>
      <optgroup label="Potenciales">${D.potenciales.filter((p) => !['ganado', 'perdido'].includes(p.fase) || p.id === v.potencial_id).map((p) => opcion(val)([`p${p.id}`, p.empresa]))}</optgroup>` : x.ops(v).map(opcion(val));
    c = h`<select name="${campo}" ${req}>${x.vacio && h`<option value="">${x.vacio}</option>`}${cuerpo}</select>`;
  } else if (tipo === 'area') c = h`<textarea name="${campo}" maxlength="5000">${val}</textarea>`;
  else if (tipo === 'dinero') c = h`<input name="${campo}" inputmode="decimal" autocomplete="off" value="${deCentimos(val)}" ${req}>`;
  else c = h`<input name="${campo}" type="${tipo}" autocomplete="off" value="${val}" ${req}>`;
  return h`<label class="${cl}"><span>${etiqueta}</span>${c}${ayuda}</label>`;
}

function leer(form, campos) {
  const fd = new FormData(form);
  const r = {};
  for (const [campo, etiqueta, tipo, x = {}] of campos) {
    if (tipo === 'duracion') continue; // solo ajusta la hora de fin
    if (tipo === 'varios') { r[campo] = fd.getAll(campo).map(Number); continue; }
    const v = (fd.get(campo) ?? '').trim();
    if (tipo === 'dinero') {
      r[campo] = aCentimos(v);
      if (Number.isNaN(r[campo])) throw new Error(`${etiqueta}: escribe un importe como 1.200,50.`);
    } else r[campo] = v === '' ? null : x.num ? Number(v) : v;
  }
  return r;
}

export function abrir(contenido) {
  dialogo.innerHTML = contenido;
  sucio = false;
  if (!dialogo.open) dialogo.showModal();
  dialogo.querySelectorAll('textarea').forEach(crecer);
}
export function cerrar() { sucio = false; dialogo.close(); }

// Envío común: bloquea el botón y enseña el error dentro de la ventana.
export function alEnviar(form, fn) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = form.querySelector('[type=submit]');
    const error = form.querySelector('.error');
    error.textContent = '';
    b.disabled = true;
    try { await fn(form); } catch (x) { error.textContent = x.message; } finally { b.disabled = false; }
  });
}

export function formulario(entidad, id, extra, recargar) {
  let F = FORMAS[entidad];
  const previo = id ? { ...de(entidad, id) } : { ...F.nuevo(extra), ...extra };
  if (['reuniones', 'proyectos'].includes(entidad)) previo.con = previo.cliente_id ? `c${previo.cliente_id}` : previo.potencial_id ? `p${previo.potencial_id}` : null;
  if (entidad === 'clientes' && id) {
    const abiertas = cuotasAbiertas(id);
    if (abiertas.length > 1 || (abiertas[0] && abiertas[0].periodicidad !== 'mensual')) F = { ...F, campos: F.campos.filter(([c]) => c !== 'cuota_mensual') };
    else previo.cuota_mensual = abiertas[0]?.importe ?? null;
  }
  const convertible = entidad === 'potenciales' && id && !previo.cliente_id;
  abrir(h`<form class="vent"><h2 id="dialogo-titulo">${id ? 'Editar' : F.fem ? 'Nueva' : 'Nuevo'} ${F.nombre}</h2>
    <div class="campos">${F.campos.map((c) => control(c, previo))}</div><p class="error" role="alert"></p>
    <div class="pievent">${id && h`<button type="button" class="btn borrar" data-borrar>${entidad === 'clientes' ? 'Eliminar' : 'Borrar'}</button>`}<div>${convertible && h`<button type="button" class="btn" data-convertir>Pasar a cliente</button>`}
    <button type="button" class="btn" data-cerrar>Cancelar</button><button type="submit" class="btn fuerte">Guardar</button></div></div></form>`);
  const form = dialogo.querySelector('form');
  if (!id) form.querySelector('input:not([type=hidden]):not([type=radio])')?.focus();
  const inicial = leer(form, F.campos);

  form.elements.cliente_id?.addEventListener('change', (e) => {
    const s = form.elements.proyecto_id;
    if (s) s.innerHTML = h`<option value="">Sin proyecto</option>${delCliente({ cliente_id: e.target.value }).map(opcion(null))}`;
  });
  // Poner una fecha de contacto implica que se le ha contactado.
  form.elements.ultimo_contacto?.addEventListener('change', (e) => { if (e.target.value) form.elements.contactado.value = '1'; });

  const guardar = async () => {
    let datos = leer(form, F.campos);
    if (id) datos = Object.fromEntries(Object.entries(datos).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(inicial[k])));
    if ('con' in datos) {
      const { con } = datos;
      delete datos.con;
      datos.cliente_id = con?.[0] === 'c' ? Number(con.slice(1)) : null;
      datos.potencial_id = con?.[0] === 'p' ? Number(con.slice(1)) : null;
    }
    if (!id || Object.keys(datos).length) await api(id ? 'PUT' : 'POST', id ? `${entidad}/${id}` : entidad, datos);
  };
  alEnviar(form, async () => { await guardar(); cerrar(); aviso('Guardado'); await recargar(); });

  const error = form.querySelector('.error');
  form.querySelector('[data-borrar]')?.addEventListener('click', async () => {
    if (entidad === 'clientes') return eliminarCliente(id, recargar);
    const aparte = entidad === 'cuotas' ? ' Desaparecerá también del historial de MRR. Si ha terminado, pon la fecha de fin.' : entidad === 'proyectos' ? ' Se borrarán también sus tareas.' : '';
    if (!confirm(`¿Borrar ${F.fem ? 'esta' : 'este'} ${F.nombre}? No se puede deshacer.${aparte}`)) return;
    try {
      await api('DELETE', `${entidad}/${id}`);
      cerrar();
      if (entidad === 'proyectos' && location.hash === `#/proyectos/${id}`) location.hash = '#/proyectos';
      aviso('Borrado');
      await recargar();
    } catch (x) { error.textContent = x.message; }
  });
  form.querySelector('[data-convertir]')?.addEventListener('click', async () => {
    try {
      await guardar();
      const r = await api('POST', `potenciales/${id}/convertir`);
      cerrar();
      await recargar();
      location.hash = `#/clientes/${r.id}`;
      aviso('Ya es cliente');
    } catch (x) { error.textContent = x.message; }
  });
}

// Enseña qué se va a borrar con el cliente antes de hacerlo.
export function eliminarCliente(id, recargar) {
  const c = de('clientes', id);
  const cuenta = (l, uno, varios) => l.length > 0 && `${l.length} ${l.length === 1 ? uno : varios}`;
  const suyos = (e) => D[e].filter((x) => x.cliente_id === id);
  const partes = [cuenta(suyos('cuotas'), 'cuota', 'cuotas'), cuenta(suyos('proyectos'), 'proyecto', 'proyectos'), cuenta(suyos('facturas'), 'factura', 'facturas')].filter(Boolean);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0];
  abrir(h`<form class="vent"><h2 id="dialogo-titulo">¿Eliminar ${c.nombre}?</h2>
    <p>${lista ? `Se borrará también lo suyo: ${lista}. Desaparecerá de la facturación y del historial de MRR.` : 'Se borrará su ficha.'} No se puede deshacer.</p>
    ${lista && c.fase !== 'baja' && h`<p class="suave aparte">Si solo ha dejado de ser cliente, edítalo y ponlo en Baja: conservas sus facturas.</p>`}
    <p class="error" role="alert"></p><div class="pievent"><div><button type="button" class="btn" data-cerrar autofocus>Cancelar</button><button type="submit" class="btn peligro">Eliminar</button></div></div></form>`);
  alEnviar(dialogo.querySelector('form'), async () => {
    await api('DELETE', `clientes/${id}`, { todo: true });
    cerrar();
    if (location.hash === `#/clientes/${id}`) location.hash = '#/clientes';
    aviso('Cliente eliminado');
    await recargar();
  });
}
