// Contraseñas, sesiones y límite de intentos.
import { scrypt, randomBytes, timingSafeEqual, createHash, randomInt } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
const COSTE = { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
const DURACION = 30 * 24 * 3600;

export async function cifrar(clave) {
  const sal = randomBytes(16);
  const h = await derivar(clave, sal, 32, COSTE);
  return `${sal.toString('base64')}.${h.toString('base64')}`;
}
const SEÑUELO = await cifrar(randomBytes(16).toString('hex'));

export async function comprobar(clave, guardada) {
  const [sal, h] = (guardada ?? SEÑUELO).split('.').map((x) => Buffer.from(x, 'base64'));
  const igual = timingSafeEqual(await derivar(clave, sal, 32, COSTE), h);
  return igual && Boolean(guardada);
}

// Sin letras que se confundan al dictarla.
export function claveTemporal() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  const grupo = () => Array.from({ length: 4 }, () => letras[randomInt(letras.length)]).join('');
  return [grupo(), grupo(), grupo(), grupo()].join('-');
}

export const huella = (t) => createHash('sha256').update(t).digest('hex');

export async function abrirSesion(db, usuarioId) {
  const ficha = randomBytes(32).toString('base64url');
  await db.filas('DELETE FROM sesiones WHERE caduca < ?', Date.now());
  await db.filas('INSERT INTO sesiones VALUES (?,?,?)', huella(ficha), usuarioId, Date.now() + DURACION * 1000);
  return ficha;
}
export async function usuarioDe(db, ficha) {
  if (!ficha) return null;
  return await db.una(`SELECT u.* FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
    WHERE s.huella = ? AND s.caduca > ? AND u.activo = 1`, huella(ficha), Date.now()) ?? null;
}
export async function cerrarSesion(db, ficha) {
  if (ficha) await db.filas('DELETE FROM sesiones WHERE huella = ?', huella(ficha));
}

// Cuenta un intento y dice si se pasa del máximo en quince minutos. Se cuenta
// antes de comprobar la contraseña, para que no valgan intentos en paralelo.
export async function excedido(db, clave, maximo = 10) {
  const ahora = Date.now();
  await db.filas('DELETE FROM intentos WHERE hasta < ?', ahora);
  const { n } = await db.una('INSERT INTO intentos VALUES (?, 1, ?) ON CONFLICT (clave) DO UPDATE SET n = intentos.n + 1 RETURNING n', clave, ahora + 15 * 60e3);
  return n > maximo;
}
export const olvidar = (db, ...claves) => Promise.all(claves.map((c) => db.filas('DELETE FROM intentos WHERE clave = ?', c)));
