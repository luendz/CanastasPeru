// Tipos de las filas de la base usadas por el panel (ver supabase/migrations).

export type EstadoOrden = "nueva" | "pendiente" | "preparacion" | "entregada" | "anulada";
export type EstadoPago = "pendiente" | "parcial" | "pagado";
/** Estados de pago de una orden; "parcial" es el adelanto del 50 %. */
export const ESTADOS_PAGO: { id: EstadoPago; label: string }[] = [
  { id: "pendiente", label: "Pendiente" },
  { id: "parcial", label: "Pagó el 50%" },
  { id: "pagado", label: "Pagado" },
];
export const labelPago = (id: string) => ESTADOS_PAGO.find((e) => e.id === id)?.label ?? id;
export type Canal = "web" | "whatsapp" | "correo";

/** Por dónde llegó el pedido o la cotización. */
export const CANALES: { id: Canal; label: string }[] = [
  { id: "web", label: "Web" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "correo", label: "Correo" },
];
export const labelCanal = (id: string) => CANALES.find((c) => c.id === id)?.label ?? id;
export type EstadoCotizacion = "pendiente" | "enviada" | "aprobada" | "rechazada";
export type CategoriaCompra = "mercaderia" | "empaque" | "logistica" | "marketing" | "administrativos";

/** Los 5 tipos de costo o gasto (Costos totales). */
export const TIPOS_COSTO: { id: CategoriaCompra; label: string; ayuda: string }[] = [
  { id: "mercaderia", label: "Costo de mercadería", ayuda: "Productos que van dentro de las canastas" },
  { id: "empaque", label: "Empaque y presentación", ayuda: "Cestas, cajas, cintas, tarjetas" },
  { id: "logistica", label: "Logística y movilidad", ayuda: "Delivery, taxis, fletes, combustible" },
  { id: "marketing", label: "Marketing y ventas", ayuda: "Publicidad, diseño, fotos, comisiones" },
  { id: "administrativos", label: "Gastos administrativos", ayuda: "Alquiler, servicios, contabilidad, sueldos" },
];
export const labelTipoCosto = (id: string) => TIPOS_COSTO.find((t) => t.id === id)?.label ?? id;

export type TipoDocumento = "factura" | "boleta" | "recibo" | "nota_venta" | "sin_comprobante";
export const TIPOS_DOCUMENTO: { id: TipoDocumento; label: string }[] = [
  { id: "factura", label: "Factura" },
  { id: "boleta", label: "Boleta" },
  { id: "recibo", label: "Recibo por honorarios" },
  { id: "nota_venta", label: "Nota de venta" },
  { id: "sin_comprobante", label: "Sin comprobante" },
];
export const labelDocumento = (id: string) => TIPOS_DOCUMENTO.find((t) => t.id === id)?.label ?? id;

/** Cómo viene el producto al comprarlo. */
export const PRESENTACIONES = ["Unidad", "Paquete", "Caja", "Plancha", "Bolsa", "Six pack", "Docena", "Saco", "Fardo"];

export type Orden = {
  id: string;
  numero: string;
  origen: "web" | "cotizacion" | "manual";
  canal: Canal;
  cotizacion_id: string | null;
  estado: EstadoOrden;
  estado_pago: EstadoPago;
  cliente_nombre: string;
  cliente_email: string | null;
  cliente_telefono: string | null;
  comprobante_tipo: "boleta" | "factura";
  comprobante_documento: string | null;
  comprobante_nombre: string | null;
  direccion_fiscal: string | null;
  distrito: string | null;
  direccion: string | null;
  referencia: string | null;
  fecha_entrega: string | null;
  horario: string | null;
  recibe_nombre: string | null;
  recibe_telefono: string | null;
  dedicatoria: string | null;
  metodo_pago: string | null;
  /** Último pago de Mercado Pago (lo registra el webhook). */
  mp_payment_id: string | null;
  mp_estado: string | null;
  mp_estado_detalle: string | null;
  /** Captura del pago (Yape / Plin) que subió el cliente: ruta en el bucket privado "comprobantes". */
  comprobante_pago: string | null;
  comprobante_pago_at: string | null;
  subtotal: number;
  delivery: number;
  total: number;
  notas: string | null;
  created_at: string;
  eliminado_at: string | null;
};

