// Una función por pantalla. Devuelven HTML; las acciones están en app.js.
import { h, euros, fecha, ico, sumarDias, sumarMeses } from './util.js';
import { D, de, FASES, ETAPAS, ESTADOS, COBROS, PERIODOS, total, cobroDe, porCobrar, suma, mrrDe, cuotaDe, enPausa, cuotaActiva, historialPendiente, historialClientes, agenda, abierto, tareasDe, proximas, pendientes, conQuien } from './modelo.js';

export const ui = { calendario: 'semana', tipo: 'todo', dia: null, fase: 'activos', busca: '', cobros: 'proyectos', proyectos: 'todo', clientes: new Set() };

const pill = ([n, color]) => h`<span class="pill ${color && `p-${color}`}">${n}</span>`;
const iniciales = (n) => n.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
export const avatar = (u, mini) => u && h`<span class="av a${u.color} ${mini && 'mini'}" title="${u.nombre}" aria-label="${u.nombre}">${iniciales(u.nombre)}</span>`;
const nuevo = (entidad, texto, extra = {}) => h`<button class="btn fuerte" data-nuevo="${entidad}" data-extra="${JSON.stringify(extra)}">${ico('mas')}${texto}</button>`;
const anadir = (entidad, extra) => h`<button class="mas" data-nuevo="${entidad}" data-extra="${JSON.stringify(extra)}">${ico('mas')}Añadir</button>`;
const cab = (titulo, sub, acciones) => h`<div class="cab"><div><h1>${titulo}</h1>${sub && h`<p>${sub}</p>`}</div><div class="acciones">${acciones}</div></div>`;
const dato = (icono, nombre, valor, nota, clase, serie, barras) => h`<div class="panel dato"><div class="nombre">${ico(icono)}${nombre}</div><div class="valor num">${valor}</div><div class="nota ${clase}">${nota}</div>${serie && mini(serie, barras)}</div>`;
const vacio = (t) => h`<p class="vacio">${t}</p>`;
const seg = (clave, actual, ops, etiqueta) => h`<div class="seg" role="group" aria-label="${etiqueta}">${ops.map(([v, n]) => h`<button data-ui="${clave}" data-valor="${v}" aria-pressed="${v === actual}">${n}</button>`)}</div>`;

const filaReunion = (r) => h`<li><button class="fila" data-editar="reuniones" data-id="${r.id}">
  <span class="fecha"><b>${fecha(r.fecha, 'dia')}</b><span>${fecha(r.fecha, 'mes')}</span></span>
  <span class="crece"><span class="t">${r.titulo}</span><br><span class="suave peq">${r.hora_inicio}${r.hora_fin && ` – ${r.hora_fin}`}${conQuien(r) && ` · ${conQuien(r)}`}</span></span>
  ${r.asistentes.slice(0, 3).map((i) => avatar(de('usuarios', i), true))}</button></li>`;

// Lo que viene: reuniones, entregas, tareas, cobros y seguimientos.
const nombreDia = (d) => (d === D.hoy ? 'Hoy' : d === sumarDias(D.hoy, 1) ? 'Mañana' : fecha(d));
const NOMBRES = { reunion: 'Reunión', cobro: 'Cobro', paso: 'Seguimiento', entrega: 'Entrega', tarea: 'Tarea' };
const plazo = (d) => (d < D.hoy ? ['Atrasado', 'rojo'] : d === D.hoy ? ['Hoy', 'ambar'] : d <= sumarDias(D.hoy, 7) ? ['Esta semana', 'azul'] : ['Más adelante', '']);
const filaEvento = (c) => {
  const etiqueta = c.ruta ? 'a' : 'button';
  const reu = c.tipo === 'reunion';
  const sub = reu ? (c.etiqueta === 'Interna' ? 'Reunión interna' : `Reunión con ${c.etiqueta}`) : c.importe ? euros(c.importe) : c.linea;
  return h`<tr class="t-${c.tipo}"><td><${etiqueta} class="${reu ? 'conicono' : 'punteado'}" ${c.ruta ? h`href="${c.ruta}"` : h`data-editar="${c.entidad}" data-id="${c.id}"`}>${reu && h`<span class="icono">${ico('equipo')}</span>`}<span><span class="t">${c.texto}</span>${sub && h`<br><span class="suave peq">${sub}</span>`}</span></${etiqueta}></td>
    <td class="num izq">${nombreDia(c.dia)}${c.inicio && h`<br><b class="horas">${c.inicio}${c.fin && ` – ${c.fin}`}</b>`}</td><td class="sobra">${reu ? h`<span class="tipo-reu">${NOMBRES.reunion}</span>` : NOMBRES[c.tipo]}</td><td>${pill(plazo(c.dia))}</td><td class="sobra">${grupo(c.asistentes) || h`<span class="suave">–</span>`}</td></tr>`;
};

const cuando = (f) => {
  const e = cobroDe(f);
  if (e === 'cobrada') return `Cobrada el ${fecha(f.cobro)}`;
  if (e === 'borrador') return 'Sin emitir';
  if (!f.vencimiento) return 'Sin vencimiento';
  return `${e === 'vencida' ? 'Venció' : 'Vence'} el ${fecha(f.vencimiento)}`;
};
const filaPago = (f) => h`<li><div class="fila">
  <button class="crece" data-editar="facturas" data-id="${f.id}"><span class="t">${de('clientes', f.cliente_id).nombre}</span><br>
  <span class="peq ${cobroDe(f) === 'vencida' ? 'rojo' : 'suave'}">${cuando(f)}</span></button>
  <b class="num">${euros(total(f))}</b><button class="btn" data-cobrar="${f.id}" title="Marcar como cobrada hoy">${ico('hecho')}Cobrada</button></div></li>`;

// Curva suave que pasa por todos los puntos sin inventar subidas ni bajadas
// entre ellos (interpolación cúbica monótona).
function curva(p) {
  const n = p.length;
  const paso = p[1][0] - p[0][0];
  const d = p.slice(1).map(([, y], i) => (y - p[i][1]) / paso);
  const m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  const c = (x) => Number(x.toFixed(2));
  return `M${c(p[0][0])} ${c(p[0][1])}${p.slice(1).map(([x, y], i) => `C${c(p[i][0] + paso / 3)} ${c(p[i][1] + (m[i] * paso) / 3)} ${c(x - paso / 3)} ${c(y - (m[i + 1] * paso) / 3)} ${c(x)} ${c(y)}`).join('')}`;
}
const degradado = (id) => h`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop class="deg-a" offset="0"/><stop class="deg-b" offset="1"/></linearGradient></defs>`;

// Minigráfica de una tarjeta: solo enseña la tendencia, la cifra está al lado.
function mini(serie, barras) {
  const max = Math.max(...serie);
  if (!max) return null;
  if (barras) {
    return h`<svg class="mini-graf" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">${serie.slice(-6).map((v, i) => h`<rect x="${i * 17}" y="${38 - (v / max) * 36}" width="12" height="${(v / max) * 36 + 2}" rx="2"/>`)}</svg>`;
  }
  return h`<svg class="mini-graf" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="trazo" d="${curva(serie.map((v, i) => [(i * 100) / (serie.length - 1), 38 - (v / max) * 34]))}"/></svg>`;
}

