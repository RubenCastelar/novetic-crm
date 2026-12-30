-- Un proyecto puede ser para un potencial; al convertirlo pasa a su cliente.
alter table proyectos add column potencial_id integer references potenciales(id) on delete set null;
