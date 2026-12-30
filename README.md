# CRM de Novetic

Aplicación interna: calendario, clientes, potenciales, proyectos, facturas, MRR y ARR. Es independiente de la web.

## Cómo funciona

- `publico/`: la página, que GitHub Pages publica con cada cambio en `main`. No contiene ningún dato. `vistas.js` son las pantallas, `formularios.js` las ventanas, `selector.js` el selector de fechas y `modelo.js` los cálculos.
- `supabase/functions/crm/`: la API que corre en Supabase. Reglas y rutas (`api.js`), contraseñas y sesiones (`acceso.js`), base de datos y MRR (`datos.js`), peticiones (`servir.js`).
- `supabase/migrations/`: las tablas. Solo la función puede leerlas; la clave pública de Supabase no da acceso a nada.
- `pruebas/`: `npm install` y `npm test`. Usan un Postgres en memoria, no los datos reales.

La primera cuenta exige un código de un solo uso. Las demás las crea un administrador desde **Equipo**, con una contraseña temporal que hay que cambiar al entrar.

**No subir nunca datos ni claves a este repositorio: es público.**

## Cómo se calcula

- **MRR**: suma de las cuotas activas hoy, sin IVA. Las trimestrales se dividen entre 3 y las anuales entre 12. **ARR** = MRR × 12.
- Los meses anteriores del gráfico usan las cuotas activas al cierre de cada mes.
- Al pasar un cliente a **Baja**, sus cuotas terminan ese día. Mientras está **En pausa**, no suman; al reanudarlo vuelven a contar, y los meses anteriores a la pausa se conservan.
- Cambiar la cuota mensual en la ficha cierra la anterior y abre otra desde hoy, para no alterar los meses pasados.
- **Eliminar** un cliente borra también sus cuotas, proyectos y facturas.
- Lo pendiente y lo cobrado llevan IVA; presupuesto y facturado, no.
- El CRM lleva el control de las facturas, pero no las emite.

## Proyectos

Un tablero con los proyectos y las tareas juntos (o solo unos u otras), en el que se arrastra entre Ideación, Desarrollo, Revisión y Entregado. Una tarea en Entregado cuenta como hecha, y puede ir sin proyecto.

Cada proyecto puede tener repositorio de GitHub, responsable, cliente o potencial, fecha de entrega y tareas. El cliente es opcional, pero hace falta para facturarlo. Al pasar un potencial a cliente, sus proyectos pasan con él. El repositorio es solo un enlace: el CRM no se conecta a GitHub.

## Calendario

Se abre por semana, con una línea de tiempo debajo de cada día. La reunión en la que se está ahora sale destacada y los días sin nada quedan en blanco. Se puede cambiar a mes o año. Cada día enseña las reuniones, los cobros que vencen, los próximos pasos con potenciales, y las tareas con fecha y las entregas de proyectos sin terminar. Al cobrar, cerrar o entregar algo, desaparece del día.