// Reparto de los clientes por fase. Cada fase lleva siempre el color de su etiqueta.
function reparto(clientes) {
  const partes = Object.entries(FASES).filter(([k]) => k !== 'baja').map(([k, [n, color]]) => ({ k, n, color, v: clientes.filter((c) => c.fase === k).length })).filter((x) => x.v);
  const R = 70;
  const vuelta = 2 * Math.PI * R;
  const hueco = partes.length > 1 ? 3 : 0;
  let van = 0;
  return h`<div class="anillo"><svg viewBox="0 0 180 180" aria-hidden="true">${partes.map((x) => {
    const largo = (x.v / clientes.length) * vuelta;
    const arco = h`<circle class="p-${x.color}" cx="90" cy="90" r="${R}" stroke-dasharray="${largo - hueco} ${vuelta - largo + hueco}" stroke-dashoffset="${-van}"/>`;
    van += largo;
    return arco;
  })}</svg><p><span class="suave peq">Clientes</span><b class="num">${clientes.length}</b></p></div>
  <div class="leyenda">${partes.map((x) => h`<a class="p-${x.color}" href="#/clientes" data-ui="fase" data-valor="${x.k}">${x.n}: <b>${Math.round((x.v / clientes.length) * 100)} %</b></a>`)}</div>`;
}

// Se dibuja con el ancho real del hueco para que la letra no encoja.
export function dibujarGrafica() {
  const hueco = document.querySelector('[data-grafica]');
  if (hueco) hueco.innerHTML = grafica(D.historial, hueco.clientWidth);
}
function grafica(datos, W) {
  const max = Math.max(...datos.map((d) => d.importe));
  if (!max) return vacio('Aparecerá cuando un cliente tenga una cuota.');
  // Tope redondo para que la escala se lea bien.
  const pot = 10 ** Math.floor(Math.log10(max / 100));
  const tope = [1, 2, 2.5, 5, 10].map((x) => x * pot * 100).find((x) => x >= max);
  const [H, base, alto, izq] = [316, 284, 256, 64];
  const paso = (W - izq) / 12;
  const y = (v) => base - (v / tope) * alto;
  const p = datos.map((d, i) => [izq + i * paso + paso / 2, y(d.importe)]);
  const linea = `M${p.map(([x, y2]) => `${x} ${y2}`).join('L')}`;
  const [an, al] = [148, 56];
  return h`<svg class="graf" viewBox="0 0 ${W} ${H}" role="group" aria-label="MRR de los últimos doce meses">${degradado('area-mrr')}<defs><pattern id="rayas" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="raya" x1="0" x2="0" y1="0" y2="6"/></pattern></defs>
    <rect fill="url(#rayas)" x="${p[0][0]}" y="${base - alto}" width="${p[11][0] - p[0][0]}" height="${alto}"/><path class="tapa" d="${linea}V${base}H${p[0][0]}z"/>
    ${[0, 0.5, 1].map((q) => h`<line x1="${izq}" x2="${W}" y1="${y(tope * q)}" y2="${y(tope * q)}"/><text x="${izq - 12}" y="${y(tope * q) + 4}" text-anchor="end">${euros(tope * q)}</text>`)}
    <path fill="url(#area-mrr)" d="${linea}V${base}H${p[0][0]}z"/><path class="trazo" d="${linea}"/>
    ${datos.map((d, i) => {
      const [x, py] = p[i];
      const dif = i ? d.importe - datos[i - 1].importe : 0;
      const cambio = !i ? '' : dif ? `${dif > 0 ? '+' : '−'}${euros(Math.abs(dif))} en el mes` : 'Sin cambios';
      const tx = Math.max(izq, Math.min(x - an / 2, W - an));
      const ty = py - al - 14 >= 0 ? py - al - 14 : Math.min(py + 14, base - al);
      const nombre = fecha(`${d.mes}-01`, 'mesLargo');
      return h`<g class="mes-graf ${i === 11 && 'ult'}" tabindex="0" role="img" aria-label="${nombre}: ${euros(d.importe)}. ${cambio}"><rect class="zona" x="${izq + i * paso}" y="0" width="${paso}" height="${H}"/>
        <text x="${x}" y="${H - 8}" text-anchor="middle">${W < 520 ? fecha(`${d.mes}-01`, 'mes')[0].toUpperCase() : fecha(`${d.mes}-01`, 'mes')}</text>
        <line class="guia" x1="${x}" x2="${x}" y1="${base - alto}" y2="${base}"/><circle cx="${x}" cy="${py}" r="4"/>
        <g class="globo"><rect x="${tx}" y="${ty}" width="${an}" height="${al}" rx="13"/><text x="${tx + 14}" y="${ty + 22}">${nombre}</text><text class="cifra" x="${tx + 14}" y="${ty + 42}">${euros(d.importe)}</text></g></g>`;
    })}</svg>`;
}

const cambioDe = (ahora, antes, periodo) => {
  const dif = ahora - antes;
  if (!dif) return ['Sin cambios', ''];
  const pct = antes > 0 && new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'always' }).format(dif / antes);
  return [h`${ico(dif > 0 ? 'sube' : 'baja')}${pct || `${dif > 0 ? '+' : '−'}${euros(Math.abs(dif))}`} ${periodo}`, dif > 0 ? 'verde' : 'rojo'];
};

