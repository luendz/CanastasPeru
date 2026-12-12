/*
 * PDF de cotizaciones y órdenes de pedido, armado en el navegador con jsPDF
 * según el modelo del cliente. Ambos documentos comparten el mismo formato:
 * encabezado, datos del cliente, detalles, canastas con sus productos,
 * totales, notas, condiciones y firmas.
 * Se importa de forma dinámica para no cargar la librería hasta que se use.
 */
import type { jsPDF } from "jspdf";
import { NOTA_PROVINCIA, NOTA_PROVINCIA_ORDEN, deliveryCotizacion, esProvincia } from "@/lib/admin/delivery";
import { fechaCorta, soles as solesTexto } from "@/lib/admin/format";
import type { ProductoCanasta } from "@/lib/admin/recetas";
import { labelPago, type Cotizacion, type Orden, type OrdenItem } from "@/lib/admin/types";

/** Monto con espacio no separable: "S/" nunca queda en otra línea que la cifra. */
const soles = (n: number | string | null | undefined) => solesTexto(n).replace(/ /g, "\u00A0");

type Marca = { nombre: string; lema: string; logo: string };
type Contacto = { telefono: string; correo: string; ciudad: string };
type Linea = OrdenItem & { envase: string; productos?: ProductoCanasta[] };

export type DatosPdfCotizacion = {
  cotizacion: Cotizacion;
  items: Linea[];
  marca: Marca;
  contacto: Contacto;
  textos: { subtitulo: string; formaPago: string; condiciones: string[] };
};

export type DatosPdfOrden = {
  orden: Orden;
  items: Linea[];
  marca: Marca;
  contacto: Contacto;
  /** Datos de la cotización de origen, si la orden vino de una. */
  cotizacion: Pick<Cotizacion, "numero" | "cargo" | "asesor" | "forma_pago" | "distrito"> | null;
  textos: { subtitulo: string; condiciones: string[] };
};

type Color = [number, number, number];
const VINO: Color = [123, 30, 44];
const TINTA: Color = [36, 25, 21];
const GRIS: Color = [111, 98, 90];
const PINO: Color = [27, 58, 51];
const ORO: Color = [201, 164, 74];
const CREMA: Color = [246, 241, 231];
const LINEA: Color = [221, 212, 196];

/** Logo de la marca en PNG (convierte WebP/JPG con un canvas); si falla, el ícono. */
async function logoPng(url: string): Promise<{ data: string; ancho: number; alto: number } | null> {
  const cargar = (src: string) =>
    new Promise<{ data: string; ancho: number; alto: number } | null>((ok) => {
      if (typeof Image === "undefined") return ok(src.startsWith("data:image/png") ? { data: src, ancho: 1, alto: 1 } : null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          // Se reduce a 360 px como máximo: nítido impreso y liviano en el PDF.
          const escala = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight));
          const c = document.createElement("canvas");
          c.width = Math.round(img.naturalWidth * escala);
          c.height = Math.round(img.naturalHeight * escala);
          c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
          ok({ data: c.toDataURL("image/png"), ancho: c.width, alto: c.height });
        } catch {
          ok(null);
        }
      };
      img.onerror = () => ok(null);
      img.src = src;
    });
  return (await cargar(url)) ?? (await cargar("/marca/mka-logo-color.webp"));
}

/* ---------- Monto en letras ---------- */

const UNIDADES = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

function letrasMenorMil(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cien";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const resto = r < 30 ? UNIDADES[r] : `${DECENAS[Math.floor(r / 10)]}${r % 10 ? ` y ${UNIDADES[r % 10]}` : ""}`;
  return [CENTENAS[c], resto].filter(Boolean).join(" ");
}

