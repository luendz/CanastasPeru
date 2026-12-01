import Link from "@/components/Link";
import Enfasis from "@/components/Enfasis";
import Icono from "@/components/Icono";
import ProductCard from "@/components/ProductCard";
import Reveal from "@/components/motion/Reveal";
import type { Contenido } from "@/lib/contenido";
import { LINEAS, lineaDe, productosDe, type Linea } from "@/lib/lineas";
import type { Product } from "@/lib/mock-data";

type Props = {
  products: Product[];
  textos: Contenido["catalogo"];
  /** Líneas a mostrar, en orden. */
  lineas: Linea["id"][];
  actual?: Linea["id"];
  cabecera: { etiqueta: string; titulo: string; texto: string };
};

const i = (n: number) => ({ "--i": n }) as React.CSSProperties;

/** Catálogo agrupado por línea: Económicas, Premium, Ejecutivas (y Boxes). */
export default function CatalogoLineas({ products, textos, lineas, actual, cabecera }: Props) {
  const secciones = lineas.map((id) => {
    const n = LINEAS.findIndex((l) => l.id === id);
    return { linea: LINEAS[n], texto: textos.lineas[n], productos: productosDe(products, id) };
  });
  // Canastas con una categoría fuera de las líneas: se muestran al final para no perderlas.
  const otras = !actual ? products.filter((p) => !lineaDe(p)) : [];
  const esBoxes = actual === "boxes";

  return (
    <>
      {/* Igual en Canastas y Boxes: se va directo a los productos. */}
      <h1 className="srOnly">{cabecera.titulo.replace(/\*/g, "")}</h1>

      <section className="shell catalogBody catalogBodyDirecto">
        {!esBoxes && (
          <nav className="chipRow lineasTabs" aria-label="Líneas de canastas">
            <Link className="chip" href="/canastas" aria-current={!actual ? "page" : undefined}>Todas</Link>
            {LINEAS.filter((l) => l.id !== "boxes").map((l) => (
              <Link key={l.id} className="chip" href={`/canastas/${l.id}`} aria-current={actual === l.id ? "page" : undefined}>{l.titulo}</Link>
            ))}
          </nav>
        )}

        {secciones.map(({ linea, texto, productos }) => (
          <section key={linea.id} className="lineaSeccion" id={linea.id}>
            {(!actual || lineas.length > 1 || esBoxes) && (
              <div className="lineaHead">
                <h2>{texto?.titulo ?? linea.titulo}</h2>
                {texto?.texto && <p>{texto.texto}</p>}
              </div>
            )}
            {productos.length > 0 ? (
              <Reveal className="productGrid catalogGrid" threshold={0.1}>
                {productos.map((product, n) => (
                  <div className="gridItem" data-reveal-item style={i(n)} key={product.slug}>
                    <ProductCard product={product} />
                  </div>
                ))}
              </Reveal>
            ) : esBoxes ? (
              <div className="boxesPronto">
                <span className="boxesProntoIcono" aria-hidden="true"><Icono nombre="regalo" /></span>
                <h2>Nuestros boxes navideños llegan <em>muy pronto</em></h2>
                <p>Estamos preparando boxes listos para regalar. Mientras tanto, descubre nuestras canastas o pídenos un regalo a tu medida.</p>
                <div className="boxesProntoBotones">
                  <Link className="btn btnPrimary" href="/canastas">Ver canastas <Icono nombre="flecha" /></Link>
                  <Link className="btn btnGhost" href="/cotizacion">Pedir cotización</Link>
                </div>
              </div>
            ) : (
              <p className="lineaVacia">Muy pronto tendremos {linea.titulo.toLowerCase()} disponibles. <Link href="/cotizacion">Consúltanos por una a medida →</Link></p>
            )}
          </section>
        ))}

        {otras.length > 0 && (
          <section className="lineaSeccion">
            <div className="lineaHead"><h2>Otras canastas</h2></div>
            <div className="productGrid catalogGrid">
              {otras.map((product) => <div className="gridItem" key={product.slug}><ProductCard product={product} /></div>)}
            </div>
          </section>
        )}

        <Reveal className="catalogCta">
          <div>
            <h3 data-reveal-item style={i(0)}><Enfasis text={textos.ctaTitulo} /></h3>
            <p>{textos.ctaTexto}</p>
          </div>
          <Link className="btn btnPrimary" href="/cotizacion">{textos.ctaBoton}</Link>
        </Reveal>
      </section>
    </>
  );
}
