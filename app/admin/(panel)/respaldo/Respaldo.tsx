"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Tablas que entran en el respaldo, en el orden en que se restaurarían. */
const TABLAS = [
  "contenido", "zonas_delivery", "envases", "articulos", "canastas", "canasta_articulos", "canasta_envases",
  "compras", "cotizaciones", "cotizacion_items", "ordenes", "orden_items", "intentos_pago", "suscriptores",
  "roles", "rol_permisos",
] as const;

type Filas = Record<string, unknown>[];
const LOTE = 1000;

/** Lee todas las filas de una tabla por lotes (Supabase devuelve como máximo 1000 por consulta). */
async function leerTabla(supabase: ReturnType<typeof createClient>, tabla: string): Promise<Filas> {
  const filas: Filas = [];
  for (let desde = 0; ; desde += LOTE) {
    const { data, error } = await supabase.from(tabla).select("*").range(desde, desde + LOTE - 1);
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`);
    filas.push(...(data ?? []));
    if (!data || data.length < LOTE) return filas;
  }
}

function bajar(nombre: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "2026-12-14_1530" en hora de Lima. */
function sello() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}_${p.hour}${p.minute}`;
}

async function excel(tablas: Record<string, Filas>, nombre: string) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  for (const [tabla, filas] of Object.entries(tablas)) {
    const ws = wb.addWorksheet(tabla.slice(0, 31));
    const columnas = [...new Set(filas.flatMap((f) => Object.keys(f)))];
    ws.columns = columnas.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(10, c.length + 2)) }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const f of filas) {
      ws.addRow(Object.fromEntries(columnas.map((c) => {
        const v = f[c];
        return [c, v !== null && typeof v === "object" ? JSON.stringify(v) : v];
      })));
    }
  }
  const buffer = await wb.xlsx.writeBuffer();
  bajar(`${nombre}.xlsx`, new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

/**
 * Lee las tablas desde el navegador con la sesión del panel y arma el archivo
 * aquí mismo: el servidor no procesa nada (así no choca con el límite de CPU).
 */
export default function Respaldo({ admins }: { admins: Filas | null }) {
  const [enCurso, setEnCurso] = useState<"json" | "xlsx" | null>(null);
  const [avance, setAvance] = useState("");
  const [error, setError] = useState("");
  const [resumen, setResumen] = useState<{ tabla: string; filas: number }[] | null>(null);

  const descargar = async (formato: "json" | "xlsx") => {
    setEnCurso(formato);
    setError("");
    setResumen(null);
    try {
      const supabase = createClient();
      const tablas: Record<string, Filas> = {};
      for (const t of TABLAS) {
        setAvance(`Leyendo ${t}…`);
        tablas[t] = await leerTabla(supabase, t);
      }
      if (admins) tablas.admins = admins;
      setAvance("Armando el archivo…");
      const nombre = `respaldo-mka_${sello()}`;
      if (formato === "json") {
        const datos = { generado: new Date().toISOString(), origen: "mkacanastas.com", tablas };
        bajar(`${nombre}.json`, new Blob([JSON.stringify(datos)], { type: "application/json" }));
      } else {
        await excel(tablas, nombre);
      }
      setResumen(Object.entries(tablas).map(([tabla, filas]) => ({ tabla, filas: filas.length })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el respaldo.");
    } finally {
      setEnCurso(null);
      setAvance("");
    }
  };

  return (
    <>
      <div className="admReportGrid">
        <article className="admReport">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 19h16" /></svg>
          <h2>Respaldo completo (.json)</h2>
          <p>Todas las tablas tal como están en la base de datos. Es el archivo que sirve para restaurar si algo se pierde.</p>
          <button className="admBtn admBtnPrimary" type="button" onClick={() => descargar("json")} disabled={!!enCurso}>
            {enCurso === "json" ? avance || "Generando…" : "Descargar .json"}
          </button>
        </article>
        <article className="admReport">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5zM14 3v5h5M9 17l2-3-2-3M15 17h-3" /></svg>
          <h2>Copia para revisar (.xlsx)</h2>
          <p>Los mismos datos en Excel, una hoja por tabla, para mirarlos o buscar algo a mano.</p>
          <button className="admBtn admBtnPrimary" type="button" onClick={() => descargar("xlsx")} disabled={!!enCurso}>
            {enCurso === "xlsx" ? avance || "Generando…" : "Descargar .xlsx"}
          </button>
        </article>
      </div>
      {error && <p className="admError" role="alert">{error}</p>}

      {resumen && (
        <section className="admCard">
          <div className="admCardHead"><h2>Respaldo descargado</h2><span className="admMuted">{resumen.reduce((s, r) => s + r.filas, 0)} filas en {resumen.length} tablas</span></div>
          <table className="admTable">
            <thead><tr><th>Tabla</th><th className="num">Filas</th></tr></thead>
            <tbody>{resumen.map((r) => <tr key={r.tabla}><td>{r.tabla}</td><td className="num">{r.filas}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      <p className="admMuted admSmall">
        Incluye canastas, armados, artículos, envases, compras, cotizaciones, órdenes, clientes, suscriptores, contenido de la web, zonas de delivery, roles y usuarios del panel.
        No incluye las imágenes, los comprobantes de pago subidos ni las contraseñas; la estructura de la base de datos está guardada en el código del proyecto.
      </p>
    </>
  );
}
