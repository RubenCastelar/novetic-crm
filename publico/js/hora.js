// Selector de hora: se elige de una lista o se escribe («9», «930», «9:30»).
// La hora de fin sigue a la de inicio y conserva la duración.
import { h, ico } from './util.js';

const dialogo = document.getElementById('dialogo');
const DIA = 24 * 60;
const PASO = 15;
const DURACIONES = [15, 30, 45, 60, 90, 120];
const aMinutos = (v) => (/^\d\d:\d\d$/.test(v ?? '') ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3)) : null);
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const dura = (m) => [m >= 60 && `${Math.floor(m / 60)} h`, m % 60 > 0 && (m > 60 ? m % 60 : `${m % 60} min`)].filter(Boolean).join(' ');

// Lo escrito → minutos; null si está vacío y NaN si no se entiende.
export function interpretar(texto) {
  const t = texto.trim().toLowerCase().replace(/\s*h(oras?)?$/, '');
  if (!t) return null;
  const m = /^(\d{1,2})(?:\s*[:.,h ]\s*(\d{2}))?$/.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t);
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return NaN;
  return Number(m[1]) * 60 + Number(m[2] ?? 0);
}

// Hoy se propone la próxima media hora; otro día, las 10:00.
const reloj = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function horarioInicial(esHoy) {
  const proxima = Math.ceil((aMinutos(reloj.format(new Date())) + 1) / 30) * 30;
  const ini = esHoy && proxima >= 7 * 60 && proxima <= 22 * 60 ? proxima : 600;
  return { hora_inicio: aHora(ini), hora_fin: aHora(ini + 60) };
}

export const campoHora = (campo, etiqueta, valor, req) => h`<span id="et-${campo}">${etiqueta}</span>
  <div class="selhora"><input name="${campo}" data-hora value="${valor}" placeholder="Sin hora" autocomplete="off" maxlength="8" ${matchMedia('(pointer: coarse)').matches && h`inputmode="none"`} ${req && 'required'}
    role="combobox" aria-expanded="false" aria-controls="lista-horas" aria-autocomplete="none" aria-labelledby="et-${campo}">${ico('reloj')}</div>`;
export const campoDuracion = (v) => {
  const actual = aMinutos(v.hora_fin) - aMinutos(v.hora_inicio);
  return h`<fieldset class="campo ancho"><legend>Duración</legend><div class="duraciones">${DURACIONES.map((m) => h`<button type="button" class="mas" data-dura="${m}" aria-pressed="${Boolean(v.hora_fin) && m === actual}">${dura(m)}</button>`)}<button type="button" class="mas" data-dura="" aria-pressed="${!v.hora_fin}">Sin fin</button></div></fieldset>`;
};

const campos = (form) => [form.elements.hora_inicio, form.elements.hora_fin];
const avisar = (input) => input.dispatchEvent(new Event('input', { bubbles: true }));

function marcarDuracion(form) {
  const [ini, fin] = campos(form).map((x) => aMinutos(x.value));
  for (const b of form.querySelectorAll('[data-dura]')) b.setAttribute('aria-pressed', b.dataset.dura === '' ? fin === null : fin !== null && Number(b.dataset.dura) === fin - ini);
}

// Deja un valor en el campo y ajusta el otro si hace falta.
function poner(input, m) {
  const [ini, fin] = campos(input.form);
  const antes = [aMinutos(ini.dataset.previa ?? ini.defaultValue), aMinutos(fin.value)];
  input.value = m === null ? '' : aHora(m);
  input.setCustomValidity('');
  if (input === ini && m !== null) {
    const duracion = antes[1] !== null && antes[0] !== null && antes[1] > antes[0] ? antes[1] - antes[0] : 60;
    if (antes[1] !== null) { fin.value = aHora(Math.min(DIA - 1, m + duracion)); fin.setCustomValidity(''); }
    ini.dataset.previa = ini.value;
  }
  marcarDuracion(input.form);
}

// Pasa a limpio lo escrito. En el fin, «5» tras las 16:00 son las 17:00.
function confirmar(input) {
  let m = interpretar(input.value);
  if (Number.isNaN(m)) { input.setCustomValidity('Escribe una hora como 9:30.'); return false; }
  const [ini, fin] = campos(input.form);
  const desde = aMinutos(ini.value);
  if (input === fin && m !== null && m <= desde && m < 720 && m + 720 > desde) m += 720;
  if (m === null ? input.value !== '' : input.value !== aHora(m) || input.dataset.escrita) poner(input, m);
  delete input.dataset.escrita;
  return true;
}

let est = null; // { input, caja, activa }
function cerrar() {
  if (!est) return;
  est.input.setAttribute('aria-expanded', 'false');
  est.input.removeAttribute('aria-activedescendant');
  est.caja.remove();
  est = null;
}
dialogo.addEventListener('close', cerrar);

