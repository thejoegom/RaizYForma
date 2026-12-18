"use server";

import { revalidatePath } from "next/cache";
import { enviarYRegistrarEnlaceCorreo } from "@/lib/correo-enlaces";
import { correoConfigurado } from "@/lib/email";
import { construirUrlEnlace, generarTokenEnlace } from "@/lib/enlaces";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { parseExpedienteFormData } from "@/lib/validations/expediente";
import type {
  ActualizarNotasResult,
  CambiarEstatusResult,
  CrearExpedienteState,
  EliminarExpedienteConfirmacion,
  EliminarExpedienteResult,
  EnlaceCreado,
  EnviarEnlaceResult,
  GenerarEnlaceResult,
  MarcarEnvioResult,
  RevocarEnlaceResult,
  RevisarDocumentoResult,
  RolActor,
} from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function listarArchivosEnPrefijo(
  admin: ReturnType<typeof createAdminClient>,
  prefijo: string,
): Promise<{ rutas: string[]; error: string | null }> {
  const { data, error } = await admin.storage
    .from("documentos")
    .list(prefijo, { limit: 1000 });

  if (error) {
    return { rutas: [], error: error.message };
  }

  const rutas: string[] = [];

  for (const item of data ?? []) {
    const ruta = `${prefijo}/${item.name}`;

    if (item.id === null) {
      const subcarpeta = await listarArchivosEnPrefijo(admin, ruta);
      if (subcarpeta.error) {
        return subcarpeta;
      }
      rutas.push(...subcarpeta.rutas);
    } else {
      rutas.push(ruta);
    }
  }

  return { rutas, error: null };
}

async function getStaffContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabase,
      user: null,
      error: "Tu sesión expiró. Vuelve a iniciar sesión.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("activo")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!profile?.activo) {
    return { supabase, user: null, error: "Tu cuenta no está activa." };
  }

  return { supabase, user, error: null };
}

