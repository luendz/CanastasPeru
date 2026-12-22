import { headers } from "next/headers";
import { compradorPreferencia, envioPreferencia, itemsPreferencia, type DatosComprador, type LineaPreferencia } from "@/lib/preferencia-mp";

/*
 * Mercado Pago (Checkout Pro) con su API REST, sin SDK: funciona igual en
 * Node y en Cloudflare Workers. Solo se usa en el servidor; el access token
 * y la clave del webhook son secretos del Worker, nunca NEXT_PUBLIC_*.
 */

const API = "https://api.mercadopago.com";

/** Valor de la columna "Pasarela" de un método de pago que cobra con Mercado Pago. */
export const PASARELA_MP = "mercadopago";

// Sin espacios ni saltos de línea que se cuelan al pegar el token en Cloudflare.
const token = () => process.env.MP_ACCESS_TOKEN?.trim() ?? "";

/** Sin access token, los métodos marcados con Mercado Pago se comportan como manuales. */
export const mercadoPagoConfigurado = () => Boolean(token());

/**
 * MP_MODO_PRUEBA=1 mientras se usan credenciales de prueba: no se envía el
 * correo del cliente, porque un correo real junto a un vendedor de prueba hace
 * fallar el pago ("una de las partes es de prueba").
 */
const modoPrueba = () => ["1", "true", "si", "sí"].includes((process.env.MP_MODO_PRUEBA ?? "").trim().toLowerCase());

/** URL pública del sitio: SITIO_URL si está definida o, si no, la del pedido actual. */
export async function urlSitio() {
  const fija = process.env.SITIO_URL?.replace(/\/+$/, "");
  if (fija) return fija;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function api<T>(ruta: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${ruta}`, {
    ...init,
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Mercado Pago respondió ${res.status} en ${ruta}: ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}

/** Identificador de dispositivo de Mercado Pago (security.js). Llega del navegador: solo se acepta con forma de identificador. */
export const dispositivoValido = (id: unknown): string => (typeof id === "string" && /^[\w:.=+/-]{1,300}$/.test(id) ? id : "");

/** referencia: IP-… (intento con tarjeta, aún sin orden) u OP-… (orden ya creada). */
type Preferencia = { referencia: string; total: number; lineas: LineaPreferencia[]; datos: DatosComprador; dispositivo: string };

/**
 * Crea la preferencia de pago y devuelve la URL de Mercado Pago a la que se
 * lleva al cliente. Los productos se detallan, pero siempre suman el total que
 * calculó la base, para que coincida con el pedido.
 */
export async function crearPreferencia({ referencia, total, lineas, datos, dispositivo }: Preferencia): Promise<string> {
  const sitio = await urlSitio();
  const intento = referencia.startsWith("IP-");
  const vuelta = `${sitio}/confirmacion?${intento ? "ref" : "pedido"}=${encodeURIComponent(referencia)}`;
  const publica = !/^http:\/\/(localhost|127\.0\.0\.1)/.test(sitio);
  const pref = await api<{ init_point: string }>("/checkout/preferences", {
    method: "POST",
    headers: { "X-Idempotency-Key": `${referencia}-${Date.now()}`, ...(dispositivo && { "X-meli-session-id": dispositivo }) },
    body: JSON.stringify({
      items: itemsPreferencia(referencia, total, lineas),
      // Los datos del comprador ayudan al antifraude de Mercado Pago y le ahorran escribirlos.
      payer: compradorPreferencia(datos, !modoPrueba()),
      shipments: envioPreferencia(datos),
      external_reference: referencia,
      back_urls: { success: vuelta, pending: vuelta, failure: vuelta },
      // Mercado Pago solo acepta auto_return y notificaciones con URLs públicas.
      auto_return: publica ? "approved" : undefined,
      notification_url: publica ? `${sitio}/api/mercadopago/webhook` : undefined,
      statement_descriptor: "MKA CANASTAS",
    }),
  });
  return pref.init_point;
}

export type PagoMP = {
  id: number;
  status: string;
  status_detail: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
};

/** Consulta un pago en la API: la única fuente confiable de su estado. */
export const obtenerPago = (id: string) => api<PagoMP>(`/v1/payments/${encodeURIComponent(id)}`);

/**
 * Valida la firma x-signature de una notificación (HMAC-SHA256 con la clave
 * secreta del webhook, según la documentación de Mercado Pago).
 */
export async function firmaValida({ firma, requestId, dataId }: { firma: string | null; requestId: string | null; dataId: string }) {
  const secreto = process.env.MP_WEBHOOK_SECRET?.trim();
  if (!secreto || !firma) return false;
  const partes = Object.fromEntries(firma.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  if (!partes.ts || !partes.v1) return false;

  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  const manifiesto = `${id ? `id:${id};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${partes.ts};`;
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(manifiesto)));
  const calculada = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

  // Comparación en tiempo constante.
  if (calculada.length !== partes.v1.length) return false;
  let dif = 0;
  for (let i = 0; i < calculada.length; i++) dif |= calculada.charCodeAt(i) ^ partes.v1.charCodeAt(i);
  return dif === 0;
}