function activar(op, centrar) {
  if (!op) return;
  est.activa?.classList.remove('activa');
  est.activa = op;
  op.classList.add('activa');
  est.input.setAttribute('aria-activedescendant', op.id);
  const lista = op.parentElement;
  if (centrar) lista.scrollTop = op.offsetTop - lista.offsetTop - (lista.clientHeight - op.offsetHeight) / 2;
  else op.scrollIntoView({ block: 'nearest' });
}
// La opción más cercana a una hora.
const cercana = (m) => [...est.caja.querySelectorAll('[data-m]:not([data-m=""])')].reduce((a, b) => (!a || Math.abs(b.dataset.m - m) < Math.abs(a.dataset.m - m) ? b : a), null);

function abrir(input) {
  if (est?.input === input) return;
  cerrar();
  const [ini, fin] = campos(input.form);
  const esFin = input === fin;
  const desde = esFin ? aMinutos(ini.value) : null;
  const actual = aMinutos(input.value);
  const ms = [];
  for (let m = desde === null ? 0 : desde + PASO; m < DIA; m += PASO) ms.push(m);
  const caja = document.createElement('div');
  caja.className = 'selector lista-hora';
  caja.popover = 'manual';
  caja.innerHTML = h`<div class="opciones" id="lista-horas" role="listbox" aria-label="${esFin ? 'Termina' : 'Empieza'}">
      ${ms.map((m) => h`<div role="option" id="hora-${m}" data-m="${m}" class="${m % 60 === 0 && 'punto'}" aria-selected="${m === actual}"><span>${aHora(m)}</span>${desde !== null && h`<small>${dura(m - desde)}</small>`}</div>`)}</div>
    <div class="ajuste"><button type="button" class="mas" tabindex="-1" data-suma="-5" aria-label="Cinco minutos antes">− 5 min</button><button type="button" class="mas" tabindex="-1" data-suma="5" aria-label="Cinco minutos después">+ 5 min</button></div>`;
  dialogo.append(caja);
  est = { input, caja, activa: null };
  input.setAttribute('aria-expanded', 'true');
  caja.addEventListener('mousedown', (e) => e.preventDefault()); // el campo no pierde el foco
  caja.addEventListener('click', (e) => {
    const op = e.target.closest('[data-m]');
    const suma = Number(e.target.closest('[data-suma]')?.dataset.suma);
    if (op) { delete input.dataset.escrita; poner(input, Number(op.dataset.m)); avisar(input); delete input.dataset.escrita; cerrar(); }
    else if (suma && confirmar(input)) {
      const m = (aMinutos(input.value) ?? desde ?? 600) + suma;
      if (m < 0 || m >= DIA || (desde !== null && m <= desde)) return;
      poner(input, m);
      avisar(input);
      delete input.dataset.escrita;
      activar(cercana(m), true);
    }
  });
  caja.showPopover();
  const r = input.getBoundingClientRect();
  caja.style.width = `${Math.max(190, r.width)}px`;
  caja.style.left = `${Math.max(8, Math.min(r.left, innerWidth - Math.max(190, r.width) - 8))}px`;
  const al = caja.offsetHeight;
  caja.style.top = `${r.bottom + 6 + al <= innerHeight ? r.bottom + 6 : Math.max(8, r.top - al - 6)}px`;
  activar(cercana(actual ?? (desde === null ? 600 : desde + 60)), true);
}

dialogo.addEventListener('click', (e) => {
  const input = e.target.closest('.selhora')?.querySelector('input');
  if (input) { if (document.activeElement !== input) input.focus(); if (!est) input.select(); abrir(input); return; }
  const b = e.target.closest('[data-dura]');
  if (!b) return;
  const [ini, fin] = campos(b.form);
  if (!confirmar(ini) || aMinutos(ini.value) === null) return ini.reportValidity();
  fin.value = b.dataset.dura ? aHora(Math.min(DIA - 1, aMinutos(ini.value) + Number(b.dataset.dura))) : '';
  fin.setCustomValidity('');
  marcarDuracion(b.form);
  b.dispatchEvent(new Event('input', { bubbles: true }));
});
dialogo.addEventListener('input', (e) => {
  if (!e.isTrusted || !e.target.matches('[data-hora]')) return;
  e.target.setCustomValidity('');
  e.target.dataset.escrita = '1';
  abrir(e.target);
  const m = interpretar(e.target.value);
  if (m !== null && !Number.isNaN(m)) activar(cercana(m), true);
});
dialogo.addEventListener('focusout', (e) => { if (e.target.matches('[data-hora]')) { confirmar(e.target); cerrar(); } });
dialogo.addEventListener('keydown', (e) => {
  if (!e.target.matches('[data-hora]')) return;
  const input = e.target;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!est) return abrir(input);
    delete input.dataset.escrita;
    est.elegida = true;
    activar(e.key === 'ArrowDown' ? est.activa?.nextElementSibling : est.activa?.previousElementSibling);
  } else if (e.key === 'Escape' && est) {
    e.preventDefault(); // cierra la lista, no la ventana
    cerrar();
  } else if (e.key === 'Enter') {
    if (est) {
      e.preventDefault();
      if (est.elegida && !input.dataset.escrita) poner(input, Number(est.activa.dataset.m));
      else if (!confirmar(input)) { input.reportValidity(); return; }
      avisar(input);
      cerrar();
    } else if (!confirmar(input)) { e.preventDefault(); input.reportValidity(); }
  }
});