function inicio() {
  const cobrar = pendientes();
  const vencidas = cobrar.filter((f) => cobroDe(f) === 'vencida');
  const activos = D.clientes.filter((c) => c.fase !== 'baja');
  const serie = D.historial.map((x) => x.importe);
  const mes = cambioDe(D.mrr, serie[10], 'este mes');
  const anyo = cambioDe(D.mrr, serie[0], `desde ${fecha(`${D.historial[0].mes}-01`, 'soloMes')}`);
  const conCuota = historialClientes();
  const seguir = D.potenciales.filter((p) => p.proxima_fecha && p.proxima_fecha <= sumarDias(D.hoy, 7) && !['ganado', 'perdido'].includes(p.fase)).sort((a, b) => a.proxima_fecha.localeCompare(b.proxima_fecha));
  const prox = proximas();
  const crear = (entidad, icono, texto, extra = {}) => h`<button data-nuevo="${entidad}" data-extra="${JSON.stringify(extra)}"><span>${ico(icono)}</span>${texto}</button>`;
  return h`<div class="cab saludo"><div><h1>Hola de nuevo, ${D.yo.nombre.split(' ')[0]}</h1><p class="may">${fecha(D.hoy, 'larga')}</p></div>
    <div class="global"><label class="lupa">${ico('buscar')}<input class="buscar-todo" type="search" autocomplete="off" placeholder="Buscar clientes, proyectos, facturas…" aria-label="Buscar en todo el CRM"></label><div class="hallazgos" hidden></div></div></div>
  <h2 class="titsec">Destacados</h2>
  <div class="rejilla c4">
    ${dato('sube', 'MRR', euros(D.mrr), ...mes, serie)}
    ${dato('calendario', 'ARR', euros(D.mrr * 12), ...mes, serie)}
    ${dato('clientes', 'Clientes con cuota', conCuota[11], `${activos.length} ${activos.length === 1 ? 'cliente' : 'clientes'} en total`, '', conCuota, true)}
    ${dato('facturacion', 'Por cobrar', euros(suma(cobrar, total)), vencidas.length ? `${euros(suma(vencidas, total))} vencidos` : 'Nada vencido', vencidas.length ? 'rojo' : '', historialPendiente())}
  </div>
  <div class="rejilla c21">
    <section class="panel evolucion"><header><div><h2>Evolución del MRR</h2><p class="suave peq">Ingresos recurrentes al mes, últimos doce meses</p></div><span class="nota ${anyo[1]}">${anyo[0]}</span></header><div data-grafica></div></section>
    <section class="panel"><header><h2>Clientes por fase</h2><a class="mas" href="#/clientes">Ver todo</a></header>
      ${activos.length ? reparto(activos) : vacio('Todavía no hay clientes.')}</section>
  </div>
  <div class="rejilla c21">
    <section class="panel"><header><h2>${ico('reloj')}Próximos eventos</h2><a class="mas" href="#/calendario">Ver todo</a></header>
      ${prox.length ? h`<div class="tabla"><table class="eventos"><thead><tr><th>Evento</th><th>Fecha</th><th class="sobra">Tipo</th><th>Estado</th><th class="sobra">Quién</th></tr></thead><tbody>${prox.map(filaEvento)}</tbody></table></div>` : vacio('No hay nada previsto.')}</section>
    <div class="pila"><section class="panel"><h2>Acceso rápido</h2><p class="suave peq">Añade algo sin salir de Inicio</p>
      <div class="rapidos">${crear('clientes', 'clientes', 'Cliente')}${crear('potenciales', 'potenciales', 'Potencial')}${crear('proyectos', 'proyectos', 'Proyecto')}${crear('tareas', 'hecho', 'Tarea')}</div>
      <div class="dobles"><button class="btn" data-nuevo="facturas" data-extra="{}">Factura</button><button class="btn fuerte" data-nuevo="reuniones" data-extra="${JSON.stringify({ fecha: D.hoy })}">Reunión</button></div></section>
    ${seguir.length > 0 && h`<section class="panel"><header><h2>Potenciales por seguir</h2><a class="mas" href="#/potenciales">Ver todo</a></header>
    <ul class="lista">${seguir.map((p) => h`<li><button class="fila" data-editar="potenciales" data-id="${p.id}"><span class="crece"><span class="t">${p.empresa}</span><br><span class="suave peq">${p.proximo_paso ?? 'Próximo paso'}</span></span>
    <span class="peq ${p.proxima_fecha < D.hoy ? 'rojo' : 'suave'}">${p.proxima_fecha === D.hoy ? 'Hoy' : fecha(p.proxima_fecha)}</span></button></li>`)}</ul></section>`}</div>
  </div>
  <div class="rejilla">
    <section class="panel"><header><h2>Pagos pendientes</h2><a class="mas" href="#/facturacion">Ver todo</a></header>
      ${cobrar.length ? h`<ul class="lista">${cobrar.slice(0, 5).map(filaPago)}</ul>` : vacio('No hay nada por cobrar.')}</section>
  </div>`;
}

// Buscador de Inicio: mira en todo a la vez y enseña los ocho primeros.
export function hallazgos(texto) {
  const q = texto.trim().toLocaleLowerCase('es');
  if (!q) return null;
  const tiene = (...t) => t.some((x) => x?.toLocaleLowerCase('es').includes(q));
  const cliente_ = (id) => de('clientes', id)?.nombre;
  const l = [
    ...D.clientes.filter((c) => tiene(c.nombre, c.contacto, c.email)).map((c) => ['Cliente', c.nombre, `#/clientes/${c.id}`]),
    ...D.potenciales.filter((p) => tiene(p.empresa, p.contacto, p.email)).map((p) => ['Potencial', p.empresa, 'potenciales', p.id]),
    ...D.proyectos.filter((p) => tiene(p.nombre, conQuien(p))).map((p) => ['Proyecto', p.nombre, `#/proyectos/${p.id}`]),
    ...D.tareas.filter((t) => tiene(t.texto)).map((t) => ['Tarea', t.texto, 'tareas', t.id]),
    ...D.facturas.filter((f) => tiene(f.concepto, f.numero, cliente_(f.cliente_id))).map((f) => ['Factura', f.concepto, 'facturas', f.id]),
    ...D.reuniones.filter((r) => tiene(r.titulo, conQuien(r))).map((r) => ['Reunión', `${r.titulo} · ${fecha(r.fecha)}`, 'reuniones', r.id]),
  ].slice(0, 8);
  return l.length ? h`${l.map(([tipo, t, a, id]) => (id ? h`<button data-editar="${a}" data-id="${id}"><span>${t}</span><span class="suave peq">${tipo}</span></button>` : h`<a href="${a}"><span>${t}</span><span class="suave peq">${tipo}</span></a>`))}` : vacio('No hay nada con ese texto.');
}
// Avisos del menú: lo que está fuera de plazo en cada apartado.
export const avisos = () => ({
  facturacion: D.facturas.filter((f) => cobroDe(f) === 'vencida').length,
  proyectos: D.proyectos.filter((p) => abierto(p) && p.entrega && p.entrega < D.hoy).length + D.tareas.filter((t) => !t.hecha && t.fecha && t.fecha < D.hoy).length,
});

const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const TIPOS = { todo: 'Todo', reunion: 'Reuniones', cobro: 'Cobros', paso: 'Seguimientos', tarea: 'Tareas', entrega: 'Entregas' };
export const lunesDe = (d) => sumarDias(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));
const cuantas = (l) => (l.length ? `${l.length} ${l.length === 1 ? 'cosa' : 'cosas'}` : 'nada');

