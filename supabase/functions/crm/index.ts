// La función que corre en Supabase: conecta la API con la base de datos.
import postgres from 'npm:postgres@3.4.7';
import { crearManejador } from './servir.js';
import { envolver } from './datos.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, {
  prepare: false, max: 4, idle_timeout: 20,
  types: { entero: { to: 20, from: [20], serialize: String, parse: Number } },
});
const db = envolver((t: string, p: unknown[]) => sql.unsafe(t, p as never[]), (fn: (c: unknown) => unknown) => sql.begin((s) => fn((t: string, p: unknown[]) => s.unsafe(t, p as never[]))));

Deno.serve(crearManejador(db, ['https://rubencastelar.github.io']));
