// Arranque, navegación, entrada y acciones.
import { h, api, aviso, ico, sumarDias, sumarMeses } from './util.js';
import { D, de } from './modelo.js';
import { VISTAS, ui, avatar, avisos, hallazgos, lunesDe, dibujarGrafica } from './vistas.js';
import { formulario, eliminarCliente, abrir, cerrar, alEnviar } from './formularios.js';

// Que ninguna otra página pueda meter el CRM en un marco.
if (top !== self) { document.body.replaceChildren(); throw new Error('No se puede abrir dentro de otra página.'); }

const app = document.getElementById('app');
const dialogo = document.getElementById('dialogo');
const ruta = () => { const [v, id] = location.hash.slice(2).split('/'); return Object.hasOwn(VISTAS, v) ? [v, id] : ['inicio']; };
let firma = '';

// Preferencias de este dispositivo: menú plegado y modo oscuro (si no se toca, el del sistema).
const raiz = document.documentElement;
const oscuro = () => (raiz.dataset.tema ? raiz.dataset.tema === 'oscuro' : matchMedia('(prefers-color-scheme: dark)').matches);
if (localStorage.getItem('novetic-tema')) raiz.dataset.tema = localStorage.getItem('novetic-tema');
const estrecha = matchMedia('(max-width: 1000px)');
const ajustarMenu = () => raiz.classList.toggle('plegado', estrecha.matches || localStorage.getItem('novetic-menu') === 'plegado');
ajustarMenu();
estrecha.addEventListener('change', ajustarMenu);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => document.querySelector('[data-accion=tema]')?.setAttribute('aria-checked', oscuro()));

function pintar() {
  const [v, id] = ruta();
  document.title = `${VISTAS[v][0]} · Novetic CRM`;
  const arriba = document.querySelector('.tablero')?.scrollLeft;
  const n = avisos();
  const enlace = (k) => h`<a href="#/${k}" title="${VISTAS[k][0]}" ${k === v && h`aria-current="page"`}>${ico(k)}<span class="nom">${VISTAS[k][0]}</span>${n[k] > 0 && h`<span class="globito" aria-label="${n[k]} fuera de plazo">${n[k]}</span>`}</a>`;
  app.innerHTML = h`<div class="marco"><aside class="barra"><div class="barra-cab"><a class="logo" href="#/inicio" aria-label="Novetic, ir a Inicio"><img src="icono.svg" alt=""><span class="nom">Novetic</span></a>
    <button class="plegar" data-accion="plegar" aria-label="Plegar o desplegar el menú" title="Plegar o desplegar el menú">${ico('panel')}</button></div>
    <nav class="menu" aria-label="Principal"><p>Menú principal</p>${['inicio', 'calendario', 'clientes', 'potenciales', 'proyectos'].map(enlace)}<p>Gestión</p>${['facturacion', 'equipo'].map(enlace)}</nav>
    <div class="barra-pie"><button class="tema" data-accion="tema" role="switch" aria-checked="${oscuro()}" title="Modo oscuro">${ico('luna')}<span class="nom">Modo oscuro</span><i></i></button>
    <button class="yo" data-accion="perfil" aria-label="Mi perfil" title="Mi perfil">${avatar(D.yo)}<span class="nom"><b>${D.yo.nombre}</b><br><span class="suave peq">${D.yo.rol === 'admin' ? 'Administra' : 'Miembro'}</span></span>${ico('puntos')}</button></div></aside>
    <main tabindex="-1">${VISTAS[v][1](id)}</main></div>`;
  const t = document.querySelector('.tablero');
  if (t && arriba) t.scrollLeft = arriba;
  marcarAhora();
  dibujarGrafica();
}

// Destaca en el calendario la reunión en la que se está ahora y apaga las que ya han acabado.
const reloj = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function marcarAhora() {
  const hora = reloj.format(new Date());
  const ahora = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
  for (const el of document.querySelectorAll('[data-tramo]')) {
    const [ini, fin] = el.dataset.tramo.split(',').map(Number);
    el.classList.toggle('ahora', ahora >= ini && ahora < fin);
    el.classList.toggle('pasada', ahora >= fin);
  }
}

