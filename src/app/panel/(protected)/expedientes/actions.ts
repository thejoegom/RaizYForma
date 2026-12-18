"use server";

import { enviarYRegistrarEnlaceCorreo } from "@/lib/correo-enlaces";
import { correoConfigurado } from "@/lib/email";
import { construirUrlEnlace, generarTokenEnlace } from "@/lib/enlaces";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { parseExpedienteFormData } from "@/lib/validations/expediente";
import type {
  ActualizarNotasResult,
  CambiarEstatusResult,
  CrearExpedienteState,
  EnlaceCreado,
  EnviarEnlaceResult,
  GenerarEnlaceResult,
  MarcarEnvioResult,
  RevocarEnlaceResult,
  RevisarDocumentoResult,
  RolActor,
} from "./types";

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
