// =====================================================================
// SOMOS SETAS — Datos privados cargados desde el panel
// =====================================================================
// Configuración → Cobros y envíos guarda tokens y datos en ss_integraciones
// (ver supabase/integraciones_schema.sql). Lo que está cargado ahí manda; si no,
// se usa el secreto de la función (supabase secrets set …), así lo que ya se
// configuró por la CLI sigue andando.
// =====================================================================

// deno-lint-ignore no-explicit-any
type Db = any;

export async function leerIntegraciones(db: Db): Promise<Record<string, string>> {
  const { data, error } = await db.from("ss_integraciones").select("clave, valor");
  // Sin la tabla (SQL todavía sin correr) se sigue con los secretos de la función.
  if (error) return {};
  return Object.fromEntries((data || []).map((f: { clave: string; valor: string }) => [f.clave, f.valor]));
}

export function dato(conf: Record<string, string>, clave: string, env?: string): string {
  return (conf[clave] || "").trim() || (env ? (Deno.env.get(env) || "").trim() : "");
}