// Los clientes desplegados siguen abiertos al volver a pintar.
document.addEventListener('toggle', (e) => {
  const id = Number(e.target.dataset?.cliente);
  if (id) ui.clientes[e.target.open ? 'add' : 'delete'](id);
}, true);

async function cargar(callado = false) {
  try {
    const datos = await api('GET', 'datos');
    const nueva = JSON.stringify(datos);
    if (callado && nueva === firma) return;
    firma = nueva;
    Object.assign(D, datos);
    D.yo = de('usuarios', D.yo.id);
    pintar();
  } catch (e) {
    if (e.estado === 401 || e.estado === 403) { if (dialogo.open) cerrar(); return arrancar(); }
    if (!callado) aviso(e.message);
  }
}

const campo = (n, etiqueta, tipo, auto, extra) => {
  const clave = tipo === 'password';
  return h`<label class="campo"><span>${etiqueta}</span><input name="${n}" type="${tipo}" autocomplete="${auto}" required ${clave && h`aria-label="${etiqueta}" autocapitalize="none" spellcheck="false"`} ${extra}>
    ${clave && h`<button type="button" class="ver-clave" aria-label="Mostrar contraseña" title="Mostrar contraseña">${ico('ver')}</button>`}</label>`;
};
// El ojo enseña u oculta lo escrito; al enviar vuelve a ocultarse.
function verClave(boton, ver) {
  const texto = ver ? 'Ocultar contraseña' : 'Mostrar contraseña';
  boton.previousElementSibling.type = ver ? 'text' : 'password';
  boton.innerHTML = ico(ver ? 'ocultar' : 'ver');
  boton.title = texto;
  boton.setAttribute('aria-label', texto);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.ver-clave');
  if (b) verClave(b, b.previousElementSibling.type === 'password');
});
document.addEventListener('submit', (e) => e.target.querySelectorAll('.ver-clave').forEach((b) => verClave(b, false)), true);
const campoUsuario = (auto) => campo('usuario', 'Usuario', 'text', auto, h`autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40"`);
const largo = h`minlength="10"`;
function entrada({ titulo, intro, campos, boton, enviar }) {
  document.title = 'Novetic CRM';
  app.innerHTML = h`<div class="entrada"><form><img src="icono.svg" alt="Novetic"><h1>${titulo}</h1><p class="intro">${intro}</p>
    <div class="campos">${campos}</div><p class="error" role="alert"></p><button class="btn fuerte" type="submit">${boton}</button></form></div>`;
  const form = app.querySelector('form');
  form.querySelector('input').focus();
  alEnviar(form, async () => { await enviar(Object.fromEntries(new FormData(form))); await arrancar(); });
}

async function arrancar() {
  let e;
  try { e = await api('GET', 'estado'); } catch (x) {
    app.innerHTML = h`<div class="entrada"><form><h1>Sin conexión</h1><p class="intro">${x.message}</p><button class="btn fuerte">Reintentar</button></form></div>`;
    return;
  }
  if (!e.configurado) {
    return entrada({ titulo: 'Bienvenido', intro: 'Crea la primera cuenta. Podrás añadir al resto del equipo después.', boton: 'Crear cuenta',
      campos: [campo('codigo', 'Código inicial', 'password', 'off'), campo('nombre', 'Nombre', 'text', 'name'), campoUsuario('username'), campo('clave', 'Contraseña (mínimo 10 caracteres)', 'password', 'new-password', largo)],
      enviar: (d) => api('POST', 'configurar', d) });
  }
  if (!e.usuario) {
    return entrada({ titulo: 'Novetic', intro: 'Entra con tu cuenta.', boton: 'Entrar',
      campos: [campoUsuario('username'), campo('clave', 'Contraseña', 'password', 'current-password')],
      enviar: (d) => api('POST', 'entrar', d) });
  }
  if (e.usuario.cambiar_clave) {
    return entrada({ titulo: `Hola, ${e.usuario.nombre.split(' ')[0]}`, intro: 'Elige tu propia contraseña para empezar.', boton: 'Guardar y entrar',
      campos: [campo('actual', 'Contraseña temporal', 'password', 'current-password'), campo('nueva', 'Contraseña nueva (mínimo 10 caracteres)', 'password', 'new-password', largo)],
      enviar: (d) => api('POST', 'perfil/clave', d) });
  }
  D.yo = e.usuario;
  firma = '';
  await cargar();
}