/** 419.5 → "Cuatrocientos diecinueve con 50/100 soles". */
export function montoEnLetras(monto: number) {
  const entero = Math.floor(monto + 1e-9);
  const centimos = Math.round((monto - entero) * 100);
  const millones = Math.floor(entero / 1_000_000);
  const miles = Math.floor((entero % 1_000_000) / 1000);
  const resto = entero % 1000;
  const apocope = (t: string) => t.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
  const partes = [
    millones ? (millones === 1 ? "un millón" : `${apocope(letrasMenorMil(millones))} millones`) : "",
    miles ? (miles === 1 ? "mil" : `${apocope(letrasMenorMil(miles))} mil`) : "",
    letrasMenorMil(resto),
  ].filter(Boolean);
  const texto = partes.length ? partes.join(" ") : "cero";
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} con ${String(centimos).padStart(2, "0")}/100 soles`;
}

/* ---------- Documento comercial ---------- */

type Dato = [string, string | null | undefined];

type Documento = {
  titulo: string;
  numero: string;
  subtitulo: string;
  marca: Marca;
  contacto: Contacto;
  cliente: Dato[];
  /** Secciones de datos tras el cliente, cada una con su barra de título. */
  secciones: [string, Dato[]][];
  items: Linea[];
  /** Filas previas al total (el total siempre va al final, en vino). */
  totales: [string, number][];
  total: number;
  etiquetaTotal: string;
  notas: string[];
  condiciones: string[];
  autorizado: string | null;
  firmas: [string, string];
  archivo: string;
  /** Franja de estado para producción (solo en la orden de pedido). */
  estado?: { pago: string; entrega: string; metodoPago: string };
};

const nombreArchivo = (prefijo: string, numero: string, cliente: string) => {
  const limpio = cliente.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${prefijo}-${numero}${limpio ? `-${limpio}` : ""}.pdf`;
};

