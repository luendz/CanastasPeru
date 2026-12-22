"use client";

import Link from "@/components/Link";
import Script from "next/script";
import { useActionState, useState } from "react";
import { crearPedido, type CheckoutState } from "@/app/(sitio)/checkout/actions";
import ProductComposition from "@/components/ProductComposition";
import AnimatedPrice from "@/components/motion/AnimatedPrice";
import CalendarioEntrega from "@/components/CalendarioEntrega";
import type { DeliveryZone } from "@/lib/catalogo";
import type { Contenido } from "@/lib/contenido";
import { lineasCarrito } from "@/components/CartView";
import { useBorrador } from "@/lib/borrador";
import { useCarrito } from "@/lib/carrito";
import { DIAS_REPARTO_TEXTO, UNIDADES_DELIVERY_GRATIS, deliveryGratis } from "@/lib/entrega";
import { faltaMinimo, formatPrice, type BasketType, type Product } from "@/lib/mock-data";

/** Clave del borrador del checkout en el navegador; la confirmación del pedido lo borra. */
export const BORRADOR_CHECKOUT = "mka-borrador-checkout";

function Section({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="formCard checkoutCard" style={{ "--i": n } as React.CSSProperties}>
      <div className="stepTitle"><span>{n}</span><div><h3>{title}</h3><p>{hint}</p></div></div>
      {children}
    </section>
  );
}

/** pagoEnLinea: Mercado Pago está configurado en el servidor. */
type Props = { products: Product[]; basketTypes: BasketType[]; deliveryZones: DeliveryZone[]; opciones: Contenido["checkout"]; fechas: string[]; pagoEnLinea: boolean };

/** Icono del método de pago: tarjeta (en línea), QR (Yape / Plin) o camión (pago al recibir). */
function IconoPago({ pasarela }: { pasarela: string }) {
  if (pasarela === "mercadopago") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 10h19M6 15h4" /></svg>;
  if (pasarela === "qr") return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h11v10H2zM13 9h4l3 3.5V16h-7" /><circle cx="6" cy="17.5" r="1.8" /><circle cx="16.5" cy="17.5" r="1.8" /></svg>;
}