const ventanaClave = (nombre, temporal) => abrir(h`<div class="vent"><h2 id="dialogo-titulo">Contraseña temporal de ${nombre}</h2>
  <p>Pásasela en persona o por un canal privado. Tendrá que cambiarla al entrar. No se vuelve a mostrar.</p><div class="clave">${temporal}</div>
  <div class="pievent"><div><button class="btn fuerte" data-cerrar>Hecho</button></div></div></div>`);
const pie = h`<p class="error" role="alert"></p><div class="pievent"><div><button type="button" class="btn" data-cerrar>Cancelar</button><button type="submit" class="btn fuerte">Guardar</button></div></div>`;
const permisos = (rol) => h`<label class="campo ancho"><span>Permisos</span><select name="rol"><option value="miembro" ${rol === 'miembro' && 'selected'}>Miembro: usa todo el CRM</option><option value="admin" ${rol === 'admin' && 'selected'}>Administra: además gestiona el equipo</option></select></label>`;

const cambiarFase = async (id, fase, texto) => { await api('PUT', `clientes/${id}`, { fase }); aviso(texto); await cargar(); };

const ACCIONES = {
  pausar: ({ id }) => cambiarFase(id, 'pausa', 'En pausa: ya no suma al MRR'),
  reanudar: ({ id }) => cambiarFase(id, D.pausas.find((p) => p.cliente_id === Number(id) && !p.fin)?.fase_previa ?? 'marcha', 'Reanudado: vuelve a sumar al MRR'),
  eliminar: ({ id }) => eliminarCliente(Number(id), cargar),
  invitar() {
    abrir(h`<form class="vent"><h2 id="dialogo-titulo">Añadir persona</h2><div class="campos">${campo('nombre', 'Nombre', 'text', 'off')}${campoUsuario('off')}${permisos('miembro')}</div>${pie}</form>`);
    alEnviar(dialogo.querySelector('form'), async (f) => {
      const d = Object.fromEntries(new FormData(f));
      const r = await api('POST', 'usuarios', d);
      ventanaClave(d.nombre, r.temporal);
      await cargar();
    });
  },
  persona({ id }) {
    const u = de('usuarios', Number(id));
    abrir(h`<form class="vent"><h2 id="dialogo-titulo">${u.nombre}</h2><div class="campos">${permisos(u.rol)}</div><p class="error" role="alert"></p>
      <div class="pievent"><button type="button" class="btn borrar" data-activo>${u.activo ? 'Quitar acceso' : 'Devolver acceso'}</button><div><button type="button" class="btn" data-restablecer>Nueva contraseña</button><button type="submit" class="btn fuerte">Guardar</button></div></div></form>`);
    const f = dialogo.querySelector('form');
    const intentar = (fn) => async () => { try { await fn(); await cargar(); } catch (x) { f.querySelector('.error').textContent = x.message; } };
    alEnviar(f, async () => { await api('PUT', `usuarios/${id}`, { rol: f.elements.rol.value }); cerrar(); await cargar(); });
    f.querySelector('[data-activo]').addEventListener('click', intentar(async () => { await api('PUT', `usuarios/${id}`, { activo: u.activo ? 0 : 1 }); cerrar(); }));
    f.querySelector('[data-restablecer]').addEventListener('click', intentar(async () => {
      if (confirm(`¿Crear una contraseña temporal para ${u.nombre}? La actual dejará de valer.`)) ventanaClave(u.nombre, (await api('POST', `usuarios/${id}/restablecer`)).temporal);
    }));
  },
  plegar() {
    const plegado = raiz.classList.toggle('plegado');
    if (!estrecha.matches) localStorage.setItem('novetic-menu', plegado ? 'plegado' : '');
    dibujarGrafica();
  },
  tema(d, b) {
    raiz.dataset.tema = oscuro() ? 'claro' : 'oscuro';
    localStorage.setItem('novetic-tema', raiz.dataset.tema);
    b.setAttribute('aria-checked', oscuro());
  },
  perfil() {
    abrir(h`<form class="vent"><h2 id="dialogo-titulo">Mi perfil</h2><div class="campos"><label class="campo ancho"><span>Nombre</span><input name="nombre" value="${D.yo.nombre}" required maxlength="80"></label>
      <fieldset class="campo ancho"><legend>Color</legend><div class="marcas">${['Naranja', 'Azul', 'Verde', 'Violeta', 'Rosa', 'Gris'].map((n, i) => h`<label><input type="radio" name="color" value="${i}" ${i === D.yo.color && 'checked'}><span>${n}</span></label>`)}</div></fieldset></div>
      <p class="error" role="alert"></p><div class="pievent"><button type="button" class="btn borrar" data-accion="salir">Cerrar sesión</button><div><button type="button" class="btn" data-accion="clave">Contraseña</button><button type="submit" class="btn fuerte">Guardar</button></div></div></form>`);
    alEnviar(dialogo.querySelector('form'), async (f) => { await api('PUT', 'perfil', { nombre: f.elements.nombre.value, color: Number(f.elements.color.value) }); cerrar(); await cargar(); });
  },
  clave() {
    abrir(h`<form class="vent"><h2 id="dialogo-titulo">Cambiar contraseña</h2><div class="campos">${campo('actual', 'Actual', 'password', 'current-password')}${campo('nueva', 'Nueva (mínimo 10)', 'password', 'new-password', largo)}</div>${pie}</form>`);
    alEnviar(dialogo.querySelector('form'), async (f) => { await api('POST', 'perfil/clave', Object.fromEntries(new FormData(f))); cerrar(); aviso('Contraseña cambiada'); });
  },
  async salir() { await api('POST', 'salir'); cerrar(); location.hash = ''; await arrancar(); },
};

