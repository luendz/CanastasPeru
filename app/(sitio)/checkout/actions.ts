"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { esProvincia } from "@/lib/admin/delivery";
import { getCatalogo } from "@/lib/catalogo";
import { getContenido } from "@/lib/contenido";
import { esFechaReparto } from "@/lib/entrega";
import { PASARELA_MP, crearPreferencia, dispositivoValido, mercadoPagoConfigurado } from "@/lib/mercadopago";
import { envaseElegido, faltaMinimo } from "@/lib/mock-data";
import { notificarPedidoRegistrado } from "@/lib/notificaciones";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export type CheckoutState = { error?: string };

const campo = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/**
 * Registra el pedido del checkout. Los precios y el delivery los recalcula
 * la base (calcular_orden_web); aquí solo se envían los datos.
 */
export async function crearPedido(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  const nombre = [campo(fd, "nombres"), campo(fd, "apellidos")].filter(Boolean).join(" ");
  if (!nombre) return { error: "Escribe tu nombre para continuar." };
  if (!campo(fd, "email") && !campo(fd, "telefono")) return { error: "Déjanos un correo o un celular para confirmarte el pedido." };
  if (!campo(fd, "distrito")) return { error: "Elige el distrito de entrega." };
  if (esProvincia(campo(fd, "distrito"))) return { error: "Los envíos a provincia se atienden por cotización. Solicítala en la sección Cotizar." };
  if (!esFechaReparto(campo(fd, "fecha_entrega"))) return { error: "Elige una fecha de reparto: martes, jueves o sábado." };
  if (!fd.get("terminos")) return { error: "Acepta los términos para continuar." };

  let items: { slug: string; envase_id?: string; cantidad: number }[] = [];
  try {
    items = JSON.parse(campo(fd, "items"));
  } catch {
    return { error: "No pudimos leer tu carrito." };
  }
  if (!items.length) return { error: "Tu carrito está vacío." };

  // El mínimo de unidades de cada envase se vuelve a revisar aquí: el carrito vive en el navegador.
  const catalogo = await getCatalogo();
  for (const i of items) {
    const p = catalogo.products.find((x) => x.slug === i.slug);
    if (!p) continue;
    const falta = faltaMinimo(envaseElegido(catalogo.basketTypes, p, i.envase_id), Number(i.cantidad) || 0);
    if (falta) return { error: `${p.name}: ${falta}` };
  }

  // Sin Supabase configurado, la tienda funciona como demostración.
  if (!supabaseConfigurado) redirect("/confirmacion");

  const factura = campo(fd, "comprobante") === "factura";
  const datos = {
    cliente: { nombre, nombres: campo(fd, "nombres"), apellidos: campo(fd, "apellidos"), email: campo(fd, "email"), telefono: campo(fd, "telefono") },
    comprobante: {
      tipo: factura ? "factura" : "boleta",
      documento: campo(fd, factura ? "ruc" : "dni"),
      nombre: campo(fd, factura ? "razon_social" : "nombre_comprobante"),
      direccion_fiscal: factura ? campo(fd, "direccion_fiscal") : "",
    },
    entrega: {
      distrito: campo(fd, "distrito"),
      direccion: campo(fd, "direccion"),
      referencia: campo(fd, "referencia"),
      fecha: campo(fd, "fecha_entrega"),
      recibe_nombre: campo(fd, "recibe_nombre"),
      recibe_telefono: campo(fd, "recibe_telefono"),
    },
    tarjetas: { cantidad: Math.max(0, Math.round(Number(campo(fd, "tarjetas")) || 0)), dedicatoria: campo(fd, "dedicatoria") },
    metodo_pago: campo(fd, "metodo_pago"),
    items: items.map((i) => ({ slug: i.slug, envase_id: i.envase_id ?? "", cantidad: i.cantidad })),
  };

  // El método se busca en el contenido del servidor: el navegador solo envía su nombre.
  const { checkout } = await getContenido();
  const metodo = checkout.metodosPago.find((m) => m.nombre === campo(fd, "metodo_pago"));
  const enLinea = metodo?.pasarela === PASARELA_MP && mercadoPagoConfigurado();

  /*
   * Con tarjeta (Mercado Pago) solo se guarda un intento: la orden, su número
   * y los correos llegan cuando Mercado Pago aprueba el pago (lib/pagos-mp.ts).
   * Así, cerrar la pasarela sin pagar no deja pedidos fantasma.
   * Con pago manual (Yape, transferencia…) la orden se crea al momento.
   */
  const supabase = await createClient();
  const { data, error } = enLinea
    ? await supabase.rpc("crear_intento_pago", { p: datos })
    : await supabase.rpc("crear_orden_web", { p: datos });

  if (error || !data) return { error: "No pudimos registrar tu pedido. Inténtalo de nuevo en unos minutos." };

  const { numero = "", referencia = "", total } = data as { numero?: string; referencia?: string; total: number };

  // Resumen para la página de confirmación (cookie privada de una hora; nada personal va en la URL).
  const { products, basketTypes } = catalogo;
  const lineas = items.flatMap((i) => {
    const p = products.find((x) => x.slug === i.slug);
    if (!p) return [];
    const tipo = envaseElegido(basketTypes, p, i.envase_id);
    return [{ nombre: p.name, detalle: tipo.label, cantidad: i.cantidad, precio: tipo.precio }];
  });
  const tarjetas = datos.tarjetas.cantidad;
  if (tarjetas) lineas.push({ nombre: "Tarjeta de dedicatoria", detalle: "", cantidad: tarjetas, precio: checkout.tarjetaPrecio });

  // Correos (Brevo) después de responder, solo si la orden ya existe (pago manual).
  if (numero) {
    const subtotalLineas = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);
    after(() =>
      notificarPedidoRegistrado({
        numero,
        nombre,
        email: campo(fd, "email") || null,
        telefono: campo(fd, "telefono") || null,
        total: Number(total),
        delivery: Math.max(0, Math.round((Number(total) - subtotalLineas) * 100) / 100),
        fechaEntrega: campo(fd, "fecha_entrega"),
        distrito: campo(fd, "distrito"),
        metodoPago: campo(fd, "metodo_pago"),
        lineas: lineas.map((l) => ({ nombre: l.nombre, detalle: l.detalle, cantidad: l.cantidad, subtotal: l.precio * l.cantidad })),
      }),
    );
  }

  const dispositivo = enLinea ? dispositivoValido(fd.get("dispositivo")) : "";
  (await cookies()).set(
    "mka-pedido",
    JSON.stringify({
      numero,
      referencia,
      total: Number(total),
      lineas,
      distrito: campo(fd, "distrito"),
      fecha: campo(fd, "fecha_entrega"),
      pago: campo(fd, "metodo_pago"),
      enLinea,
      dispositivo,
      comprobante: factura ? "Factura" : "Boleta",
      correo: campo(fd, "email"),
      nombre,
    }),
    { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 3600, path: "/confirmacion" },
  );

  if (!enLinea) redirect(`/confirmacion?pedido=${encodeURIComponent(numero)}&total=${Number(total).toFixed(2)}`);

  // Si Mercado Pago falla, la confirmación ofrece reintentar el pago (el intento queda guardado).
  let urlPago: string;
  try {
    urlPago = await crearPreferencia({ referencia, total: Number(total), lineas, datos, dispositivo });
  } catch (e) {
    console.error(`No se pudo crear la preferencia de Mercado Pago: ${e instanceof Error ? e.message : String(e)}`);
    redirect(`/confirmacion?ref=${encodeURIComponent(referencia)}&status=error`);
  }
  redirect(urlPago);
}