// De un enlace de videollamada basta con el sitio.
const sitio = (l) => { const u = /^https?:\/\//i.test(l ?? '') && URL.parse(l); return u ? u.hostname.replace(/^www\./, '') : l; };
const grupo = (ids) => ids?.length > 0 && h`<span class="grupo">${ids.slice(0, 3).map((i) => avatar(de('usuarios', i), true))}${ids.length > 3 && h`<span class="peq">+${ids.length - 3}</span>`}</span>`;
const cosa = (c) => h`<${c.ruta ? 'a' : 'button'} class="cosa t-${c.tipo} ${c.pasada && 'pasada'}" ${c.ruta ? h`href="${c.ruta}"` : h`data-editar="${c.entidad}" data-id="${c.id}"`}>
  <span class="t">${c.texto}</span>${(c.importe || c.linea) && h`<span class="detalle">${c.importe ? euros(c.importe) : c.linea}</span>`}${grupo(c.asistentes)}
  <span class="base">${c.lugar && h`<span class="detalle">${sitio(c.lugar)}</span>`}<span class="etiqueta">${c.etiqueta}</span>${c.atrasada && h`<span class="etiqueta tarde">Atrasado</span>`}</span></${c.ruta ? 'a' : 'button'}>`;

const minutos = (hhmm) => { const [a, b] = hhmm.split(':').map(Number); return a * 60 + b; };

// Un punto de la línea de tiempo. En lo de hoy, data-tramo dice de qué minuto a
// qué minuto dura, y app.js destaca lo que está pasando ahora.
const hito = (c, d) => {
  const sub = c.tipo === 'reunion' ? [c.etiqueta !== 'Interna' && c.etiqueta, sitio(c.lugar)].filter(Boolean).join(' · ') : c.importe ? euros(c.importe) : c.linea;
  const ini = c.inicio && minutos(c.inicio);
  const etiqueta = c.ruta ? 'a' : 'button';
  return h`<li class="hito t-${c.tipo} ${c.pasada && 'pasada'}" ${c.inicio && d === D.hoy && h`data-tramo="${ini},${c.fin ? minutos(c.fin) : ini + 60}"`}>
    <${etiqueta} class="evento" ${c.ruta ? h`href="${c.ruta}"` : h`data-editar="${c.entidad}" data-id="${c.id}"`}>
      <span class="linea1"><span class="t">${c.texto}</span><span class="hora">${c.inicio ?? c.etiqueta}</span></span>
      ${c.inicio && h`<span class="detalle enmarcha">Ahora${c.fin && `, hasta las ${c.fin}`}</span>`}
      ${sub && h`<span class="detalle">${sub}</span>`}${c.atrasada && h`<span class="detalle rojo">Atrasado</span>`}${grupo(c.asistentes)}</${etiqueta}></li>`;
};

// Cada día con su línea de tiempo: primero lo que no tiene hora. Un día sin nada
// se queda en blanco. En pantallas estrechas solo se ve el elegido (estilos.css).
function semana(dias) {
  const lunes = lunesDe(ui.dia);
  const siete = DIAS.map((n, i) => { const d = sumarDias(lunes, i); const l = dias.get(d) ?? []; return { n, d, l: [...l.filter((c) => !c.inicio), ...l.filter((c) => c.inicio)] }; });
  return h`<div class="cabdias">${siete.map(({ n, d, l }) => h`<button class="${d === D.hoy && 'hoy'} ${l.length > 0 && 'con'}" data-ui="dia" data-valor="${d}" aria-pressed="${d === ui.dia}" aria-label="${fecha(d, 'larga')}, ${cuantas(l)}"><span>${n}</span><b>${Number(d.slice(8))}</b></button>`)}</div>
  <div class="semana">${siete.map(({ d, l }) => h`<section class="${d === ui.dia && 'elegida'}" aria-label="${fecha(d, 'larga')}">${l.length > 0 && h`<ol class="tiempo">${l.map((c) => hito(c, d))}</ol>`}
    <button class="redondo otra" data-nuevo="reuniones" data-extra="${JSON.stringify({ fecha: d })}" aria-label="Añadir reunión el ${fecha(d, 'larga')}">${ico('mas')}</button></section>`)}</div>`;
}

// Al buscar se mira en todas las fechas: primero lo que viene, después lo pasado.
function resultados(dias) {
  const l = [...dias].map(([d, cosas]) => [d, cosas.filter((c) => casa(c.texto, c.linea, c.etiqueta, c.lugar))]).filter(([, cosas]) => cosas.length);
  const orden = [...l.filter(([d]) => d >= D.hoy).sort(([a], [b]) => a.localeCompare(b)), ...l.filter(([d]) => d < D.hoy).sort(([a], [b]) => b.localeCompare(a))].slice(0, 40);
  return orden.length ? h`<div class="resultados">${orden.map(([d, cosas]) => h`<section><h3 class="may">${fecha(d, 'larga')}${!d.startsWith(D.hoy.slice(0, 4)) && ` de ${d.slice(0, 4)}`}</h3>${cosas.map(cosa)}</section>`)}</div>` : vacio('No se ha encontrado nada.');
}

function mes(dias) {
  const ym = ui.dia.slice(0, 7);
  const primero = lunesDe(`${ym}-01`);
  const ultimo = sumarDias(`${sumarMeses(ym, 1)}-01`, -1);
  const celdas = [];
  for (let d = primero; d <= sumarDias(lunesDe(ultimo), 6); d = sumarDias(d, 1)) celdas.push(d);
  const elegido = dias.get(ui.dia) ?? [];
  return h`<div class="cal"><div class="mes">${DIAS.map((d) => h`<div class="ds">${d}</div>`)}
    ${celdas.map((d) => {
      const l = dias.get(d) ?? [];
      return h`<button class="dia ${!d.startsWith(ym) && 'fuera'} ${d === D.hoy && 'hoy'}" data-ui="dia" data-valor="${d}" aria-pressed="${d === ui.dia}" aria-label="${fecha(d, 'larga')}, ${cuantas(l)}">
        <span class="n">${Number(d.slice(8))}</span>${l.slice(0, l.length > 3 ? 2 : 3).map((c) => h`<span class="ev t-${c.tipo}">${c.corto}</span>`)}${l.length > 3 && h`<span class="ev">${l.length - 2} más</span>`}</button>`;
    })}</div>
  <aside class="deldia"><h2 class="may">${fecha(ui.dia, 'larga')}</h2>${elegido.map(cosa)}</aside></div>`;
}

function anual(dias) {
  const a = ui.dia.slice(0, 4);
  return h`<div class="anual">${Array.from({ length: 12 }, (_, i) => `${a}-${String(i + 1).padStart(2, '0')}`).map((ym) => {
    const hueco = (new Date(`${ym}-01T00:00:00Z`).getUTCDay() + 6) % 7;
    const n = Number(sumarDias(`${sumarMeses(ym, 1)}-01`, -1).slice(8));
    return h`<section><h3><button data-ui="irmes" data-valor="${ym}-01"><span class="may">${fecha(`${ym}-01`, 'soloMes')}</span></button></h3><div class="minimes">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => h`<span>${d}</span>`)}${Array.from({ length: hueco }, () => h`<i></i>`)}
      ${Array.from({ length: n }, (_, k) => `${ym}-${String(k + 1).padStart(2, '0')}`).map((d) => {
        const l = dias.get(d) ?? [];
        return h`<button data-ui="irdia" data-valor="${d}" class="${d === D.hoy && 'hoy'} ${l.length > 0 && 'con'} ${l.some((c) => c.atrasada) && 'tarde'}" title="${l.length > 0 && l.map((c) => c.corto).join('\n')}" aria-label="${fecha(d, 'larga')}, ${cuantas(l)}">${Number(d.slice(8))}</button>`;
      })}</div></section>`;
  })}</div>`;
}

function titulo() {
  if (ui.calendario === 'anual') return ui.dia.slice(0, 4);
  if (ui.calendario === 'mes') return fecha(`${ui.dia.slice(0, 7)}-01`, 'mesLargo');
  return ui.dia === D.hoy ? 'Hoy' : fecha(ui.dia, 'semana');
}