export default function CheckoutForm({ products, basketTypes, deliveryZones, opciones, fechas, pagoEnLinea }: Props) {
  // Los métodos de pago se editan en Panel → Contenido → Checkout.
  const payMethods = opciones.metodosPago.map((m, i) => ({ id: String(i), label: m.nombre, hint: m.detalle, note: m.nota, pasarela: m.pasarela, enLinea: pagoEnLinea && m.pasarela === "mercadopago" }));
  const [district, setDistrict] = useState("");
  const [otherReceiver, setOtherReceiver] = useState(false);
  const [doc, setDoc] = useState<"boleta" | "factura">("boleta");
  const [pay, setPay] = useState("0");
  const [fecha, setFecha] = useState("");
  // Los datos escritos se conservan si el cliente vuelve al carrito a editar y regresa.
  const borrador = useBorrador(BORRADOR_CHECKOUT, { district, otherReceiver, doc, pay, fecha }, (e) => {
    if (typeof e.district === "string" && deliveryZones.some((z) => z.district === e.district)) setDistrict(e.district);
    if (typeof e.otherReceiver === "boolean") setOtherReceiver(e.otherReceiver);
    if (e.doc === "boleta" || e.doc === "factura") setDoc(e.doc);
    if (typeof e.pay === "string" && payMethods.some((m) => m.id === e.pay)) setPay(e.pay);
    if (typeof e.fecha === "string" && fechas.includes(e.fecha)) setFecha(e.fecha);
  });

  const c = useCarrito();
  const lines = lineasCarrito(c.lineas, products, basketTypes);
  const units = lines.reduce((sum, l) => sum + l.cantidad, 0);
  const sinMinimo = lines.flatMap((l) => {
    const falta = faltaMinimo(l.tipo, l.cantidad);
    return falta ? [`${l.product.name}: ${falta}`] : [];
  });
  const tarjetas = c.tarjetas.activa ? c.tarjetas.cantidad : 0;
  const totalTarjetas = tarjetas * opciones.tarjetaPrecio;
  const subtotal = lines.reduce((sum, l) => sum + l.precio * l.cantidad, 0) + totalTarjetas;
  // Más de 100 canastas: delivery gratis (la base aplica la misma regla).
  const gratis = deliveryGratis(units);
  const tarifa = deliveryZones.find((z) => z.district === district)?.fee;
  const fee = tarifa === undefined ? undefined : gratis ? 0 : tarifa;
  const total = subtotal + (fee ?? 0);
  const metodo = payMethods.find((m) => m.id === pay);
  const enLinea = payMethods.filter((m) => m.enLinea).map((m) => m.label);
  const payNote = metodo?.note;
  const [state, action, pending] = useActionState<CheckoutState, FormData>(crearPedido, {});

  // Identificador de dispositivo que crea security.js: ayuda al antifraude de Mercado Pago a aprobar el pago.
  const enviar = (fd: FormData) => {
    fd.set("dispositivo", (window as { MP_DEVICE_SESSION_ID?: string }).MP_DEVICE_SESSION_ID ?? "");
    action(fd);
  };

  return (
    <div className="checkoutLayout">
      {pagoEnLinea && <Script src="https://www.mercadopago.com/v2/security.js" {...{ view: "checkout" }} />}
      <form id="checkout" className="checkoutForm" action={enviar} {...borrador}>
        <input type="hidden" name="items" value={JSON.stringify(lines.map((l) => ({ slug: l.slug, envase_id: l.tipo.id, cantidad: l.cantidad })))} />
        <input type="hidden" name="tarjetas" value={tarjetas} />
        <input type="hidden" name="dedicatoria" value={tarjetas ? c.tarjetas.dedicatoria : ""} />
        <input type="hidden" name="metodo_pago" value={metodo?.label ?? ""} />
        <input type="hidden" name="comprobante" value={doc} />
        <Section n={1} title="Datos de contacto" hint="Te enviaremos la confirmación y el seguimiento del pedido.">
          <div className="formGrid">
            <label>Nombres<input className="input" name="nombres" autoComplete="given-name" placeholder="Ej. Ana María" required maxLength={80} /></label>
            <label>Apellidos<input className="input" name="apellidos" autoComplete="family-name" placeholder="Ej. Pérez Gómez" maxLength={80} /></label>
            <label>Correo<input className="input" name="email" type="email" autoComplete="email" placeholder="correo@ejemplo.com" maxLength={160} /></label>
            <label>Celular<input className="input" name="telefono" type="tel" autoComplete="tel" placeholder="999 999 999" maxLength={40} /></label>
          </div>
        </Section>

        <Section n={2} title="Entrega" hint={`Repartimos ${DIAS_REPARTO_TEXTO}.`}>
          <div className="formGrid">
            <label>Distrito
              <select className="select" name="distrito" data-borrador="no" value={district} onChange={(e) => setDistrict(e.target.value)} required>
                <option value="">Selecciona distrito</option>
                {deliveryZones.map((z) => <option key={z.district} value={z.district}>{z.district} · {gratis ? "Gratis" : formatPrice(z.fee)}</option>)}
              </select>
            </label>
            <div className="campoFecha">Fecha de entrega
              <CalendarioEntrega name="fecha_entrega" fechas={fechas} valor={fecha} onValor={setFecha} />
            </div>
            <label className="wide">Dirección<input className="input" name="direccion" autoComplete="street-address" placeholder="Av. / Jr. / Calle, número, dpto." maxLength={300} /></label>
            <label className="wide">Referencia<input className="input" name="referencia" placeholder="Frente al parque, portón negro…" maxLength={300} /></label>
          </div>

          <p className="entregaNota">{gratis ? "🎁 Tu pedido tiene delivery gratis." : `🎁 Delivery gratis en pedidos de más de ${UNIDADES_DELIVERY_GRATIS} canastas.`}</p>

          <label className="toggleRow">
            <input type="checkbox" checked={otherReceiver} onChange={(e) => setOtherReceiver(e.target.checked)} />
            <span><strong>Lo recibe otra persona</strong><small>Ideal si es un regalo sorpresa.</small></span>
          </label>
          {otherReceiver && (
            <div className="formGrid topSpace">
              <label>Nombre de quien recibe<input className="input" name="recibe_nombre" placeholder="Ej. Juan Pérez" maxLength={160} /></label>
              <label>Celular de quien recibe<input className="input" name="recibe_telefono" type="tel" placeholder="999 999 999" maxLength={40} /></label>
            </div>
          )}

        </Section>

        <Section n={3} title="Comprobante" hint="Elige cómo emitimos tu comprobante electrónico.">
          <div className="choiceGrid">
            <label className="choice">
              <input type="radio" name="doc" checked={doc === "boleta"} onChange={() => setDoc("boleta")} />
              <span><strong>Boleta</strong><small>Con DNI, para personas</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="doc" checked={doc === "factura"} onChange={() => setDoc("factura")} />
              <span><strong>Factura</strong><small>Con RUC, para empresas</small></span>
            </label>
          </div>
          {doc === "boleta" ? (
            <div className="formGrid topSpace">
              <label>DNI<input className="input" name="dni" inputMode="numeric" maxLength={8} placeholder="12345678" /></label>
              <label>Nombres completos<input className="input" name="nombre_comprobante" placeholder="Como figura en el DNI" maxLength={200} /></label>
            </div>
          ) : (
            <div className="formGrid topSpace">
              <label>RUC<input className="input" name="ruc" inputMode="numeric" maxLength={11} placeholder="20XXXXXXXXX" /></label>
              <label>Razón social<input className="input" name="razon_social" placeholder="Empresa S.A.C." maxLength={200} /></label>
              <label className="wide">Dirección fiscal<input className="input" name="direccion_fiscal" placeholder="Dirección registrada en SUNAT" maxLength={300} /></label>
            </div>
          )}
        </Section>

        <Section n={4} title="Método de pago" hint={enLinea.length ? `Con ${enLinea.join(" o ")} pagas en línea en Mercado Pago${enLinea.length < payMethods.length ? "; los demás métodos los confirmamos contigo" : ""}.` : "Te indicaremos cómo completar el pago al registrar el pedido."}>
          <div className="choiceGrid choiceGrid3">
            {payMethods.map((m) => (
              <label className="choice" key={m.id}>
                <input type="radio" name="pay" checked={pay === m.id} onChange={() => setPay(m.id)} />
                <span><strong>{m.label}</strong><small>{m.hint}</small></span>
              </label>
            ))}
          </div>
          {metodo && (metodo.hint || payNote) && (
            <div className="payNote">
              <span className="payNoteMetodo"><IconoPago pasarela={metodo.pasarela} />{metodo.label}</span>
              {metodo.hint && <strong className="payNoteTitulo">{metodo.hint}</strong>}
              {payNote && <p>{payNote}</p>}
            </div>
          )}
        </Section>
      </form>

      <aside className="summaryCard sticky checkoutSummary">
        <div className="summaryHead">
          <h3>Tu pedido</h3>
          <Link className="textLink" href="/carrito">Editar</Link>
        </div>
        <ul className="summaryItems">
          {lines.map((l) => (
            <li key={`${l.slug}|${l.tipo.id}`}>
              <span className="summaryThumb">
                <span className="cartThumbStage"><ProductComposition product={l.product} baseImage={l.tipo.image} envaseId={l.tipo.id} /></span>
                <b>{l.cantidad}</b>
              </span>
              <span className="summaryItemName">{l.product.name}<small>{l.tipo.label} · {formatPrice(l.precio)} c/u</small></span>
              <strong>{formatPrice(l.precio * l.cantidad)}</strong>
            </li>
          ))}
          {tarjetas > 0 && (
            <li>
              <span className="summaryThumb summaryThumbCard" aria-hidden="true">✉<b>{tarjetas}</b></span>
              <span className="summaryItemName">Tarjeta de dedicatoria<small>{formatPrice(opciones.tarjetaPrecio)} c/u</small></span>
              <strong>{formatPrice(totalTarjetas)}</strong>
            </li>
          )}
        </ul>
        <hr />
        <div><span>Subtotal ({units} {units === 1 ? "canasta" : "canastas"}{tarjetas ? ` y ${tarjetas} ${tarjetas === 1 ? "tarjeta" : "tarjetas"}` : ""})</span><strong>{formatPrice(subtotal)}</strong></div>
        <div><span>Delivery{district && ` · ${district}`}</span>{fee === 0 && gratis ? <strong>Gratis</strong> : fee !== undefined ? <strong><AnimatedPrice value={fee} duration={400} /></strong> : <span className="muted">Elige un distrito</span>}</div>
        <hr />
        <div className="summaryTotal"><span>Total</span><strong><AnimatedPrice value={total} /></strong></div>
        <p className="muted summaryTax">{opciones.notaImpuestos}</p>
        <label className="termsRow">
          <input type="checkbox" name="terminos" form="checkout" defaultChecked />
          <span>Acepto los términos y la política de privacidad.</span>
        </label>
        {sinMinimo.map((m) => <p className="checkoutError" role="alert" key={m}>{m} <Link href="/carrito">Ajustar en el carrito →</Link></p>)}
        {state.error && <p className="checkoutError" role="alert">{state.error}</p>}
        <button className="btn btnPrimary full payBtn" type="submit" form="checkout" disabled={pending || lines.length === 0 || sinMinimo.length > 0}>
          {pending ? (metodo?.enLinea ? "Yendo a Mercado Pago…" : "Registrando pedido…") : <>{metodo?.enLinea ? "Pagar" : "Confirmar pedido"}&nbsp;<AnimatedPrice value={total} /></>}
        </button>
        <p className="muted summaryFoot">{metodo?.enLinea ? "Pago seguro con Mercado Pago: aquí no se ingresan datos de tarjeta." : "Registramos tu pedido y te contactamos para confirmar el pago."}</p>
      </aside>
    </div>
  );
}
