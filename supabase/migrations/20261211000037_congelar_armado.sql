-- Cambiar el armado de una canasta movía las cotizaciones y los pedidos ya hechos.
--
-- Las líneas sin lista propia (contenido null) se leían con la receta actual
-- de la canasta (canasta_articulos). Cambiar un producto en el armado (p. ej.
-- Avena 3 Ositos → Avena Komilon) cambiaba también las cotizaciones y los
-- pedidos ya registrados, y con ellos el kardex.
--
-- Ahora cada línea guarda una copia del armado al crearse (o al cambiar de
-- canasta). Los cambios en el armado solo valen para las líneas nuevas.

create or replace function public.congelar_armado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.contenido is null and new.canasta_id is not null then
    select jsonb_agg(jsonb_build_object('articulo_id', r.articulo_id, 'nombre', a.nombre, 'cantidad', r.cantidad) order by r.orden, a.nombre)
      into new.contenido
    from public.canasta_articulos r
    join public.articulos a on a.id = r.articulo_id
    where r.canasta_id = new.canasta_id;
  end if;
  return new;
end;
$$;

create trigger congelar_armado
  before insert or update of contenido, canasta_id on public.orden_items
  for each row execute function public.congelar_armado();

create trigger congelar_armado
  before insert or update of contenido, canasta_id on public.cotizacion_items
  for each row execute function public.congelar_armado();

-- Las líneas que ya existen se quedan con el armado que tienen hoy.
update public.orden_items set contenido = null where contenido is null and canasta_id is not null;
update public.cotizacion_items set contenido = null where contenido is null and canasta_id is not null;
