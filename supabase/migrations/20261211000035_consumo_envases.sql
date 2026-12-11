-- El kardex no descontaba los envases (cajas, cestos, jabas…).
--
-- v_consumo_articulos solo sumaba los productos de la receta de la canasta
-- (canasta_articulos) o del contenido personalizado (orden_items.contenido).
-- El envase elegido en cada pedido (orden_items.envase_id) no entraba, aunque
-- su tipo está vinculado a un producto del inventario (envases.articulo_id).
--
-- Ahora cada unidad pedida descuenta también una unidad de su envase, salvo
-- que ese mismo producto ya esté en la receta o en el contenido (para no
-- descontarlo dos veces).
create or replace view public.v_consumo_articulos with (security_invoker = true) as
select articulo_id, estado, sum(cantidad) as cantidad
from (
  select r.articulo_id, o.estado, oi.cantidad::numeric * r.cantidad as cantidad
  from public.orden_items oi
  join public.ordenes o on o.id = oi.orden_id
  join public.canasta_articulos r on r.canasta_id = oi.canasta_id
  where o.estado <> 'anulada' and o.eliminado_at is null and oi.contenido is null
  union all
  select (e.value ->> 'articulo_id')::uuid, o.estado, oi.cantidad::numeric * (e.value ->> 'cantidad')::numeric
  from public.orden_items oi
  join public.ordenes o on o.id = oi.orden_id
  cross join lateral jsonb_array_elements(oi.contenido) e(value)
  where o.estado <> 'anulada' and o.eliminado_at is null and oi.contenido is not null and (e.value ->> 'articulo_id') is not null
  union all
  -- Envase de cada unidad pedida.
  select t.articulo_id, o.estado, oi.cantidad::numeric
  from public.orden_items oi
  join public.ordenes o on o.id = oi.orden_id
  join public.envases t on t.id = oi.envase_id
  where o.estado <> 'anulada' and o.eliminado_at is null and t.articulo_id is not null
    and not (
      case
        when oi.contenido is null then exists (
          select 1 from public.canasta_articulos r where r.canasta_id = oi.canasta_id and r.articulo_id = t.articulo_id)
        else exists (
          select 1 from jsonb_array_elements(oi.contenido) e(value) where e.value ->> 'articulo_id' = t.articulo_id::text)
      end
    )
) x
group by articulo_id, estado;
