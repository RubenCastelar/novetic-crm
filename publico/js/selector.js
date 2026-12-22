// Selector de fecha propio: un mes a la vista y, al pulsar el título, los meses del año.
import { h, fecha, ico, sumarDias, sumarMeses } from './util.js';
import { D } from './modelo.js';

const dialogo = document.getElementById('dialogo');
const texto = (v) => (v ? fecha(v) : 'Sin fecha');
export const campoFecha = (campo, etiqueta, valor, req) => h`<span id="et-${campo}">${etiqueta}</span><input type="hidden" name="${campo}" value="${valor}">
  <button type="button" class="selfecha ${!valor && 'suave'}" data-fecha="${campo}" ${req && 'data-req'} aria-haspopup="dialog" aria-labelledby="et-${campo} bf-${campo}"><span id="bf-${campo}">${texto(valor)}</span>${ico('calendario')}</button>`;

let est = null; // { boton, input, foco, meses }

function pintar(enfocar) {
  const { caja, foco, meses, input, boton } = est;
  const mes = foco.slice(0, 7);
  const paso = (n, nombre, icono) => h`<button type="button" class="redondo" data-paso="${n}" aria-label="${nombre}">${ico(icono)}</button>`;
  const desfase = (new Date(`${mes}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  caja.innerHTML = h`<div class="sel-cab"><button type="button" class="sel-titulo" data-vista aria-label="${meses ? 'Volver a los días' : 'Elegir mes y año'}"><span class="may">${meses ? foco.slice(0, 4) : fecha(`${mes}-01`, 'mesLargo')}</span>${!meses && ico('der')}</button>
    ${paso(meses ? -12 : -1, meses ? 'Año anterior' : 'Mes anterior', 'izq')}${paso(meses ? 12 : 1, meses ? 'Año siguiente' : 'Mes siguiente', 'der')}</div>
    ${meses ? h`<div class="sel-meses">${Array.from({ length: 12 }, (_, i) => `${foco.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`).map((m) => h`<button type="button" data-mes="${m}" aria-pressed="${m === mes}">${fecha(`${m}-01`, 'mes')}</button>`)}</div>`
      : h`<div class="sel-dias">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => h`<span>${d}</span>`)}${Array.from({ length: 42 }, (_, i) => sumarDias(`${mes}-01`, i - desfase)).map((d) => h`<button type="button" data-dia="${d}" class="${!d.startsWith(mes) && 'fuera'} ${d === D.hoy && 'hoy'}" aria-pressed="${d === input.value}" aria-label="${fecha(d, 'larga')} de ${d.slice(0, 4)}" tabindex="${d === foco ? 0 : -1}">${Number(d.slice(8))}</button>`)}</div>`}
    <div class="sel-pie"><button type="button" class="mas" data-dia="${D.hoy}">Hoy</button>${!('req' in boton.dataset) && input.value && h`<button type="button" class="mas" data-dia="">Quitar fecha</button>`}</div>`;
  if (enfocar) caja.querySelector('[tabindex="0"], .sel-meses [aria-pressed=true]')?.focus();
}

function elegir(v) {
  const { boton, input, caja } = est;
  input.value = v;
  boton.querySelector('span').textContent = texto(v);
  boton.classList.toggle('suave', !v);
  caja.hidePopover();
  boton.focus();
  for (const t of ['input', 'change']) input.dispatchEvent(new Event(t, { bubbles: true }));
}

function abrirSelector(boton) {
  const input = boton.form.elements[boton.dataset.fecha];
  const caja = document.createElement('div');
  caja.className = 'selector';
  caja.popover = 'auto';
  caja.setAttribute('role', 'dialog');
  caja.setAttribute('aria-label', 'Elegir fecha');
  dialogo.append(caja);
  est = { boton, input, caja, foco: input.value || D.hoy, meses: false };
  caja.addEventListener('toggle', (e) => { if (e.newState === 'closed') caja.remove(); });
  caja.addEventListener('click', (e) => {
    const d = e.target.closest('button')?.dataset;
    if (!d) return;
    if ('dia' in d) return elegir(d.dia);
    if (d.paso) est.foco = `${sumarMeses(est.foco.slice(0, 7), Number(d.paso))}-01`;
    if ('vista' in d) est.meses = !est.meses;
    if (d.mes) { est.foco = `${d.mes}-01`; est.meses = false; }
    pintar(!d.paso);
    if (d.paso) caja.querySelectorAll('[data-paso]')[Number(d.paso) < 0 ? 0 : 1].focus();
  });
  caja.addEventListener('keydown', (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!n || !e.target.closest('.sel-dias')) return;
    e.preventDefault();
    est.foco = sumarDias(e.target.dataset.dia, n);
    pintar(true);
  });
  pintar();
  caja.showPopover();
  // Debajo del campo, o encima si no cabe.
  const r = boton.getBoundingClientRect();
  const [an, al] = [caja.offsetWidth, caja.offsetHeight];
  caja.style.left = `${Math.max(8, Math.min(r.left, innerWidth - an - 8))}px`;
  caja.style.top = `${r.bottom + 6 + al <= innerHeight ? r.bottom + 6 : Math.max(8, r.top - al - 6)}px`;
  caja.querySelector('[tabindex="0"]').focus();
}

let abiertoAntes = null; // para que un segundo clic en el campo lo cierre
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest?.('[data-fecha]');
  abiertoAntes = b && est?.boton === b && est.caja.matches(':popover-open') ? b : null;
}, true);
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-fecha]');
  if (b && b !== abiertoAntes) abrirSelector(b);
  abiertoAntes = null;
});
