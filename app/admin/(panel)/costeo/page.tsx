import Link from "@/components/Link";
import { requireAdmin } from "@/lib/admin/auth";
import { numero, soles } from "@/lib/admin/format";
import type { CostoInsumo, CosteoCanasta, Insumo, Receta } from "@/lib/admin/types";
import { LINEAS } from "@/lib/lineas";

export const metadata = { title: "Costeo por canasta" };

export default async function CosteoPage() {
  const { supabase } = await requireAdmin();
  const [{ data: costeo }, { data: prods }, { data: recetas }, { data: costos }, { data: insumos }] = await Promise.all([
    supabase.from("v_costeo_canastas").select("*").order("precio"),
    supabase.from("canastas").select("id,categoria,activo"),
    supabase.from("canasta_articulos").select("*").order("orden"),
    supabase.from("v_costo_articulos").select("*"),
    supabase.from("articulos").select("*").order("tipo").order("nombre"),
  ]);
  const canastas = (costeo ?? []) as CosteoCanasta[];
  const lista = (recetas ?? []) as Receta[];
  const costoDe = new Map(((costos ?? []) as CostoInsumo[]).map((c) => [c.articulo_id, c]));
  const todos = (insumos ?? []) as Insumo[];
  const infoDe = new Map(((prods ?? []) as { id: string; categoria: string; activo: boolean }[]).map((x) => [x.id, x]));
  const normal = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const grupos = [
    ...LINEAS.map((l) => ({
      titulo: l.titulo,
      id: l.id,
      canastas: canastas.filter((c) => normal(infoDe.get(c.canasta_id)?.categoria ?? "").startsWith(normal(l.categoria).slice(0, 6))),
    })),
  ];
  const agrupadas = new Set(grupos.flatMap((g) => g.canastas.map((c) => c.canasta_id)));
  const otras = canastas.filter((c) => !agrupadas.has(c.canasta_id));
  if (otras.length) grupos.push({ titulo: "Otras canastas", id: "economicas", canastas: otras });

  return (
    <>
      <header className="admHead">
        <div>
          <h1>Costeo por canasta</h1>
          <p className="admMuted">Costo de cada canasta (víveres + presentación), margen y utilidad sobre su valor de venta. Se calcula con la receta y el envase principal de cada canasta; se edita en Catálogo → la canasta → Contenido y envases.</p>
        </div>
      </header>

      {grupos.filter((g) => g.canastas.length).map((g) => (
        <section key={g.titulo} className="admCosteoGrupo" data-linea={g.id}>
          <h2>{g.titulo}</h2>
          <div className="admCosteoGrid">
            {g.canastas.map((c) => (
              <div key={c.canasta_id} className="admCosteoCard">
                <h3>{c.nombre}{infoDe.get(c.canasta_id)?.activo === false && <small> · oculta</small>}</h3>
                <table>
                  <tbody>
                    <tr><td>Costo total de víveres</td><td>{soles(c.costo_viveres ?? 0)}</td></tr>
                    <tr><td>Costo de presentación</td><td>{soles(c.costo_presentacion ?? 0)}</td></tr>
                    <tr className="admFilaFuerte"><td>Costo total de canasta</td><td>{soles(c.costo)}</td></tr>
                    <tr><td>Margen</td><td data-tone={Number(c.margen_pct ?? 0) >= 30 ? "ok" : Number(c.margen_pct ?? 0) >= 10 ? "warn" : "bad"}>{c.margen_pct === null ? "—" : `${numero(c.margen_pct, 1)} %`}</td></tr>
                    <tr><td>Valor venta</td><td>{soles(c.precio)}</td></tr>
                    <tr className="admFilaFuerte"><td>Utilidad</td><td data-tone={Number(c.margen) >= 0 ? "ok" : "bad"}>{soles(c.margen)}</td></tr>
                  </tbody>
                </table>
                <div className="admCosteoPie">
                  <small className="admMuted">{Number(c.articulos_sin_costo) > 0 ? `${c.articulos_sin_costo} productos sin costo` : "Según receta y envase"}</small>
                  <Link className="admLinkMuted" href={`/admin/catalogo/${c.canasta_id}?seccion=receta`}>Editar</Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {canastas.map((c) => {
        const items = lista.filter((r) => r.canasta_id === c.canasta_id);
        return (
          <section className="admCard" id={`receta-${c.slug}`} key={c.canasta_id}>
            <div className="admCardHead"><h2>Receta · {c.nombre}</h2><span className="admMuted">Costo {soles(c.costo)} · precio {soles(c.precio)} · <Link href={`/admin/catalogo/${c.canasta_id}?seccion=receta`}>Editar receta</Link></span></div>
            <table className="admTable admTableCompact">
              <thead><tr><th>N.°</th><th>Insumo</th><th className="num">Cantidad</th><th className="num">Costo prom.</th><th className="num">Subtotal</th></tr></thead>
              <tbody>
                {items.map((r, i) => {
                  const insumo = todos.find((i) => i.id === r.articulo_id);
                  const costo = costoDe.get(r.articulo_id)?.costo_actual;
                  return (
                    <tr key={r.articulo_id}>
                      <td>{i + 1}</td>
                      <td>{insumo?.nombre}<small className="admMuted"> · {insumo?.unidad}</small></td>
                      <td className="num">{numero(r.cantidad, 2)}</td>
                      <td className="num">{costo == null ? <span className="admWarn">sin compras</span> : soles(costo)}</td>
                      <td className="num">{costo == null ? "—" : soles(Number(costo) * Number(r.cantidad))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </>
  );
}