async function documentoComercial(d: Documento) {
  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([import("jspdf"), import("jspdf-autotable"), logoPng(d.marca.logo)]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 16;
  const ancho = W - 2 * M;
  const finY = () => (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const base = { font: "helvetica", fontSize: 9, textColor: TINTA, lineColor: LINEA, lineWidth: 0.2, cellPadding: { top: 2.1, bottom: 2.1, left: 4, right: 4 } };

  // Encabezado: logo · marca · bloque con el número.
  const altoCab = 30;
  const col = ancho / 3;
  doc.setDrawColor(...LINEA).setLineWidth(0.3).rect(M, 12, ancho, altoCab);
  doc.line(M + col, 12, M + col, 12 + altoCab);
  if (logo) {
    const escala = Math.min((col - 14) / logo.ancho, (altoCab - 8) / logo.alto);
    const w = logo.ancho * escala;
    const h = logo.alto * escala;
    doc.addImage(logo.data, "PNG", M + (col - w) / 2, 12 + (altoCab - h) / 2, w, h);
  }
  doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(...TINTA).text(d.marca.nombre.toUpperCase(), M + col * 1.5, 23, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...GRIS).text(d.marca.lema, M + col * 1.5, 28.5, { align: "center" });
  doc.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(...VINO).text(d.subtitulo, M + col * 1.5, 35, { align: "center" });
  doc.setFillColor(...VINO).rect(M + col * 2, 12, col, altoCab, "F");
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(255, 255, 255).text(d.titulo, M + col * 2.5, 24.5, { align: "center" });
  doc.setFontSize(13).text(d.numero, M + col * 2.5, 32, { align: "center" });

  let y = 12 + altoCab + 6;

  // Franja de estado: el pago salta a la vista para el área de producción.
  if (d.estado) {
    const alto = 13;
    const colorPago: Color = d.estado.pago === "pagado" ? [29, 107, 69] : d.estado.pago === "parcial" ? [176, 112, 0] : [161, 44, 44];
    const anchoPago = 70;
    doc.setFillColor(...colorPago).rect(W - M - anchoPago, y, anchoPago, alto, "F");
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(255, 255, 255);
    doc.text(d.estado.pago === "pagado" ? "PAGADO" : d.estado.pago === "parcial" ? "PAGÓ EL 50%" : "PAGO PENDIENTE", W - M - anchoPago / 2, y + 8.6, { align: "center" });
    doc.setFillColor(...CREMA).rect(M, y, ancho - anchoPago - 3, alto, "F");
    // Fecha de entrega · método de pago · estado de pago.
    const xMetodo = M + 45;
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...GRIS).text("FECHA DE ENTREGA", M + 4.5, y + 5);
    doc.text("MÉTODO DE PAGO", xMetodo, y + 5);
    doc.setFont("helvetica", "bold").setFontSize(10.5).setTextColor(...TINTA).text(d.estado.entrega, M + 4.5, y + 10.2);
    const anchoMetodo = M + ancho - anchoPago - 3 - xMetodo - 4;
    const metodo: string[] = doc.splitTextToSize(d.estado.metodoPago, anchoMetodo);
    doc.text(metodo.length > 1 ? `${metodo[0].replace(/\s+\S*$/, "")}…` : metodo[0], xMetodo, y + 10.2);
    y += alto + 5;
  }

  const barra = (titulo: string) => {
    if (y > H - 40) { doc.addPage(); y = 20; }
    doc.setFillColor(...PINO).rect(M, y, ancho, 7, "F");
    doc.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(255, 255, 255).text(titulo, M + 4.5, y + 4.9);
    y += 8.5;
  };
  const cuadricula = (datos: Dato[]) => {
    const filas: string[][] = [];
    for (let i = 0; i < datos.length; i += 2) {
      const [a, b] = datos[i];
      const [c, e] = datos[i + 1] ?? ["", ""];
      filas.push([a, b || "—", c, c ? e || "—" : ""]);
    }
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      theme: "grid",
      styles: base,
      body: filas,
      columnStyles: {
        0: { fillColor: CREMA, cellWidth: 40, textColor: GRIS },
        1: { cellWidth: ancho / 2 - 40 },
        2: { fillColor: CREMA, cellWidth: 40, textColor: GRIS },
      },
    });
    y = finY() + 6;
  };

  barra("DATOS DEL CLIENTE");
  cuadricula(d.cliente);
  for (const [titulo, datos] of d.secciones) {
    barra(titulo);
    cuadricula(datos);
  }

  // Cada canasta con su tabla de productos.
  d.items.forEach((it, i) => {
    if (y > H - 60) { doc.addPage(); y = 20; }
    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      theme: "grid",
      styles: { ...base, fontSize: 9.5 },
      headStyles: { fillColor: PINO, textColor: 255, fontStyle: "bold", halign: "center" },
      head: [[d.items.length > 1 ? `${i + 1}. TIPO DE CANASTA / BOX` : "TIPO DE CANASTA / BOX", "TIPO DE ENVASE", "CANTIDAD", "PRECIO UNIT.", "TOTAL"]],
      body: [[it.canasta_nombre, it.envase, String(it.cantidad), soles(it.precio_unitario), soles(it.subtotal)]],
      columnStyles: { 0: { cellWidth: 54, fontStyle: "bold" }, 1: { cellWidth: 40 }, 2: { halign: "center" }, 3: { halign: "right", minCellWidth: 30 }, 4: { halign: "right", fontStyle: "bold", minCellWidth: 30 } },
    });
    y = finY();
    if (it.productos?.length) {
      autoTable(doc, {
        startY: y + 2,
        margin: { left: M, right: M },
        theme: "grid",
        styles: { ...base, fontSize: 8.8, cellPadding: { top: 1.5, bottom: 1.5, left: 4, right: 4 }, lineColor: [226, 206, 150] },
        headStyles: { fillColor: ORO, textColor: 255, fontStyle: "bold", halign: "center" },
        head: [["N.º", "PRODUCTO / PRESENTACIÓN", "CANT. POR CANASTA"]],
        body: it.productos.map((p, j) => [String(j + 1), p.nombre, String(p.cantidad)]),
        columnStyles: { 0: { cellWidth: 16, halign: "center" }, 2: { cellWidth: 36, halign: "center" } },
        alternateRowStyles: { fillColor: [252, 249, 241] },
      });
      y = finY();
    }
    y += 6;
  });

  // Totales.
  if (y > H - 55) { doc.addPage(); y = 20; }
  const filasTotal = [...d.totales.map(([k, v]) => [k, soles(v)]), [d.etiquetaTotal, soles(d.total)]];
  autoTable(doc, {
    startY: y,
    margin: { left: M + ancho / 2, right: M },
    theme: "grid",
    styles: { ...base, fontSize: 10 },
    body: filasTotal,
    columnStyles: { 0: { fontStyle: "bold", fillColor: CREMA }, 1: { halign: "right", cellWidth: 38 } },
    didParseCell: (c) => {
      if (c.row.index === filasTotal.length - 1) {
        c.cell.styles.fillColor = VINO;
        c.cell.styles.textColor = 255;
        c.cell.styles.fontStyle = "bold";
        c.cell.styles.fontSize = 11;
      }
    },
  });
  y = finY() + 5;
  doc.setFont("helvetica", "italic").setFontSize(8.5).setTextColor(...GRIS);
  doc.text(`Son: ${montoEnLetras(d.total)}.`, W - M, y, { align: "right" });
  y += 6.5;

  // Notas, sin recuadro.
  if (d.notas.length) {
    doc.setFont("helvetica", "normal").setFontSize(8.8).setTextColor(...TINTA);
    for (const n of d.notas) {
      const lineas = doc.splitTextToSize(n, ancho);
      if (y + lineas.length * 4.2 > H - 25) { doc.addPage(); y = 20; }
      doc.text(lineas, M, y);
      y += lineas.length * 4.2 + 1;
    }
    y += 3;
  }

  if (d.condiciones.length) {
    barra("CONDICIONES Y OBSERVACIONES");
    // Cada condición en su párrafo; el rótulo antes de ":" (p. ej. "Pago:") va en negrita.
    const inicio = y - 1.5;
    const hoja = doc.getNumberOfPages();
    const sangria = M + 5;
    const anchoTexto = ancho - 10;
    doc.setFontSize(9).setTextColor(...TINTA);
    y += 3;
    for (const t of d.condiciones) {
      const rotulo = /^([^:]{2,40}:)\s/.exec(t)?.[1];
      doc.setFont("helvetica", "normal");
      // Margen extra porque la negrita del rótulo es algo más ancha.
      const lineas: string[] = doc.splitTextToSize(t, anchoTexto - (rotulo ? 3 : 0));
      if (y + lineas.length * 4.1 > H - 25) { doc.addPage(); y = 20; }
      lineas.forEach((linea, i) => {
        if (i === 0 && rotulo && linea.startsWith(rotulo)) {
          doc.setFont("helvetica", "bold").text(rotulo, sangria, y);
          const x = sangria + doc.getTextWidth(rotulo);
          doc.setFont("helvetica", "normal").text(linea.slice(rotulo.length), x, y);
        } else {
          doc.setFont("helvetica", "normal").text(linea, sangria, y);
        }
        y += 4.1;
      });
      y += 1.2;
    }
    // Recuadro solo si todas las condiciones quedaron en la misma hoja.
    if (doc.getNumberOfPages() === hoja) doc.setDrawColor(...LINEA).setLineWidth(0.2).rect(M, inicio, ancho, y - inicio - 1.5);
    y += 6;
  }

  // Firmas.
  if (y > H - 45) { doc.addPage(); y = 25; }
  if (d.autorizado) doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...TINTA).text(`Autorizado por: ${d.autorizado}`, M, y);
  const yFirma = y + 24;
  doc.setDrawColor(...TINTA).setLineWidth(0.3);
  doc.line(M + 10, yFirma, M + 75, yFirma);
  doc.line(W - M - 75, yFirma, W - M - 10, yFirma);
  doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...GRIS);
  doc.text(d.firmas[0], M + 42.5, yFirma + 5, { align: "center" });
  doc.text(d.firmas[1], W - M - 42.5, yFirma + 5, { align: "center" });

  // Pie de página en todas las hojas.
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setDrawColor(...LINEA).setLineWidth(0.3).line(M, H - 14, W - M, H - 14);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(...GRIS);
    doc.text([d.marca.nombre, d.contacto.telefono, d.contacto.correo, d.contacto.ciudad].filter(Boolean).join("  ·  "), M, H - 9);
    doc.text(`${d.numero} · Página ${p} de ${paginas}`, W - M, H - 9, { align: "right" });
  }

  return { doc, nombre: d.archivo };
}