export async function crearExpediente(
  _prevState: CrearExpedienteState,
  formData: FormData,
): Promise<CrearExpedienteState> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { status: "error", error: auth.error ?? "No autorizado." };
  }
  const { supabase, user } = auth;

  const parsed = parseExpedienteFormData(formData);
  if (!parsed.success) {
    return {
      status: "error",
      error:
        parsed.error.issues[0]?.message ?? "Revisa los datos del formulario.",
    };
  }
  const data = parsed.data;

  let asesorId: string | null = null;

  if (data.asesor_nombre) {
    const asesorNombre = data.asesor_nombre;
    const { data: asesores, error: asesoresError } = await supabase
      .from("asesores")
      .select("id, nombre")
      .eq("activo", true);

    if (asesoresError) {
      return {
        status: "error",
        error: "No se pudo consultar el catálogo de asesores.",
      };
    }

    const nombreBuscado = asesorNombre.toLowerCase();
    const existente = (asesores ?? []).find(
      (asesor) => asesor.nombre.trim().toLowerCase() === nombreBuscado,
    );

    if (existente) {
      asesorId = existente.id;
    } else {
      const { data: nuevoAsesor, error: asesorError } = await supabase
        .from("asesores")
        .insert({
          nombre: asesorNombre,
          celular: data.asesor_celular ?? null,
          correo: data.asesor_correo ?? null,
        })
        .select("id")
        .single();

      if (asesorError || !nuevoAsesor) {
        return { status: "error", error: "No se pudo registrar el asesor." };
      }
      asesorId = nuevoAsesor.id;
    }
  }

  const actoresBase: Array<{
    rol: RolActor;
    tipo_persona: "fisica" | "moral";
    nombre: string;
    celular: string;
    correo: string;
  }> = [
    { rol: "arrendador", ...data.arrendador },
    { rol: "inquilino", ...data.inquilino },
    { rol: "fiador", ...data.fiador },
  ];

  const tokens = actoresBase.map((actor) => ({
    ...actor,
    ...generarTokenEnlace(),
  }));

  const rpcArgs = {
    p_asesor_id: asesorId,
    p_tipo_inmueble: data.tipo_inmueble,
    p_tipo_poliza: data.tipo_poliza,
    p_duracion_meses: data.duracion_meses,
    p_fecha_inicio: data.fecha_inicio ?? null,
    p_fecha_terminacion: data.fecha_terminacion ?? null,
    p_fecha_firma: data.fecha_firma ?? null,
    p_periodo_gracia_dias: data.periodo_gracia_dias,
    p_monto_renta: data.monto_renta ?? null,
    p_notas: data.notas ?? null,
    p_actores: tokens.map((token) => ({
      rol: token.rol,
      tipo_persona: token.tipo_persona,
      nombre: token.nombre,
      celular: token.celular ?? "",
      correo: token.correo,
      token_hash: token.tokenHash,
      expira_at: token.expiraAt,
    })),
  };

  type CrearExpedienteArgs =
    Database["public"]["Functions"]["crear_expediente_completo"]["Args"];

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "crear_expediente_completo",
    rpcArgs as unknown as CrearExpedienteArgs,
  );

  const resultado = Array.isArray(rpcData) ? rpcData[0] : rpcData;

  if (rpcError || !resultado) {
    return {
      status: "error",
      error: "No se pudo crear el expediente. Intenta de nuevo.",
    };
  }

  const { data: enlacesRows } = await supabase
    .from("enlaces_captura")
    .select("id, token_hash, actor_id")
    .in(
      "token_hash",
      tokens.map((token) => token.tokenHash),
    );

  const idPorHash = new Map(
    (enlacesRows ?? []).map((enlace) => [enlace.token_hash, enlace.id]),
  );
  const actorIdPorHash = new Map(
    (enlacesRows ?? []).map((enlace) => [enlace.token_hash, enlace.actor_id]),
  );

  const enlaces: EnlaceCreado[] = await Promise.all(
    tokens.map(async (token) => {
      const url = construirUrlEnlace(token.token);
      const enlaceId = idPorHash.get(token.tokenHash) ?? "";
      const actorId = actorIdPorHash.get(token.tokenHash) ?? "";

      const email =
        enlaceId && actorId
          ? await enviarYRegistrarEnlaceCorreo({
              enlaceId,
              actorId,
              correo: token.correo,
              nombre: token.nombre,
              folio: resultado.folio,
              url,
            })
          : {
              enviado: false,
              error: "No se pudo registrar el enlace para envío por correo.",
            };

      return {
        id: enlaceId,
        rol: token.rol,
        nombre: token.nombre,
        correo: token.correo,
        url,
        expiraAt: token.expiraAt,
        emailEnviado: email.enviado,
        emailError: email.error,
      };
    }),
  );

  await supabase.from("auditoria").insert({
    accion: "crear_expediente",
    entidad: "expedientes",
    entidad_id: resultado.expediente_id,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: { folio: resultado.folio, asesor_id: asesorId },
  });

  return {
    status: "success",
    expedienteId: resultado.expediente_id,
    folio: resultado.folio,
    enlaces,
  };
}

export async function generarEnlace(
  actorId: string,
): Promise<GenerarEnlaceResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase, user } = auth;

  const { data: actor, error: actorError } = await supabase
    .from("actores")
    .select("id, expediente_id")
    .eq("id", actorId)
    .maybeSingle();

  if (actorError || !actor) {
    return { ok: false, error: "Actor no encontrado." };
  }

  const { error: revokeError } = await supabase
    .from("enlaces_captura")
    .update({ revoked_at: new Date().toISOString() })
    .eq("actor_id", actorId)
    .is("revoked_at", null);

  if (revokeError) {
    return { ok: false, error: "No se pudo actualizar el enlace anterior." };
  }

  const { token, tokenHash, expiraAt } = generarTokenEnlace();

  const { data: enlace, error: insertError } = await supabase
    .from("enlaces_captura")
    .insert({
      actor_id: actorId,
      token_hash: tokenHash,
      expira_at: expiraAt,
      canal: "whatsapp",
    })
    .select("id, expira_at")
    .single();

  if (insertError || !enlace) {
    return { ok: false, error: "No se pudo generar el enlace." };
  }

  await supabase.from("auditoria").insert({
    accion: "generar_enlace",
    entidad: "enlaces_captura",
    entidad_id: enlace.id,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: { actor_id: actorId, expediente_id: actor.expediente_id },
  });

  return {
    ok: true,
    enlace: {
      id: enlace.id,
      url: construirUrlEnlace(token),
      expiraAt: enlace.expira_at,
    },
  };
}