/** Producto dentro de una canasta personalizada. */
export type ContenidoLinea = { articulo_id: string; nombre: string; cantidad: number };

export type OrdenItem = {
  id: string;
  orden_id: string;
  canasta_id: string | null;
  canasta_nombre: string;
  envase_id: string | null;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
  /** Solo en canastas personalizadas: sus productos. */
  contenido: ContenidoLinea[] | null;
};

export type Cotizacion = {
  id: string;
  numero: string;
  estado: EstadoCotizacion;
  canal: Canal;
  asesor: string | null;
  forma_pago: string | null;
  horario_entrega: string | null;
  distrito: string | null;
  /** Tarifa del distrito (Delivery por distrito); con más de 100 canastas no se cobra. */
  delivery: number;
  empresa: string;
  ruc: string | null;
  contacto: string;
  cargo: string | null;
  email: string | null;
  telefono: string | null;
  cantidad_estimada: number | null;
  presupuesto: string | null;
  fecha_requerida: string | null;
  lugar_entrega: string | null;
  canastas_base: string[];
  personalizacion: string[];
  requerimientos: string | null;
  valida_hasta: string | null;
  notas: string | null;
  created_at: string;
  eliminado_at: string | null;
};

export type CotizacionItem = OrdenItem & { cotizacion_id: string };

export type Compra = {
  id: string;
  fecha: string;
  categoria: CategoriaCompra;
  subcategoria: string | null;
  tipo_documento: TipoDocumento;
  comprobante: string | null;
  proveedor: string | null;
  ruc_proveedor: string | null;
  descripcion: string;
  articulo_id: string | null;
  presentacion: string;
  cantidad_presentaciones: number;
  unidades_por_presentacion: number;
  precio_presentacion: number;
  /** Unidades compradas (presentaciones × unidades por presentación). */
  cantidad: number;
  costo_unitario: number;
  total: number;
  incluye_igv: boolean;
  afecto_igv: boolean;
  notas: string | null;
  created_at: string;
};

export type Producto = { id: string; slug: string; nombre: string; categoria: string; precio: number; envase_base_id: string; activo: boolean; costo_presentacion?: number | null };
export type TipoCanasta = { id: string; nombre: string; recargo: number };
export type Insumo = {
  id: string;
  sku: string;
  nombre: string;
  categoria: string | null;
  unidad: string;
  tipo: "producto" | "envase" | "otro";
  presentacion_compra: string;
  unidades_por_presentacion: number;
  stock_inicial: number;
  stock_minimo: number;
  imagen: string | null;
  emoji: string;
  costo_referencia: number | null;
};
export type Receta = { canasta_id: string; articulo_id: string; cantidad: number; orden: number };
export type CosteoCanasta = {
  canasta_id: string;
  slug: string;
  nombre: string;
  precio: number;
  costo: number;
  margen: number;
  margen_pct: number | null;
  articulos_sin_costo: number;
  costo_viveres: number | null;
  costo_presentacion: number | null;
  costo_receta: number;
};
export type CostoInsumo = { articulo_id: string; nombre: string; unidad: string; tipo: string; cantidad_comprada: number; costo_promedio: number | null; costo_actual: number | null };
export type InventarioFila = { articulo_id: string; nombre: string; unidad: string; tipo: string; stock_minimo: number; stock_inicial: number; stock: number; requerido_pendiente: number };

export const ESTADOS_ORDEN: { id: EstadoOrden; label: string }[] = [
  // Una orden "nueva" pasa sola a "pendiente" a las 24 horas (tarea programada en la base).
  { id: "nueva", label: "Nuevo" },
  { id: "pendiente", label: "Pendiente" },
  { id: "preparacion", label: "En preparación" },
  { id: "entregada", label: "Entregado" },
  { id: "anulada", label: "Anulado" },
];

export const ESTADOS_COTIZACION: { id: EstadoCotizacion; label: string }[] = [
  { id: "pendiente", label: "Pendiente" },
  { id: "enviada", label: "Enviada" },
  { id: "aprobada", label: "Aprobada" },
  { id: "rechazada", label: "Rechazada" },
];

export const labelEstado = (id: string) =>
  [...ESTADOS_ORDEN, ...ESTADOS_COTIZACION].find((e) => e.id === id)?.label ?? id;
