// Datos cargados y todo lo que se calcula a partir de ellos.
import { sumarDias, sumarMeses } from './util.js';

export const FASES = { incorporacion: ['Incorporación', 'azul'], desarrollo: ['En desarrollo', 'violeta'], marcha: ['En marcha', 'verde'], pausa: ['En pausa', 'ambar'], baja: ['Baja', ''] };
export const ETAPAS = { nuevo: ['Nuevo', ''], reunion: ['Reunión', 'azul'], propuesta: ['Propuesta', 'violeta'], negociacion: ['Negociación', 'ambar'], perdido: ['Perdido', 'rojo'], ganado: ['Ganado', 'verde'] };
export const ESTADOS = { propuesto: ['Ideación', 'azul'], en_curso: ['Desarrollo', 'violeta'], revision: ['Revisión', 'ambar'], entregado: ['Entregado', 'verde'], cancelado: ['Cancelado', ''] };
export const COBROS = { borrador: ['Sin emitir', ''], pendiente: ['Pendiente', 'ambar'], vencida: ['Vencida', 'rojo'], cobrada: ['Cobrada', 'verde'] };
export const PERIODOS = { mensual: ['Mensual', 1, 'mes'], trimestral: ['Trimestral', 3, 'trimestre'], anual: ['Anual', 12, 'año'] };

export const D = { yo: null };
export const de = (entidad, id) => D[entidad].find((x) => x.id === id);

export const total = (f) => f.base + Math.round((f.base * f.iva) / 100);
export const cobroDe = (f) => (!f.emision ? 'borrador' : f.cobro ? 'cobrada' : f.vencimiento && f.vencimiento < D.hoy ? 'vencida' : 'pendiente');
export const porCobrar = (f) => ['pendiente', 'vencida'].includes(cobroDe(f));
export const suma = (l, fn) => l.reduce((s, x) => s + fn(x), 0);

export const cuotaActiva = (c) => c.inicio <= D.hoy && (!c.fin || c.fin > D.hoy);
export const enPausa = (clienteId) => de('clientes', clienteId)?.fase === 'pausa';
export const cuotaDe = (clienteId) => Math.round(suma(D.cuotas.filter((c) => c.cliente_id === clienteId && cuotaActiva(c)), (c) => c.importe / PERIODOS[c.periodicidad][1]));
export const mrrDe = (clienteId) => (enPausa(clienteId) ? 0 : cuotaDe(clienteId));
// Cuotas abiertas; la ficha del cliente solo edita el caso sencillo: ninguna o una mensual.
export const cuotasAbiertas = (clienteId) => D.cuotas.filter((c) => c.cliente_id === clienteId && (!c.fin || c.fin > D.hoy));

// Los mismos doce puntos del historial de MRR (cierre de cada mes y hoy) para
// lo que estaba por cobrar y para los clientes que pagaban cuota.
const vigente = (x, fecha) => x.inicio <= fecha && (!x.fin || x.fin > fecha);
const puntos = () => D.historial.map(({ mes }, i) => (i === 11 ? D.hoy : sumarDias(`${sumarMeses(mes, 1)}-01`, -1)));
export const historialPendiente = () => puntos().map((d) => suma(D.facturas.filter((f) => f.emision && f.emision <= d && (!f.cobro || f.cobro > d)), total));
export const historialClientes = () => puntos().map((d) => new Set(D.cuotas.filter((c) => vigente(c, d) && !D.pausas.some((p) => p.cliente_id === c.cliente_id && vigente(p, d))).map((c) => c.cliente_id)).size);