/** Desglose de un total con IGV incluido. */
const conIgv = (total: number) => {
  const valor = Math.round((total / 1.18) * 100) / 100;
  return { valor, igv: Math.round((total - valor) * 100) / 100 };
};

export async function pdfCotizacion({ cotizacion: c, items, marca, contacto, textos }: DatosPdfCotizacion) {
  const canastas = items.reduce((s, it) => s + Number(it.subtotal), 0);
  const unidades = items.reduce((s, it) => s + it.cantidad, 0);
  const delivery = deliveryCotizacion(c.delivery, unidades);
  const total = canastas + delivery;
  const { valor, igv } = conIgv(total);
  return documentoComercial({
    titulo: "COTIZACIÓN COMERCIAL",
    numero: c.numero,
    subtitulo: textos.subtitulo,
    marca,
    contacto,
    cliente: [
      ["Empresa / Razón social", c.empresa], ["RUC", c.ruc],
      ["Contacto", c.contacto], ["Cargo", c.cargo],
      ["Teléfono / WhatsApp", c.telefono], ["Correo", c.email],
    ],
    secciones: [["DETALLES DE LA COTIZACIÓN", [
      ["Fecha de emisión", fechaCorta(new Date().toISOString())], ["Vigencia hasta", c.valida_hasta ? fechaCorta(c.valida_hasta) : null],
      ["Fecha de entrega", c.fecha_requerida ? fechaCorta(c.fecha_requerida) : "Por coordinar"], ["Forma de pago", c.forma_pago || textos.formaPago],
      ["Dirección de entrega", c.lugar_entrega], ["Ciudad / Distrito", c.distrito],
    ]]],
    items,
    totales: [
      ["Canastas", canastas],
      ...((c.distrito && !esProvincia(c.distrito)) || delivery > 0
        ? ([[delivery > 0 ? `Delivery · ${c.distrito ?? ""}` : `Delivery · ${c.distrito} (gratis)`, delivery]] as [string, number][])
        : []),
      ["SUBTOTAL (sin IGV)", valor],
      ["IGV (18 %)", igv],
    ],
    total,
    etiquetaTotal: `TOTAL${unidades ? ` · ${unidades} canastas` : ""}`,
    notas: esProvincia(c.distrito) ? [`* ${NOTA_PROVINCIA}`] : [],
    condiciones: textos.condiciones,
    autorizado: c.asesor || marca.nombre,
    firmas: ["Firma del cliente", `Firma del proveedor · ${marca.nombre}`],
    archivo: nombreArchivo("Cotizacion", c.numero, c.empresa),
  });
}

