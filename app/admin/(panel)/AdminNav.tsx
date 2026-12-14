"use client";

import Link from "@/components/Link";
import { usePathname } from "next/navigation";

const items = [
  { seccion: "inicio", href: "/admin", label: "Inicio", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" },
  { seccion: "ordenes", href: "/admin/ordenes", label: "Órdenes", icon: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" },
  { seccion: "cotizaciones", href: "/admin/cotizaciones", label: "Cotizaciones", icon: "M5 4h10l4 4v12H5zM14 4v5h5M8 13h8M8 17h5" },
  { seccion: "catalogo", href: "/admin/catalogo", label: "Catálogo", icon: "M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v6H4zM13 14h7v6h-7z" },
  { seccion: "boxes", href: "/admin/boxes", label: "Boxes navideños", icon: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.5-3-5-3.5-5-1.3C7 7 9.5 7 12 7Zm0 0c1.5-3 5-3.5 5-1.3C17 7 14.5 7 12 7Z" },
  { seccion: "contenido", href: "/admin/contenido", label: "Contenido web", icon: "M4 5h16M4 10h16M4 15h10M4 20h7" },
  { seccion: "suscriptores", href: "/admin/suscriptores", label: "Suscriptores", icon: "M3 6h18v12H3zM3 7l9 6 9-6" },
  { seccion: "articulos", href: "/admin/productos", label: "Artículos", icon: "M3 12V4h8l10 10-8 8zM7.5 7.5h.01" },
  { seccion: "compras", href: "/admin/compras", label: "Costos totales", icon: "M4 7h16l-1.5 11a2 2 0 0 1-2 1.8h-9a2 2 0 0 1-2-1.8zM8.5 7a3.5 3.5 0 0 1 7 0" },
  { seccion: "costeo", href: "/admin/costeo", label: "Costeo por canasta", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { seccion: "produccion", href: "/admin/produccion", label: "Producción e inventario", icon: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8" },
  { seccion: "reportes", href: "/admin/reportes", label: "Reportes Excel", icon: "M5 3h10l4 4v14H5zM9 17l2-3-2-3M15 17h-3" },
  { seccion: "usuarios", href: "/admin/usuarios", label: "Usuarios", icon: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M22 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8" },
  { seccion: "respaldo", href: "/admin/respaldo", label: "Respaldo", icon: "M12 3v12M7 10l5 5 5-5M4 19h16" },
];

/** Menú del panel: solo las secciones que permite el rol (Usuarios y Respaldo, solo el Administrador). */
export default function AdminNav({ secciones }: { secciones: string[] }) {
  const path = usePathname();
  return (
    <nav className="admNav" aria-label="Panel">
      {items.filter((it) => secciones.includes(it.seccion)).map((it) => {
        const active = it.href === "/admin" ? path === "/admin" : path.startsWith(it.href) || (it.href === "/admin/productos" && path.startsWith("/admin/medios"));
        return (
          <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={it.icon} /></svg>
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