// Avanza una semana, un mes o un año. Si se llega al periodo de hoy, queda elegido hoy.
function avanzar(n) {
  if (ui.calendario === 'semana') {
    const d = sumarDias(ui.dia, 7 * n);
    return lunesDe(d) === lunesDe(D.hoy) ? D.hoy : d;
  }
  const anual = ui.calendario === 'anual';
  const d = `${sumarMeses(ui.dia.slice(0, 7), anual ? 12 * n : n)}-01`;
  const largo = anual ? 4 : 7;
  return d.slice(0, largo) === D.hoy.slice(0, largo) ? D.hoy : d;
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-nuevo],[data-editar],[data-cobrar],[data-ui],[data-accion],[data-tarea]');
  if (!b) return;
  const d = b.dataset;
  try {
    if (d.nuevo) {
      if (['facturas', 'cuotas'].includes(d.nuevo) && !D.clientes.length) return aviso('Primero añade un cliente.');
      formulario(d.nuevo, null, JSON.parse(d.extra), cargar);
    } else if (d.editar) formulario(d.editar, Number(d.id), {}, cargar);
    else if (d.cobrar) { await api('PUT', `facturas/${d.cobrar}`, { cobro: D.hoy }); aviso('Marcada como cobrada hoy'); await cargar(); }
    else if (d.tarea) {
      await api('PUT', `tareas/${d.tarea}`, { hecha: !de('tareas', Number(d.tarea)).hecha });
      await cargar();
      document.querySelector(`[data-tarea="${d.tarea}"]`)?.focus({ preventScroll: true });
    } else if (d.ui) {
      if (d.ui === 'paso') ui.dia = avanzar(Number(d.valor));
      else if (d.ui === 'hoy') ui.dia = D.hoy;
      else if (d.ui === 'irdia') { ui.dia = d.valor; ui.calendario = 'semana'; }
      else if (d.ui === 'irmes') { ui.dia = d.valor; ui.calendario = 'mes'; }
      else ui[d.ui] = d.valor;
      pintar();
      document.querySelector(`[data-ui="${d.ui}"][data-valor="${d.valor}"]`)?.focus({ preventScroll: true });
    } else await ACCIONES[d.accion](d, b);
  } catch (x) { aviso(x.message); }
});

