/*
 * Cuerpo de la preferencia de Mercado Pago. Lleva los productos, el comprador
 * y la entrega porque su antifraude rechaza (cc_rejected_high_risk) los pagos
 * con pocos datos. Sin dependencias, para probarlo con
 * `node scripts/probar-preferencia-mp.mjs`.
 */

export type LineaPreferencia = { nombre: string; cantidad: number; precio: number };

/** Datos del checkout, con la forma en que se guardan en intentos_pago.datos. */
export type DatosComprador = {
  cliente?: { nombre?: string; nombres?: string; apellidos?: string; email?: string; telefono?: string };
  comprobante?: { documento?: string };
  entrega?: { distrito?: string; direccion?: string };
};

const centimos = (n: number) => Math.round(n * 100);

/** Una línea por producto más el delivery; si no cuadran con el total de la base, una sola línea con ese total. */
export function itemsPreferencia(referencia: string, total: number, lineas: LineaPreferencia[]) {
  const item = (id: string, title: string, quantity: number, precio: number, category_id: string) => ({ id, title, quantity, unit_price: centimos(precio) / 100, currency_id: "PEN", category_id });
  const delivery = centimos(total) - lineas.reduce((s, l) => s + centimos(l.precio) * l.cantidad, 0);
  const validas = lineas.length > 0 && lineas.every((l) => l.nombre && l.precio > 0 && Number.isInteger(l.cantidad) && l.cantidad > 0);
  if (!validas || delivery < 0) return [item(referencia, "Pedido MKA Canastas", 1, total, "others")];
  return [
    ...lineas.map((l, i) => item(`${referencia}-${i + 1}`, l.nombre, l.cantidad, l.precio, "others")),
    ...(delivery ? [item(`${referencia}-delivery`, "Delivery", 1, delivery / 100, "services")] : []),
  ];
}

/** Comprador: los datos incompletos o mal escritos se omiten para que Mercado Pago no rechace la preferencia. */
export function compradorPreferencia({ cliente, comprobante }: DatosComprador, conCorreo: boolean) {
  const celular = (cliente?.telefono ?? "").replace(/\D/g, "").replace(/^(00)?51(?=9\d{8}$)/, "");
  const documento = (comprobante?.documento ?? "").replace(/\D/g, "");
  const tipo = documento.length === 8 ? "DNI" : documento.length === 11 ? "RUC" : null;
  return {
    name: cliente?.nombres || cliente?.nombre || undefined,
    surname: cliente?.apellidos || undefined,
    email: (conCorreo && cliente?.email) || undefined,
    phone: /^9\d{8}$/.test(celular) ? { area_code: "51", number: celular } : undefined,
    identification: tipo ? { type: tipo, number: documento } : undefined,
  };
}

/** Dirección de entrega: va en el envío y no en el comprador, porque muchos pedidos son regalos. */
export const envioPreferencia = ({ entrega }: DatosComprador) =>
  entrega?.direccion ? { receiver_address: { street_name: entrega.direccion, city_name: entrega.distrito || undefined, country_name: "Perú" } } : undefined;