export async function revocarEnlace(
  actorId: string,
): Promise<RevocarEnlaceResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase, user } = auth;

  const { data: actor } = await supabase
    .from("actores")
    .select("id, expediente_id")
    .eq("id", actorId)
    .maybeSingle();

  if (!actor) {
    return { ok: false, error: "Actor no encontrado." };
  }

  const { data: revocados, error } = await supabase
    .from("enlaces_captura")
    .update({ revoked_at: new Date().toISOString() })
    .eq("actor_id", actorId)
    .is("revoked_at", null)
    .select("id");

  if (error) {
    return { ok: false, error: "No se pudo revocar el enlace." };
  }

  await supabase.from("auditoria").insert({
    accion: "revocar_enlace",
    entidad: "actores",
    entidad_id: actorId,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: {
      expediente_id: actor.expediente_id,
      enlaces_revocados: revocados?.length ?? 0,
    },
  });

  return { ok: true };
}

export async function marcarEnviadoPorWhatsApp(
  enlaceId: string,
): Promise<MarcarEnvioResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase } = auth;

  const { data: enlace, error: enlaceError } = await supabase
    .from("enlaces_captura")
    .select("id, actor_id, revoked_at, sent_at")
    .eq("id", enlaceId)
    .maybeSingle();

  if (enlaceError || !enlace || enlace.revoked_at) {
    return { ok: false, error: "El enlace no está activo." };
  }

  const { data: actor } = await supabase
    .from("actores")
    .select("celular, correo")
    .eq("id", enlace.actor_id)
    .maybeSingle();

  const ahora = new Date().toISOString();

  const { error: updateError } = await supabase
    .from("enlaces_captura")
    .update({ canal: "whatsapp", sent_at: enlace.sent_at ?? ahora })
    .eq("id", enlaceId);

  if (updateError) {
    return { ok: false, error: "No se pudo registrar el envío." };
  }

  await supabase.from("notificaciones").insert({
    actor_id: enlace.actor_id,
    canal: "whatsapp",
    destinatario: actor?.celular || actor?.correo || "",
    plantilla: "enlace_captura",
    estado: "enviada",
    sent_at: ahora,
  });

  return { ok: true };
}

export async function revisarDocumento(
  documentoId: string,
  estado: "validado" | "por_corregir",
  nota?: string,
): Promise<RevisarDocumentoResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase, user } = auth;

  if (estado !== "validado" && estado !== "por_corregir") {
    return { ok: false, error: "Estado inválido." };
  }

  const notaLimpia = typeof nota === "string" ? nota.trim().slice(0, 500) : "";

  const { data: documento, error: documentoError } = await supabase
    .from("documentos")
    .select("id, actor_id, tipo_documento_id, estado")
    .eq("id", documentoId)
    .maybeSingle();

  if (documentoError || !documento) {
    return { ok: false, error: "Documento no encontrado." };
  }

  const { data: actor } = await supabase
    .from("actores")
    .select("expediente_id")
    .eq("id", documento.actor_id)
    .maybeSingle();

  const expedienteId = actor?.expediente_id ?? null;

  if (expedienteId) {
    const { data: expediente } = await supabase
      .from("expedientes")
      .select("estatus")
      .eq("id", expedienteId)
      .maybeSingle();

    if (expediente?.estatus === "aprobado") {
      return {
        ok: false,
        error:
          "El expediente ya está aprobado; no se puede modificar la revisión.",
      };
    }
  }

  const { error: updateError } = await supabase
    .from("documentos")
    .update({
      estado,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      nota_revision: estado === "por_corregir" ? notaLimpia || null : null,
    })
    .eq("id", documentoId);

  if (updateError) {
    return { ok: false, error: "No se pudo actualizar el documento." };
  }

  await supabase.from("auditoria").insert({
    accion: "revisar_documento",
    entidad: "documentos",
    entidad_id: documentoId,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: {
      expediente_id: expedienteId,
      actor_id: documento.actor_id,
      tipo_documento_id: documento.tipo_documento_id,
      estado_anterior: documento.estado,
      estado_nuevo: estado,
      nota: estado === "por_corregir" ? notaLimpia || null : null,
    },
  });

  if (expedienteId) {
    const { error: recalcError } = await supabase.rpc(
      "recalcular_estatus_expediente",
      { p_expediente_id: expedienteId },
    );
    if (recalcError) {
      console.error("Error al recalcular estatus:", recalcError.message);
    }
  }

  return { ok: true };
}