export async function pdfOrden({ orden: o, items, marca, contacto, cotizacion, textos }: DatosPdfOrden) {
  const factura = o.comprobante_tipo === "factura";
  const unidades = items.reduce((s, it) => s + it.cantidad, 0);
  const total = Number(o.total);
  const { valor, igv } = conIgv(total);
  // Las órdenes que vienen de una cotización guardan "Contacto · Empresa".
  const contactoNombre = cotizacion ? o.cliente_nombre.split(" · ")[0] : o.cliente_nombre;
  const recibe = o.recibe_nombre ? `${o.recibe_nombre}${o.recibe_telefono ? ` · ${o.recibe_telefono}` : ""}` : contactoNombre;
  const direccion = [o.direccion, o.referencia ? `Ref.: ${o.referencia}` : null].filter(Boolean).join(" · ");

  return documentoComercial({
    titulo: "ORDEN DE PEDIDO",
    numero: o.numero,
    subtitulo: textos.subtitulo,
    marca,
    contacto,
    // Boleta: nombre y DNI; factura: razón social y RUC.
    cliente: [
      ["Comprobante", factura ? "Factura" : "Boleta"], ["Contacto", contactoNombre],
      [factura ? "Razón social" : "Nombre", o.comprobante_nombre || contactoNombre], ["Celular / WhatsApp", o.cliente_telefono],
      [factura ? "RUC" : "DNI", o.comprobante_documento], ["Correo electrónico", o.cliente_email],
      ...(factura && o.direccion_fiscal ? ([["Dirección fiscal", o.direccion_fiscal]] as Dato[]) : []),
    ],
    secciones: [
      ["DETALLES DE LA ENTREGA", [
        ["Fecha de entrega", o.fecha_entrega ? fechaCorta(o.fecha_entrega) : "Por coordinar"], ["Ciudad / distrito", o.distrito || cotizacion?.distrito],
        ["Dirección de entrega", direccion], ["Recibe el pedido", recibe],
      ]],
      ["DETALLES DE LA ORDEN DE PEDIDO", [
        ["Fecha", fechaCorta(o.created_at)], ["Asesor comercial", cotizacion?.asesor],
        ["Forma de pago", o.metodo_pago || cotizacion?.forma_pago], ["Estado de pago", labelPago(o.estado_pago)],
        ...(cotizacion ? ([["Cotización", cotizacion.numero]] as Dato[]) : []),
      ]],
    ],
    items,
    totales: [
      ["Canastas", Number(o.subtotal)],
      ...(Number(o.delivery) > 0 ? ([["Delivery", Number(o.delivery)]] as [string, number][]) : []),
      ["Valor de venta (sin IGV)", valor],
      ["IGV (18 %)", igv],
    ],
    total,
    etiquetaTotal: `TOTAL${unidades ? ` · ${unidades} canastas` : ""}`,
    notas: [
      `* Se emitirá ${factura ? "factura" : "boleta"} con los datos colocados en esta orden de pedido.`,
      `* La ${factura ? "factura" : "boleta"} se le enviará por WhatsApp o correo electrónico.`,
      ...(esProvincia(o.distrito || cotizacion?.distrito) ? [`* ${NOTA_PROVINCIA_ORDEN}`] : []),
      ...(o.dedicatoria ? [`Dedicatoria para la tarjeta: “${o.dedicatoria}”`] : []),
    ],
    condiciones: textos.condiciones,
    autorizado: cotizacion?.asesor || marca.nombre,
    firmas: ["Recibí conforme · cliente", `Entregado por · ${marca.nombre}`],
    estado: {
      pago: o.estado_pago,
      entrega: o.fecha_entrega ? fechaCorta(o.fecha_entrega) : "Por coordinar",
      metodoPago: o.metodo_pago || cotizacion?.forma_pago || "Por coordinar",
    },
    archivo: nombreArchivo("Orden", o.numero, o.comprobante_nombre || o.cliente_nombre),
  });
}