function calendario() {
  ui.dia ??= D.hoy;
  const todo = agenda();
  const dias = ui.tipo === 'todo' ? todo : new Map([...todo].map(([d, l]) => [d, l.filter((c) => c.tipo === ui.tipo)]));
  const buscando = Boolean(ui.busca.trim());
  const periodo = { semana: ['Semana anterior', 'Semana siguiente'], mes: ['Mes anterior', 'Mes siguiente'], anual: ['Año anterior', 'Año siguiente'] }[ui.calendario];
  return h`<div class="cab cabcal"><div class="periodo"><div>${ui.calendario === 'semana' && h`<p>${fecha(ui.dia, 'completa')}</p>`}<h1 class="may">${titulo()}</h1></div>
      <button class="flecha" data-ui="paso" data-valor="-1" aria-label="${periodo[0]}">${ico('izq')}</button><button class="flecha" data-ui="paso" data-valor="1" aria-label="${periodo[1]}">${ico('der')}</button>
      ${ui.dia !== D.hoy && h`<button class="btn contorno" data-ui="hoy" data-valor="hoy">Hoy</button>`}</div>
    <div class="acciones">${seg('calendario', ui.calendario, [['semana', 'Semana'], ['mes', 'Mes'], ['anual', 'Año']], 'Vista')}${nuevo('reuniones', 'Reunión', { fecha: ui.dia })}</div></div>
  <div class="filtros"><div class="pildoras" role="group" aria-label="Qué se muestra">${Object.entries(TIPOS).map(([t, n]) => h`<button class="t-${t}" data-ui="tipo" data-valor="${t}" aria-pressed="${t === ui.tipo}">${t === ui.tipo && ico('hecho')}${n}</button>`)}</div>
    <label class="lupa">${ico('buscar')}<input class="buscar" type="search" placeholder="Buscar" aria-label="Buscar en el calendario" value="${ui.busca}"></label></div>
  <section class="panel calendario">${buscando ? resultados(dias) : { semana, mes, anual }[ui.calendario](dias)}</section>`;
}

const accionesCliente = (c) => {
  const boton = (icono, texto, datos) => h`<button class="btn ${icono === 'borrar' && 'borrar'}" ${datos}>${ico(icono)}${texto}</button>`;
  return h`${boton('editar', 'Editar', h`data-editar="clientes" data-id="${c.id}"`)}
    ${c.fase === 'pausa' ? boton('reanudar', 'Reanudar', h`data-accion="reanudar" data-id="${c.id}"`) : c.fase !== 'baja' && boton('pausa', 'Pausar', h`data-accion="pausar" data-id="${c.id}"`)}
    ${boton('borrar', 'Eliminar', h`data-accion="eliminar" data-id="${c.id}"`)}`;
};
const pendienteDe = (fs) => suma(fs.filter(porCobrar), total);
const casa = (...t) => t.some((x) => x?.toLocaleLowerCase('es').includes(ui.busca.trim().toLocaleLowerCase('es')));

function clientes(id) {
  if (id) return cliente(Number(id));
  const lista = D.clientes.filter((c) => (ui.fase === 'activos' ? c.fase !== 'baja' : c.fase === ui.fase) && casa(c.nombre, c.contacto))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return h`${cab('Clientes', null, nuevo('clientes', 'Cliente'))}
  ${D.clientes.length ? h`<div class="filtros">${seg('fase', ui.fase, [['activos', 'Activos'], ...Object.entries(FASES).map(([k, [n]]) => [k, n])], 'Fase')}
    <input class="buscar" type="search" placeholder="Buscar" aria-label="Buscar clientes" value="${ui.busca}"></div>
  ${lista.length ? h`<div class="clientes">${lista.map(tarjetaCliente)}</div>` : h`<section class="panel">${vacio('Ningún cliente coincide.')}</section>`}`
    : h`<section class="panel vacio grande"><strong>Todavía no hay clientes</strong>Añade el primero, o convierte un potencial cuando lo ganes.<br>${nuevo('clientes', 'Cliente')}</section>`}`;
}

const contactoDe = (c) => [['Contacto', c.contacto], ['Correo', c.email && h`<a class="enlace" href="mailto:${c.email}">${c.email}</a>`], ['Teléfono', c.telefono && h`<a class="enlace" href="tel:${c.telefono.replace(/\s/g, '')}">${c.telefono}</a>`], ['Responsable', de('usuarios', c.responsable_id)?.nombre], ['Cliente desde', fecha(c.desde)]].filter(([, v]) => v);
const datosCliente = (c) => h`<dl class="ficha-datos">${contactoDe(c).map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${c.notas && h`<p class="notas">${c.notas}</p>`}`;
const titulillo = (texto, n) => h`<h2>${texto}${n > 0 && h` <span class="cuenta">${n}</span>`}</h2>`;
const filaCuota = (q) => h`<li><button class="fila" data-editar="cuotas" data-id="${q.id}"><span class="crece"><span class="t">${q.concepto}</span><br><span class="suave peq">${cuotaActiva(q) ? `Desde el ${fecha(q.inicio)}` : q.inicio > D.hoy ? `Empieza el ${fecha(q.inicio)}` : `Terminó el ${fecha(q.fin)}`}</span></span>
    <span class="num ${!cuotaActiva(q) && 'suave'}">${euros(q.importe)} / ${PERIODOS[q.periodicidad][2]}</span></button></li>`;
const filaProyecto = (p) => h`<li><a class="fila" href="#/proyectos/${p.id}"><span class="crece"><span class="t">${p.nombre}</span><br><span class="suave peq">${p.entrega && abierto(p) ? `Entrega el ${fecha(p.entrega)}` : p.presupuesto !== null ? euros(p.presupuesto) : 'Sin presupuesto'}</span></span>${pill(ESTADOS[p.estado])}</a></li>`;
const filaFactura = (f) => h`<li><button class="fila" data-editar="facturas" data-id="${f.id}"><span class="crece"><span class="t">${f.concepto}</span><br><span class="peq ${cobroDe(f) === 'vencida' ? 'rojo' : 'suave'}">${cuando(f)}</span></span><b class="num">${euros(total(f))}</b></button></li>`;
const notaPausa = (c) => {
  const desde = D.pausas.find((p) => p.cliente_id === c.id && !p.fin)?.inicio;
  return c.fase === 'pausa' && h`<p class="nota-pausa">En pausa${desde && ` desde el ${fecha(desde)}`}. Sus cuotas no suman al MRR ni al ARR.</p>`;
};
const suyos = (entidad, id) => D[entidad].filter((x) => x.cliente_id === id);

