import { requireAdministrador } from "@/lib/admin/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import Respaldo from "./Respaldo";

export const metadata = { title: "Respaldo" };

/** Copia de seguridad de los datos: solo el rol Administrador. */
export default async function RespaldoPage() {
  await requireAdministrador();
  // Los usuarios del panel solo se leen con la clave del servidor (cada uno ve su fila).
  const admin = createAdminClient();
  const { data: admins } = admin ? await admin.from("admins").select("*") : { data: null };
  return (
    <>
      <header className="admHead">
        <div>
          <h1>Respaldo de datos</h1>
          <p className="admMuted">Descarga una copia de todos los datos del panel y la tienda. Guárdala en tu computadora o en Drive; conviene sacar una cada semana y antes de cambios grandes.</p>
        </div>
      </header>
      <Respaldo admins={admins ?? null} />
    </>
  );
}