const ESTADOS_MANUALES = new Set([
  "listo_para_investigacion",
  "en_investigacion",
  "aprobado",
  "observado",
  "en_revision",
]);

export async function cambiarEstatusExpediente(
  expedienteId: string,
  nuevoEstatus: string,
  nota?: string,
): Promise<CambiarEstatusResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase } = auth;

  if (!ESTADOS_MANUALES.has(nuevoEstatus)) {
    return { ok: false, error: "Estatus inválido." };
  }

  const notaLimpia =
    typeof nota === "string" ? nota.trim().slice(0, 1000) : "";

  const args = {
    p_expediente_id: expedienteId,
    p_nuevo_estatus: nuevoEstatus,
    ...(notaLimpia ? { p_nota: notaLimpia } : {}),
  };

  const { data, error } = await supabase.rpc(
    "cambiar_estatus_expediente",
    args,
  );

  if (error) {
    console.error("Error al cambiar estatus:", error.message);
    return {
      ok: false,
      error:
        "No se pudo cambiar el estatus. Actualiza la página e intenta de nuevo.",
    };
  }

  const { data: estatusFinal, error: recalcError } = await supabase.rpc(
    "recalcular_estatus_expediente",
    { p_expediente_id: expedienteId },
  );

  if (recalcError) {
    console.error("Error al recalcular estatus:", recalcError.message);
  }

  return {
    ok: true,
    estatus:
      typeof estatusFinal === "string"
        ? estatusFinal
        : typeof data === "string"
          ? data
          : nuevoEstatus,
  };
}

export async function recalcularEstatusExpediente(
  expedienteId: string,
): Promise<CambiarEstatusResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase } = auth;

  const { data, error } = await supabase.rpc(
    "recalcular_estatus_expediente",
    { p_expediente_id: expedienteId },
  );

  if (error) {
    console.error("Error al recalcular estatus:", error.message);
    return { ok: false, error: "No se pudo recalcular el estatus." };
  }

  if (typeof data !== "string") {
    return { ok: false, error: "No se pudo recalcular el estatus." };
  }

  return { ok: true, estatus: data };
}

export async function enviarEnlacePorCorreo(
  actorId: string,
): Promise<EnviarEnlaceResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase, user } = auth;

  if (!correoConfigurado()) {
    return {
      ok: false,
      error:
        "El correo no está configurado. Agrega RESEND_API_KEY y EMAIL_FROM en .env.local.",
    };
  }

  const { data: actor, error: actorError } = await supabase
    .from("actores")
    .select("id, nombre, correo, expediente_id")
    .eq("id", actorId)
    .maybeSingle();

  if (actorError || !actor) {
    return { ok: false, error: "Actor no encontrado." };
  }

  if (!actor.correo) {
    return { ok: false, error: "El actor no tiene correo electrónico." };
  }

  const { data: expediente } = await supabase
    .from("expedientes")
    .select("folio")
    .eq("id", actor.expediente_id)
    .maybeSingle();

  if (!expediente) {
    return { ok: false, error: "Expediente no encontrado." };
  }

  const { error: revokeError } = await supabase
    .from("enlaces_captura")
    .update({ revoked_at: new Date().toISOString() })
    .eq("actor_id", actorId)
    .is("revoked_at", null);

  if (revokeError) {
    return { ok: false, error: "No se pudo actualizar el enlace anterior." };
  }

  const { token, tokenHash, expiraAt } = generarTokenEnlace();

  const { data: enlace, error: insertError } = await supabase
    .from("enlaces_captura")
    .insert({
      actor_id: actorId,
      token_hash: tokenHash,
      expira_at: expiraAt,
      canal: "correo",
    })
    .select("id, expira_at")
    .single();

  if (insertError || !enlace) {
    return { ok: false, error: "No se pudo generar el enlace." };
  }

  const url = construirUrlEnlace(token);
  const email = await enviarYRegistrarEnlaceCorreo({
    enlaceId: enlace.id,
    actorId,
    correo: actor.correo,
    nombre: actor.nombre,
    folio: expediente.folio,
    url,
  });

  await supabase.from("auditoria").insert({
    accion: "enviar_enlace_correo",
    entidad: "enlaces_captura",
    entidad_id: enlace.id,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: {
      expediente_id: actor.expediente_id,
      actor_id: actorId,
      destinatario: actor.correo,
      enviado: email.enviado,
      error: email.error,
    },
  });

  return {
    ok: true,
    enlace: { id: enlace.id, url, expiraAt: enlace.expira_at },
    email,
  };
}