// Un cliente en la lista: la cabecera entera lo despliega. app.js recuerda cuáles
// están abiertos en ui.clientes.
function tarjetaCliente(c) {
  const [cuotas, pros, facs] = ['cuotas', 'proyectos', 'facturas'].map((e) => suyos(e, c.id));
  const debe = pendienteDe(facs);
  const vencido = facs.some((f) => cobroDe(f) === 'vencida');
  const reus = suyos('reuniones', c.id).filter((r) => r.fecha >= D.hoy).sort((a, b) => (a.fecha + a.hora_inicio).localeCompare(b.fecha + b.hora_inicio));
  const resp = de('usuarios', c.responsable_id);
  const dt = (nombre, valor, clase = '') => h`<span class="cli-dato ${clase}"><span class="peq suave">${nombre}</span><span>${valor}</span></span>`;
  const apartado = (texto, l, entidad, fila, nada) => h`<section><header>${titulillo(texto, l.length)}${anadir(entidad, { cliente_id: c.id })}</header>
    ${l.length ? h`<ul class="lista">${l.slice(0, 4).map((x) => fila(x))}</ul>${l.length > 4 && h`<a class="enlace peq" href="#/clientes/${c.id}">Ver ${l.length - 4} más</a>`}` : vacio(nada)}</section>`;
  // Primero lo que falta por cobrar, empezando por lo que antes vence.
  const orden = [...facs].sort((a, b) => porCobrar(b) - porCobrar(a) || (porCobrar(a) ? (a.vencimiento ?? '9999').localeCompare(b.vencimiento ?? '9999') : 0) || (b.emision ?? '9999').localeCompare(a.emision ?? '9999') || b.id - a.id);
  return h`<details class="panel cli" data-cliente="${c.id}" ${ui.clientes.has(c.id) && 'open'}>
    <summary><span class="cli-nombre"><span class="t">${c.nombre}</span>${c.contacto && h`<span class="suave peq">${c.contacto}</span>`}</span>
      ${dt('Fase', pill(FASES[c.fase]))}${dt('Responsable', resp ? h`<span class="cli-resp">${avatar(resp, true)}${resp.nombre.split(' ')[0]}</span>` : '–')}
      ${dt('Cuota al mes', cuotaDe(c.id) ? h`${euros(cuotaDe(c.id))}${enPausa(c.id) && h` <span class="suave peq">no suma</span>`}` : '–', 'num')}
      ${dt('Por cobrar', debe ? euros(debe) : '–', `num ${vencido && 'rojo'}`)}${ico('der')}</summary>
    <div class="cli-cuerpo">${notaPausa(c)}
      <section><header>${titulillo('Datos')}</header>${datosCliente(c)}</section>
      <div class="cli-partes">
        ${apartado('Cuotas', cuotas, 'cuotas', filaCuota, 'Sin cuotas.')}
        ${apartado('Proyectos', pros, 'proyectos', filaProyecto, 'Sin proyectos.')}
        ${apartado('Facturas', orden, 'facturas', filaFactura, 'Sin facturas.')}
        ${apartado('Próximas reuniones', reus, 'reuniones', filaReunion, 'Ninguna prevista.')}
      </div>
      <footer class="acciones"><a class="btn" href="#/clientes/${c.id}">Ver ficha completa</a>${accionesCliente(c)}</footer></div></details>`;
}

