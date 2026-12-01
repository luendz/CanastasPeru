import Link from "@/components/Link";
import { requireAdmin } from "@/lib/admin/auth";
import { fecha, fechaCorta, soles } from "@/lib/admin/format";
import { CANALES, ESTADOS_ORDEN, labelCanal, type Orden } from "@/lib/admin/types";
import BotonEliminar from "../BotonEliminar";
import { eliminarOrden, restaurarOrden } from "./actions";
import BotonPdfOrden from "./BotonPdfOrden";
import EstadoRapido from "./EstadoRapido";

export const metadata = { title: "Órdenes" };

type Search = { estado?: string; canal?: string; q?: string };

export default async function OrdenesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { supabase } = await requireAdmin();
  const { estado = "", canal = "", q = "" } = await searchParams;

  let query = supabase.from("ordenes").select("*").order("created_at", { ascending: false }).limit(200);
  // "eliminadas" muestra solo lo eliminado; el resto, solo lo vigente.
  const eliminadas = estado === "eliminadas";
  query = eliminadas ? query.not("eliminado_at", "is", null) : query.is("eliminado_at", null);
  if (estado && !eliminadas) query = query.eq("estado", estado);
  if (canal) query = query.eq("canal", canal);
  const texto = q.trim().replace(/[%,()]/g, "");
  if (texto) query = query.or(`numero.ilike.%${texto}%,cliente_nombre.ilike.%${texto}%,cliente_email.ilike.%${texto}%`);
  const { data, error } = await query;
  const ordenes = (data ?? []) as Orden[];
  const { count: intentosPendientes } = await supabase.from("intentos_pago").select("id", { count: "exact", head: true }).eq("estado", "pendiente");

  return (
    <>
      <header className="admHead">
        <div>
          <h1>Órdenes de pedido</h1>
          <p className="admMuted">Se crean solas con cada compra de la web y al aprobar una cotización. Con tarjeta, solo cuando el pago se aprueba.</p>
        </div>
        <Link className="admBtn" href="/admin/ordenes/intentos">Pagos no completados{intentosPendientes ? ` (${intentosPendientes})` : ""}</Link>
      </header>

      <form className="admFilters" method="get">
        <input className="admInput" name="q" defaultValue={q} placeholder="Buscar por número, cliente o correo" />
        <select className="admInput" name="estado" defaultValue={estado}>
          <option value="">Todos los estados</option>
          {ESTADOS_ORDEN.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          <option value="eliminadas">Eliminadas</option>
        </select>
        <select className="admInput" name="canal" defaultValue={canal}>
          <option value="">Todos los orígenes</option>
          {CANALES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <button className="admBtn" type="submit">Filtrar</button>
        {(estado || canal || q) && <Link className="admLinkMuted" href="/admin/ordenes">Limpiar</Link>}
      </form>

      {error && <p className="admError">No se pudieron cargar las órdenes: {error.message}</p>}

      <div className="admCard admCardFlush">
        {ordenes.length === 0 ? (
          <p className="admEmpty">No hay órdenes con estos filtros.</p>
        ) : (
          <table className="admTable">
            <thead>
              <tr><th>N.º</th><th>Creada</th><th>Cliente</th><th>Origen</th><th>Entrega</th><th className="num">Total</th><th>Pago</th><th>Estado</th><th><span className="admSrOnly">Acciones</span></th></tr>
            </thead>
            <tbody>
              {ordenes.map((o) => (
                <tr key={o.id}>
                  <td><Link className="admStrongLink" href={`/admin/ordenes/${o.id}`}>{o.numero}</Link></td>
                  <td>{fechaCorta(o.created_at)}</td>
                  <td>{o.cliente_nombre}<small className="admMuted admBlock">{o.cliente_email ?? o.cliente_telefono ?? ""}</small></td>
                  <td>{labelCanal(o.canal)}{o.origen === "cotizacion" && <small className="admMuted admBlock">Cotización</small>}</td>
                  <td>{fecha(o.fecha_entrega)}<small className="admMuted admBlock">{o.distrito ?? ""}</small></td>
                  <td className="num">{soles(o.total)}</td>
                  <td><span className="admBadge" data-pago={o.estado_pago}>{o.estado_pago === "pagado" ? "Pagado" : "Pendiente"}</span>{o.comprobante_pago && o.estado_pago !== "pagado" && <small className="admMuted admBlock">Comprobante por revisar</small>}</td>
                  <td><EstadoRapido id={o.id} numero={o.numero} estado={o.estado} /></td>
                  <td>
                    <div className="admFilaAcciones">
                      <BotonPdfOrden id={o.id} numero={o.numero} compacto />
                      {o.eliminado_at ? (
                        <BotonEliminar id={o.id} accion={restaurarOrden} tipo="restaurar" mensaje={`¿Restaurar la orden ${o.numero}?`} />
                      ) : (
                        <BotonEliminar id={o.id} accion={eliminarOrden} mensaje={`¿Eliminar la orden ${o.numero}? Podrás restaurarla desde el filtro Eliminadas.`} />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