export async function actualizarNotasExpediente(
  expedienteId: string,
  notas: string,
): Promise<ActualizarNotasResult> {
  const auth = await getStaffContext();
  if (auth.error || !auth.user) {
    return { ok: false, error: auth.error ?? "No autorizado." };
  }
  const { supabase, user } = auth;

  const notaLimpia =
    typeof notas === "string" ? notas.trim().slice(0, 2000) : "";

  const { error } = await supabase
    .from("expedientes")
    .update({ notas: notaLimpia || null })
    .eq("id", expedienteId);

  if (error) {
    console.error("Error al actualizar notas:", error.message);
    return { ok: false, error: "No se pudieron guardar las notas." };
  }

  await supabase.from("auditoria").insert({
    accion: "actualizar_notas",
    entidad: "expedientes",
    entidad_id: expedienteId,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: { longitud: notaLimpia.length },
  });

  return { ok: true };
}

export async function eliminarExpediente(
  expedienteId: string,
  confirmacion: EliminarExpedienteConfirmacion,
): Promise<EliminarExpedienteResult> {
  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "Tu sesión expiró. Vuelve a iniciar sesión.",
    };
  }

  const { data: perfil, error: perfilError } = await authClient
    .from("profiles")
    .select("rol, activo")
    .eq("user_id", user.id)
    .maybeSingle();

  if (perfilError) {
    console.error(
      "Error al consultar perfil para eliminar expediente:",
      perfilError.code,
      perfilError.message,
    );
    return { ok: false, error: "No se pudo validar tu cuenta." };
  }

  if (!perfil?.activo) {
    return { ok: false, error: "Tu cuenta no está activa." };
  }

  if (perfil.rol !== "admin") {
    return {
      ok: false,
      error: "Solo un administrador puede eliminar expedientes.",
    };
  }

  if (
    typeof expedienteId !== "string" ||
    !UUID_RE.test(expedienteId)
  ) {
    return { ok: false, error: "Datos inválidos." };
  }

  if (!confirmacion || confirmacion.aceptoConsecuencias !== true) {
    return {
      ok: false,
      error:
        "Debes aceptar las implicaciones antes de eliminar el expediente.",
    };
  }

  const admin = createAdminClient();

  const { data: expediente, error: expedienteError } = await admin
    .from("expedientes")
    .select("id, folio, estatus")
    .eq("id", expedienteId)
    .maybeSingle();

  if (expedienteError) {
    console.error(
      "Error al consultar expediente para eliminar:",
      expedienteError.code,
      expedienteError.message,
    );
    return { ok: false, error: "No se pudo consultar el expediente." };
  }

  if (!expediente) {
    return {
      ok: false,
      error: "El expediente no existe o ya fue eliminado.",
    };
  }

  const folioEsperado = expediente.folio.trim().toUpperCase();
  const folioRecibido =
    typeof confirmacion.folio === "string"
      ? confirmacion.folio.trim().toUpperCase()
      : "";

  if (folioRecibido !== folioEsperado) {
    return {
      ok: false,
      error: "El folio no coincide con el expediente.",
    };
  }

  const fraseEsperada = `ELIMINAR ${folioEsperado}`;
  const fraseRecibida =
    typeof confirmacion.frase === "string"
      ? confirmacion.frase.trim().toUpperCase()
      : "";

  if (fraseRecibida !== fraseEsperada) {
    return {
      ok: false,
      error: `La frase de confirmación debe ser exactamente "${fraseEsperada}".`,
    };
  }

  const { data: actores, error: actoresError } = await admin
    .from("actores")
    .select("id")
    .eq("expediente_id", expedienteId);

  if (actoresError) {
    console.error(
      "Error al consultar actores para eliminar expediente:",
      actoresError.code,
      actoresError.message,
    );
    return { ok: false, error: "No se pudieron consultar los actores." };
  }

  const actorIds = (actores ?? []).map((actor) => actor.id);
  let documentos: Array<{ id: string; archivo_path: string }> = [];

  if (actorIds.length > 0) {
    const { data: docs, error: docsError } = await admin
      .from("documentos")
      .select("id, archivo_path")
      .in("actor_id", actorIds);

    if (docsError) {
      console.error(
        "Error al consultar documentos para eliminar expediente:",
        docsError.code,
        docsError.message,
      );
      return { ok: false, error: "No se pudieron consultar los documentos." };
    }

    documentos = docs ?? [];
  }

  const rutasStorage = new Set<string>(
    documentos
      .map((documento) => documento.archivo_path)
      .filter((ruta): ruta is string => Boolean(ruta)),
  );
  const listadoStorage = await listarArchivosEnPrefijo(admin, expedienteId);

  if (listadoStorage.error) {
    console.error(
      "Error al listar archivos del expediente:",
      listadoStorage.error,
    );
    return {
      ok: false,
      error: "No se pudieron consultar los archivos del expediente.",
    };
  }

  for (const ruta of listadoStorage.rutas) {
    rutasStorage.add(ruta);
  }

  const rutas = Array.from(rutasStorage);

  for (let indice = 0; indice < rutas.length; indice += 100) {
    const lote = rutas.slice(indice, indice + 100);
    const { error: storageError } = await admin.storage
      .from("documentos")
      .remove(lote);

    if (storageError) {
      console.error(
        "Error al eliminar archivos del expediente:",
        storageError.message,
      );
      return {
        ok: false,
        error:
          "No se pudieron eliminar los archivos del expediente. No se borró el expediente.",
      };
    }
  }

  if (actorIds.length > 0) {
    const { error: notificacionesError } = await admin
      .from("notificaciones")
      .delete()
      .in("actor_id", actorIds);

    if (notificacionesError) {
      console.error(
        "Error al eliminar notificaciones del expediente:",
        notificacionesError.code,
        notificacionesError.message,
      );
      return {
        ok: false,
        error: "No se pudieron eliminar las notificaciones del expediente.",
      };
    }
  }

  const { data: eliminado, error: deleteError } = await admin
    .from("expedientes")
    .delete()
    .eq("id", expedienteId)
    .select("id")
    .maybeSingle();

  if (deleteError || !eliminado) {
    console.error(
      "Error al eliminar expediente:",
      deleteError?.code,
      deleteError?.message ?? "sin fila eliminada",
    );
    return { ok: false, error: "No se pudo eliminar el expediente." };
  }

  const { error: auditoriaError } = await admin.from("auditoria").insert({
    accion: "eliminar_expediente",
    entidad: "expedientes",
    entidad_id: expedienteId,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: {
      folio: expediente.folio,
      estatus: expediente.estatus,
      actores_eliminados: actorIds.length,
      documentos_eliminados: documentos.length,
      archivos_eliminados: rutas.length,
    },
  });

  if (auditoriaError) {
    console.error(
      "No se pudo registrar auditoría de eliminación:",
      auditoriaError.code,
      auditoriaError.message,
    );
  }

  revalidatePath("/panel/expedientes");
  revalidatePath(`/panel/expedientes/${expedienteId}`);

  return { ok: true };
}