function cliente(id) {
  const c = de('clientes', id);
  if (!c) return h`<a class="volver" href="#/clientes">${ico('izq')}Clientes</a>${vacio('Este cliente ya no existe.')}`;
  const [cuotas, pros, facs] = ['cuotas', 'proyectos', 'facturas'].map((e) => suyos(e, id));
  const reus = suyos('reuniones', id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  return h`<a class="volver" href="#/clientes">${ico('izq')}Clientes</a>
  ${cab(c.nombre, pill(FASES[c.fase]), accionesCliente(c))}
  ${notaPausa(c)}
  <section class="panel"><header>${titulillo('Datos')}</header>${datosCliente(c)}</section>
  <div class="rejilla c2">
  <section class="panel"><header>${titulillo('Cuotas', cuotas.length)}${anadir('cuotas', { cliente_id: id })}</header>
    ${cuotas.length ? h`<ul class="lista">${cuotas.map(filaCuota)}</ul>` : vacio('Las cuotas suman al MRR.')}</section>
  <section class="panel"><header>${titulillo('Proyectos', pros.length)}${anadir('proyectos', { cliente_id: id })}</header>
    ${pros.length ? h`<ul class="lista">${pros.map(filaProyecto)}</ul>` : vacio('Sin proyectos.')}</section></div>
  <section class="panel"><header>${titulillo('Facturas', facs.length)}${anadir('facturas', { cliente_id: id })}</header>${facs.length ? tablaFacturas(facs, false) : vacio('Sin facturas.')}</section>
  <section class="panel"><header>${titulillo('Reuniones', reus.length)}${anadir('reuniones', { cliente_id: id })}</header>${reus.length ? h`<ul class="lista">${reus.map((r) => filaReunion(r))}</ul>` : vacio('Sin reuniones.')}</section>`;
}

function potenciales() {
  const abiertos = D.potenciales.filter((p) => !['ganado', 'perdido'].includes(p.fase));
  const columnas = Object.entries(ETAPAS).filter(([k]) => k !== 'ganado');
  const sin = abiertos.filter((p) => !p.contactado).length;
  return h`${cab('Potenciales', D.potenciales.length > 0 && `${abiertos.length} abiertos · ${euros(suma(abiertos, (p) => p.valor ?? 0))} · ${sin} sin contactar`, nuevo('potenciales', 'Potencial'))}
  ${D.potenciales.length ? h`<div class="tablero">${columnas.map(([k, [n]]) => {
    const l = D.potenciales.filter((p) => p.fase === k).sort((a, b) => (a.proxima_fecha ?? '9999').localeCompare(b.proxima_fecha ?? '9999'));
    return h`<section class="columna" data-columna="${k}"><h2>${n}<span>${l.length}</span></h2>${l.map((p) => h`<div class="ficha" role="button" tabindex="0" draggable="true" data-mover="potenciales" data-editar="potenciales" data-id="${p.id}">
      <div class="arriba"><span><span class="t">${p.empresa}</span>${p.contacto && h`<br><span class="suave peq">${p.contacto}</span>`}</span>${avatar(de('usuarios', p.responsable_id), true)}</div>
      ${(p.proximo_paso || p.proxima_fecha) && h`<div class="paso">${p.proximo_paso ?? 'Próximo paso'}${p.proxima_fecha && h` · <span class="${p.proxima_fecha < D.hoy && k !== 'perdido' && 'rojo'}">${fecha(p.proxima_fecha)}</span>`}</div>`}
      <div class="pie">${pill(p.contactado ? ['Contactado', 'verde'] : ['Sin contactar', ''])}<span class="num peq">${p.valor !== null && euros(p.valor)}</span></div></div>`)}</section>`;
  })}</div>` : h`<section class="panel vacio grande"><strong>Todavía no hay potenciales</strong>Apunta a quién queréis llegar y en qué fase está.<br>${nuevo('potenciales', 'Potencial')}</section>`}`;
}

const repo = (p) => p.repositorio && h`<a class="enlace" href="https://github.com/${p.repositorio}" target="_blank" rel="noopener noreferrer">${p.repositorio}</a>`;
const avance = (p) => {
  const l = tareasDe(p.id);
  const hechas = l.filter((t) => t.hecha).length;
  return { l, hechas, texto: !l.length ? 'Sin tareas' : hechas === l.length ? 'Todas las tareas hechas' : `${l.length - hechas} ${l.length - hechas === 1 ? 'tarea pendiente' : 'tareas pendientes'}` };
};
const entregaDe = (p) => p.entrega && h`<span class="${abierto(p) && p.entrega < D.hoy && 'rojo'}">${fecha(p.entrega)}</span>`;

const porFecha = (campo, texto) => (a, b) => (a[campo] ?? '9999').localeCompare(b[campo] ?? '9999') || a[texto].localeCompare(b[texto], 'es');

const fichaProyecto = (p) => {
  const { l, hechas, texto } = avance(p);
  return h`<article class="ficha movible" draggable="true" data-mover="proyectos" data-id="${p.id}">
    <div class="arriba"><a class="t" href="#/proyectos/${p.id}" draggable="false">${p.nombre}</a>${avatar(de('usuarios', p.responsable_id), true)}</div>
    ${conQuien(p) && h`<p class="suave peq">${conQuien(p)}${p.potencial_id && ' · Potencial'}</p>`}${p.repositorio && h`<p class="peq">${repo(p)}</p>`}
    ${l.length > 0 && h`<div class="peq suave linea hueco"><span>${texto}</span><span class="num">${hechas}/${l.length}</span></div><progress max="${l.length}" value="${hechas}" aria-label="Tareas hechas"></progress>`}
    ${p.entrega && h`<p class="peq suave hueco">Entrega: ${entregaDe(p)}</p>`}</article>`;
};
const fichaTarea = (t) => h`<div class="ficha detarea ${t.hecha ? 'hecha' : ''}" role="button" tabindex="0" draggable="true" data-mover="tareas" data-editar="tareas" data-id="${t.id}">
  <div class="arriba"><button class="casilla" data-tarea="${t.id}" aria-pressed="${t.hecha === 1}" aria-label="${t.hecha ? 'Volver a abrir' : 'Marcar como hecha'}: ${t.texto}">${ico('hecho')}</button><span class="t">${t.texto}</span>${avatar(de('usuarios', t.responsable_id), true)}</div>
  ${t.proyecto_id && h`<div class="suave peq">${de('proyectos', t.proyecto_id).nombre}</div>`}
  ${t.fecha && h`<div class="peq hueco ${!t.hecha && t.fecha < D.hoy ? 'rojo' : 'suave'}">${fecha(t.fecha)}</div>`}</div>`;

function proyectos(id) {
  if (id) return proyecto(Number(id));
  const conP = ui.proyectos !== 'tareas';
  const conT = ui.proyectos !== 'proyectos';
  const ps = conP ? [...D.proyectos].sort(porFecha('entrega', 'nombre')) : [];
  const ts = conT ? [...D.tareas].sort(porFecha('fecha', 'texto')) : [];
  // Cancelado solo ocupa sitio cuando hay algo cancelado; se llega desde Editar.
  const fases = Object.entries(ESTADOS).filter(([k]) => k !== 'cancelado' || ps.some((x) => x.estado === k));
  const mas = (entidad, texto, k, n) => h`<button class="mas" data-nuevo="${entidad}" data-extra="${JSON.stringify({ estado: k })}" aria-label="Añadir ${texto.toLowerCase()} en ${n}">${ico('mas')}${texto}</button>`;
  const parte = (titulo, l, ficha) => l.length > 0 && h`${conP && conT && h`<h3>${titulo}</h3>`}${l.map(ficha)}`;
  return h`${cab('Proyectos', null, h`${seg('proyectos', ui.proyectos, [['todo', 'Todo'], ['proyectos', 'Proyectos'], ['tareas', 'Tareas']], 'Qué se muestra')}${conT && nuevo('tareas', 'Tarea')}${conP && nuevo('proyectos', 'Proyecto')}`)}
  <div class="tablero ${fases.length === 4 && 'cuatro'}">${fases.map(([k, [n, color]]) => {
    const p = ps.filter((x) => x.estado === k);
    const t = ts.filter((x) => x.estado === k);
    return h`<section class="columna" data-columna="${k}"><h2>${pill([n, color])}<span>${p.length + t.length}</span></h2>${parte('Proyectos', p, fichaProyecto)}${parte('Tareas', t, fichaTarea)}
      <div class="anade">${conP && mas('proyectos', 'Proyecto', k, n)}${conT && k !== 'cancelado' && mas('tareas', 'Tarea', k, n)}</div></section>`;
  })}</div>`;
}

function proyecto(id) {
  const p = de('proyectos', id);
  const volver = h`<a class="volver" href="#/proyectos">${ico('izq')}Proyectos</a>`;
  if (!p) return h`${volver}${vacio('Este proyecto ya no existe.')}`;
  const cli = de('clientes', p.cliente_id);
  const pot = de('potenciales', p.potencial_id);
  const { l, texto } = avance(p);
  const facs = D.facturas.filter((f) => f.proyecto_id === id);
  const ficha = [['Cliente', cli && h`<a class="enlace" href="#/clientes/${cli.id}">${cli.nombre}</a>`], ['Potencial', pot && h`<button class="enlace" data-editar="potenciales" data-id="${pot.id}">${pot.empresa}</button>`], ['Responsable', de('usuarios', p.responsable_id)?.nombre ?? 'Nadie'], ['Repositorio', repo(p) ?? 'Sin repositorio'],
    ['Entrega estimada', entregaDe(p) ?? 'Sin fecha'], ['Inicio', p.inicio && fecha(p.inicio)], ['Presupuesto', p.presupuesto !== null && `${euros(p.presupuesto)} sin IVA`]].filter(([, v]) => v);
  return h`${volver}
  ${cab(p.nombre, pill(ESTADOS[p.estado]), h`<button class="btn" data-editar="proyectos" data-id="${id}">${ico('editar')}Editar</button>`)}
  <section class="panel"><dl class="ficha-datos">${ficha.map(([k, v]) => h`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>${p.notas && h`<p class="notas">${p.notas}</p>`}</section>
  <section class="panel"><header><h2>Tareas</h2><span class="suave peq">${texto}</span></header>
    <form class="rapida" data-tarea-nueva="${id}"><input name="texto" maxlength="300" placeholder="Añadir una tarea" aria-label="Nueva tarea" autocomplete="off" required><button class="btn" type="submit">Añadir</button></form>
    ${l.length > 0 && h`<ul class="lista">${l.map((t) => h`<li class="tarea ${t.hecha ? 'hecha' : ''}"><button class="casilla" role="checkbox" aria-checked="${t.hecha ? 'true' : 'false'}" aria-label="Hecha: ${t.texto}" data-tarea="${t.id}">${ico('hecho')}</button>
      <button class="fila" data-editar="tareas" data-id="${t.id}" title="Cambiar fase, fecha o responsable"><span class="crece t">${t.texto}</span>${!t.hecha && pill(ESTADOS[t.estado])}${t.fecha && h`<span class="peq ${!t.hecha && abierto(p) && t.fecha < D.hoy ? 'rojo' : 'suave'}">${fecha(t.fecha)}</span>`}${avatar(de('usuarios', t.responsable_id), true)}</button></li>`)}</ul>`}</section>
  <section class="panel"><header><h2>Facturas</h2>${cli && anadir('facturas', { cliente_id: cli.id, proyecto_id: id })}</header>${facs.length ? tablaFacturas(facs, false) : vacio(cli ? 'Sin facturas.' : pot ? 'Para facturar este proyecto, pasa antes el potencial a cliente.' : 'Para facturar este proyecto, ponle antes un cliente.')}</section>`;
}

function tablaFacturas(l, conCliente = true) {
  const orden = [...l].sort((a, b) => (b.emision ?? '9999').localeCompare(a.emision ?? '9999') || b.id - a.id);
  return h`<div class="tabla"><table><thead><tr><th>Factura</th>${conCliente && h`<th>Cliente</th>`}<th>Proyecto</th><th>Estado</th><th class="num">Total con IVA</th><th></th></tr></thead><tbody>
  ${orden.map((f) => h`<tr><td><button class="t" data-editar="facturas" data-id="${f.id}">${f.concepto}</button><br><span class="suave peq">${[f.numero, fecha(f.emision)].filter(Boolean).join(' · ')}</span></td>
    ${conCliente && h`<td><a href="#/clientes/${f.cliente_id}">${de('clientes', f.cliente_id).nombre}</a></td>`}<td class="suave">${f.proyecto_id ? de('proyectos', f.proyecto_id).nombre : '–'}</td>
    <td>${pill(COBROS[cobroDe(f)])}<br><span class="suave peq">${cobroDe(f) !== 'borrador' && cuando(f)}</span></td><td class="num">${euros(total(f))}</td>
    <td class="num">${porCobrar(f) && h`<button class="btn" data-cobrar="${f.id}" title="Marcar como cobrada hoy">${ico('hecho')}Cobrada</button>`}</td></tr>`)}</tbody></table></div>`;
}

function facturacion() {
  const año = D.hoy.slice(0, 4);
  const delAño = D.facturas.filter((f) => f.emision?.startsWith(año));
  const cobradas = D.facturas.filter((f) => f.cobro?.startsWith(año));
  const cobrar = pendientes();
  const vencidas = cobrar.filter((f) => cobroDe(f) === 'vencida');
  const cuenta = (l) => `${l.length} ${l.length === 1 ? 'factura' : 'facturas'}`;
  const lista = ui.cobros === 'pendientes' ? cobrar : D.facturas;
  const sueltas = D.facturas.filter((f) => !f.proyecto_id && f.emision);
  const filaPro = (nombre, sub, estado, pres, fs) => {
    const fact = suma(fs, (f) => f.base);
    return h`<tr><td>${nombre}<br><span class="suave peq">${sub}</span></td><td>${estado}</td><td class="num">${pres !== null ? euros(pres) : '–'}</td>
    <td class="num">${euros(fact)}${pres > 0 && h`<progress max="${pres}" value="${Math.min(fact, pres)}" aria-label="Facturado del presupuesto"></progress>`}</td>
    <td class="num">${euros(suma(fs.filter((f) => f.cobro), total))}</td><td class="num">${euros(pendienteDe(fs))}</td></tr>`;
  };
  return h`${cab('Facturación', null, h`<button class="btn" data-nuevo="proyectos" data-extra="{}">${ico('mas')}Proyecto</button>${nuevo('facturas', 'Factura')}`)}
  <div class="rejilla c4">
    ${dato('facturacion', `Facturado en ${año}`, euros(suma(delAño, (f) => f.base)), 'Sin IVA')}
    ${dato('hecho', `Cobrado en ${año}`, euros(suma(cobradas, total)), 'Con IVA')}
    ${dato('reloj', 'Pendiente', euros(suma(cobrar, total)), `${cuenta(cobrar)}, con IVA`)}
    ${dato('calendario', 'Vencido', euros(suma(vencidas, total)), vencidas.length ? `${cuenta(vencidas)}, con IVA` : 'Todo al día', vencidas.length ? 'rojo' : '')}
  </div>
  <div class="filtros">${seg('cobros', ui.cobros, [['proyectos', 'Por proyecto'], ['pendientes', 'Pagos pendientes'], ['todas', 'Todas las facturas']], 'Vista')}</div>
  <section class="panel">${ui.cobros === 'proyectos'
    ? (D.proyectos.length || sueltas.length ? h`<div class="tabla"><table><thead><tr><th>Proyecto</th><th>Estado</th><th class="num">Presupuesto (sin IVA)</th><th class="num">Facturado (sin IVA)</th><th class="num">Cobrado (con IVA)</th><th class="num">Pendiente (con IVA)</th></tr></thead><tbody>
      ${[...D.proyectos].sort((a, b) => Object.keys(ESTADOS).indexOf(a.estado) - Object.keys(ESTADOS).indexOf(b.estado) || a.nombre.localeCompare(b.nombre, 'es')).map((p) => filaPro(h`<a class="t" href="#/proyectos/${p.id}">${p.nombre}</a>`, h`${conQuien(p)}${p.potencial_id && ' · Potencial'}`, pill(ESTADOS[p.estado]), p.presupuesto, D.facturas.filter((f) => f.proyecto_id === p.id && f.emision)))}
      ${sueltas.length > 0 && filaPro(h`<span class="t">Sin proyecto</span>`, 'Cuotas y facturas sueltas', '', null, sueltas)}</tbody></table></div>` : vacio('Añade un proyecto para ver su presupuesto, lo facturado y lo pendiente.'))
    : lista.length ? tablaFacturas(lista) : vacio(ui.cobros === 'pendientes' ? 'No hay nada por cobrar.' : 'Todavía no hay facturas.')}</section>`;
}

function equipo() {
  const admin = D.yo.rol === 'admin';
  return h`${cab('Equipo', null, admin && h`<button class="btn fuerte" data-accion="invitar">${ico('mas')}Persona</button>`)}
  <section class="panel"><ul class="lista">${D.usuarios.map((u) => h`<li><div class="fila">${avatar(u)}<span class="crece"><span class="t">${u.nombre}</span>${u.id === D.yo.id && h` <span class="suave">(tú)</span>`}<br><span class="suave peq">${u.usuario}</span></span>
    <span class="suave peq">${!u.activo ? 'Sin acceso' : u.cambiar_clave ? 'Aún no ha entrado' : u.rol === 'admin' ? 'Administra' : 'Miembro'}</span>
    ${u.id === D.yo.id ? h`<button class="btn" data-accion="perfil">Mi perfil</button>` : admin && h`<button class="btn" data-accion="persona" data-id="${u.id}">Gestionar</button>`}</div></li>`)}</ul></section>`;
}

export const VISTAS = {
  inicio: ['Inicio', inicio], calendario: ['Calendario', calendario], clientes: ['Clientes', clientes],
  potenciales: ['Potenciales', potenciales], proyectos: ['Proyectos', proyectos], facturacion: ['Facturación', facturacion], equipo: ['Equipo', equipo],
};