// Añadir tareas seguidas: el campo queda listo para la siguiente.
document.addEventListener('submit', async (e) => {
  const id = Number(e.target.dataset.tareaNueva);
  if (!id) return;
  e.preventDefault();
  const b = e.target.querySelector('button');
  if (b.disabled) return;
  b.disabled = true;
  try {
    await api('POST', 'tareas', { proyecto_id: id, texto: e.target.elements.texto.value });
    await cargar();
    document.querySelector('[data-tarea-nueva] input')?.focus({ preventScroll: true });
  } catch (x) { aviso(x.message); b.disabled = false; }
});

document.addEventListener('input', (e) => {
  if (e.target.matches('.buscar-todo')) {
    const l = hallazgos(e.target.value);
    const caja = document.querySelector('.hallazgos');
    caja.hidden = !l;
    caja.innerHTML = l ?? '';
    return;
  }
  if (!e.target.matches('.buscar')) return;
  ui.busca = e.target.value;
  const pos = e.target.selectionStart;
  pintar();
  const b = document.querySelector('.buscar');
  b.focus();
  b.setSelectionRange(pos, pos);
});

document.addEventListener('click', (e) => { if (!e.target.closest('.global')) document.querySelector('.hallazgos')?.setAttribute('hidden', ''); });

// Las fichas no son botones porque Firefox no deja arrastrar un botón.
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.ficha[role=button]')) { e.preventDefault(); e.target.click(); }
});

// Arrastrar potenciales, proyectos y tareas de una fase a otra.
let arrastrado = null;
document.addEventListener('dragstart', (e) => {
  arrastrado = e.target.closest?.('[data-mover]') ?? null;
  if (!arrastrado) return;
  e.dataTransfer.effectAllowed = 'move';
  requestAnimationFrame(() => arrastrado?.classList.add('moviendo'));
});
document.addEventListener('dragend', () => {
  arrastrado?.classList.remove('moviendo');
  document.querySelectorAll('.columna.sobre').forEach((x) => x.classList.remove('sobre'));
  arrastrado = null;
});
document.addEventListener('dragover', (e) => {
  const c = arrastrado && e.target.closest?.('[data-columna]');
  document.querySelectorAll('.columna.sobre').forEach((x) => x !== c && x.classList.remove('sobre'));
  if (c) { e.preventDefault(); c.classList.add('sobre'); }
});
document.addEventListener('drop', async (e) => {
  const c = arrastrado && e.target.closest?.('[data-columna]');
  if (!c) return;
  e.preventDefault();
  const { mover, id } = arrastrado.dataset;
  if (arrastrado.closest('[data-columna]') === c) return;
  if (mover === 'tareas' && c.dataset.columna === 'cancelado') return aviso('Las tareas no se cancelan: bórralas o pásalas a Entregado.');
  c.querySelector('h2').after(arrastrado); // se ve en su sitio sin esperar al servidor
  try { await api('PUT', `${mover}/${id}`, { [mover === 'potenciales' ? 'fase' : 'estado']: c.dataset.columna }); } catch (x) { aviso(x.message); }
  await cargar();
});

window.addEventListener('hashchange', () => { if (D.hoy && D.yo && app.querySelector('main')) { ui.busca = ''; pintar(); scrollTo(0, 0); app.querySelector('main').focus(); } });
// Trae lo que hayan cambiado los demás.
const refrescar = () => { if (!document.hidden && !dialogo.open && !arrastrado && app.querySelector('main') && !document.activeElement?.matches('main input')) cargar(true); };
document.addEventListener('visibilitychange', refrescar);
setInterval(refrescar, 30e3);
setInterval(marcarAhora, 15e3);

let ancho = innerWidth;
window.addEventListener('resize', () => {
  if (innerWidth === ancho) return;
  ancho = innerWidth;
  dibujarGrafica();
});

arrancar();