// Para Inicio: los 6 eventos siguientes, con hasta 2 entregas o tareas atrasadas delante. Los
// cobros y seguimientos atrasados ya tienen su propio apartado allí.
export function proximas() {
  const ahora = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const todo = [...agenda()].flatMap(([dia, cosas]) => cosas.map((c) => ({ ...c, dia })))
    .sort((a, b) => (a.dia + (a.inicio ?? '')).localeCompare(b.dia + (b.inicio ?? '')));
  const tarde = todo.filter((c) => c.dia < D.hoy && ['entrega', 'tarea'].includes(c.tipo)).slice(-2);
  return [...tarde, ...todo.filter((c) => c.dia > D.hoy || (c.dia === D.hoy && (!c.inicio || (c.fin || c.inicio) >= ahora))).slice(0, 6 - tarde.length)];
}
export const pendientes = () => D.facturas.filter(porCobrar).sort((a, b) => (a.vencimiento ?? '9999').localeCompare(b.vencimiento ?? '9999'));
// De una reunión o de un proyecto: el cliente o el potencial.
export const conQuien = (r) => (r.cliente_id ? de('clientes', r.cliente_id)?.nombre : r.potencial_id ? de('potenciales', r.potencial_id)?.empresa : null);

export const abierto = (p) => !['entregado', 'cancelado'].includes(p.estado);
// Lo que falta va primero, por fecha; lo hecho, al final.
export const tareasDe = (proyectoId) => D.tareas.filter((t) => t.proyecto_id === proyectoId)
  .sort((a, b) => a.hecha - b.hecha || (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999') || a.id - b.id);

// Lo que hay en cada día: reuniones, cobros que vencen, próximos pasos con
// potenciales, y tareas y entregas de proyectos sin terminar. Lo ya resuelto no sale.
export function agenda() {
  const dias = new Map();
  const poner = (fecha, cosa) => { if (!fecha) return; if (!dias.has(fecha)) dias.set(fecha, []); dias.get(fecha).push({ ...cosa, atrasada: cosa.tipo !== 'reunion' && fecha < D.hoy, pasada: cosa.tipo === 'reunion' && fecha < D.hoy }); };
  for (const r of [...D.reuniones].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))) poner(r.fecha, { tipo: 'reunion', entidad: 'reuniones', id: r.id, inicio: r.hora_inicio, fin: r.hora_fin, linea: r.hora_inicio + (r.hora_fin ? ` – ${r.hora_fin}` : ''), corto: `${r.hora_inicio} ${r.titulo}`, texto: r.titulo, etiqueta: conQuien(r) ?? 'Interna', lugar: r.lugar, asistentes: r.asistentes });
  for (const f of D.facturas.filter(porCobrar)) poner(f.vencimiento, { tipo: 'cobro', entidad: 'facturas', id: f.id, etiqueta: 'Cobro', corto: `Cobro ${de('clientes', f.cliente_id).nombre}`, texto: de('clientes', f.cliente_id).nombre, importe: total(f) });
  for (const p of D.potenciales.filter((x) => !['ganado', 'perdido'].includes(x.fase))) poner(p.proxima_fecha, { tipo: 'paso', entidad: 'potenciales', id: p.id, etiqueta: 'Seguimiento', corto: p.proximo_paso ?? p.empresa, texto: p.proximo_paso ?? p.empresa, linea: p.proximo_paso && p.empresa, asistentes: p.responsable_id ? [p.responsable_id] : [] });
  for (const p of D.proyectos.filter(abierto)) poner(p.entrega, { tipo: 'entrega', ruta: `#/proyectos/${p.id}`, etiqueta: 'Entrega', corto: `Entrega ${p.nombre}`, texto: p.nombre, linea: conQuien(p), asistentes: p.responsable_id ? [p.responsable_id] : [] });
  for (const t of D.tareas.filter((x) => !x.hecha)) {
    const p = de('proyectos', t.proyecto_id);
    if (!p || abierto(p)) poner(t.fecha, { tipo: 'tarea', entidad: 'tareas', id: t.id, etiqueta: 'Tarea', corto: t.texto, texto: t.texto, linea: p?.nombre, asistentes: t.responsable_id ? [t.responsable_id] : [] });
  }
  return dias;
}
