"use server";

import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { AVISO_PRIVACIDAD_VERSION } from "@/lib/aviso-privacidad";
import { aplicaDocumento } from "@/lib/documentos";
import {
  detectarTipoArchivo,
  MAX_DOCUMENTO_BYTES,
} from "@/lib/documentos-archivo";
import { hashToken } from "@/lib/enlaces";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  validarCaptura,
  type CapturaPayloadInput,
  type RolCaptura,
  type TipoPersonaCaptura,
} from "@/lib/validations/captura";
import type {
  AceptarAvisoResult,
  GuardarCapturaResult,
  SubirDocumentoResult,
} from "./types";

type ContextoToken =
  | {
      ok: true;
      supabase: ReturnType<typeof createAdminClient>;
      actor: {
        id: string;
        rol: RolCaptura;
        tipo_persona: TipoPersonaCaptura;
        expediente_id: string;
        extranjero: boolean;
        datos: unknown;
        aviso_privacidad_aceptado_at: string | null;
      };
    }
  | { ok: false; error: string };

const ENLACE_NO_DISPONIBLE =
  "El enlace ya no está disponible. Solicita uno nuevo a Raíz y Forma.";

async function getContextoToken(token: string): Promise<ContextoToken> {
  const supabase = createAdminClient();
  const tokenHash = hashToken(token);

  const { data: enlace } = await supabase
    .from("enlaces_captura")
    .select("id, actor_id, expira_at, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!enlace || enlace.revoked_at) {
    return { ok: false, error: ENLACE_NO_DISPONIBLE };
  }

  const { data: ahoraDb } = await supabase.rpc("ahora");
  if (
    !ahoraDb ||
    new Date(enlace.expira_at).getTime() <= new Date(ahoraDb).getTime()
  ) {
    return { ok: false, error: ENLACE_NO_DISPONIBLE };
  }

  const { data: actor } = await supabase
    .from("actores")
    .select(
      "id, rol, tipo_persona, expediente_id, extranjero, datos, aviso_privacidad_aceptado_at",
    )
    .eq("id", enlace.actor_id)
    .maybeSingle();

  if (!actor) {
    return { ok: false, error: ENLACE_NO_DISPONIBLE };
  }

  return {
    ok: true,
    supabase,
    actor: {
      id: actor.id,
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      expediente_id: actor.expediente_id,
      extranjero: actor.extranjero,
      datos: actor.datos,
      aviso_privacidad_aceptado_at: actor.aviso_privacidad_aceptado_at,
    },
  };
}

async function getRequestMeta() {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || null;
  const userAgent = requestHeaders.get("user-agent") || null;
  return { ip, userAgent };
}

export async function aceptarAvisoPrivacidad(
  token: string,
): Promise<AceptarAvisoResult> {
  const contexto = await getContextoToken(token);
  if (!contexto.ok) {
    return { ok: false, error: contexto.error };
  }

  const { supabase, actor } = contexto;

  if (!actor.aviso_privacidad_aceptado_at) {
    const { error } = await supabase
      .from("actores")
      .update({
        aviso_privacidad_aceptado_at: new Date().toISOString(),
        aviso_privacidad_version: AVISO_PRIVACIDAD_VERSION,
      })
      .eq("id", actor.id);

    if (error) {
      return {
        ok: false,
        error: "No se pudo registrar la aceptación. Intenta de nuevo.",
      };
    }

    const meta = await getRequestMeta();

    await supabase.from("auditoria").insert({
      accion: "aceptar_aviso_privacidad",
      entidad: "actores",
      entidad_id: actor.id,
      actor_tipo: "actor",
      actor_id: actor.id,
      ip: meta.ip,
      user_agent: meta.userAgent,
      metadata: {
        expediente_id: actor.expediente_id,
        version: AVISO_PRIVACIDAD_VERSION,
      },
    });

    const { error: recalcError } = await supabase.rpc(
      "recalcular_estatus_expediente",
      { p_expediente_id: actor.expediente_id },
    );
    if (recalcError) {
      console.error("Error al recalcular estatus:", recalcError.message);
    }
  }

  return { ok: true };
}

export async function guardarCaptura(
  token: string,
  payload: CapturaPayloadInput,
  opciones?: { autosave?: boolean },
): Promise<GuardarCapturaResult> {
  const contexto = await getContextoToken(token);
  if (!contexto.ok) {
    return { ok: false, error: contexto.error };
  }

  const { supabase, actor } = contexto;

  if (!actor.aviso_privacidad_aceptado_at) {
    return {
      ok: false,
      error: "Debes aceptar el aviso de privacidad antes de capturar tus datos.",
    };
  }

  const validacion = validarCaptura(actor.rol, actor.tipo_persona, payload);
  if (!validacion.ok) {
    return { ok: false, error: validacion.error };
  }

  const { parsed } = validacion;
  const data = parsed.data;

  const updateActor: {
    nombre: string;
    celular: string | null;
    correo: string;
    datos: NonNullable<Json>;
    extranjero?: boolean;
  } = {
    nombre: data.nombre,
    celular: data.celular || null,
    correo: data.correo,
    datos: data.datos as NonNullable<Json>,
  };

  if (parsed.tipo !== "arrendador") {
    updateActor.extranjero = data.extranjero;
  }

  const { error: actorError } = await supabase
    .from("actores")
    .update(updateActor)
    .eq("id", actor.id);

  if (actorError) {
    return {
      ok: false,
      error: "No se pudieron guardar tus datos. Intenta de nuevo.",
    };
  }

  let actualizoInmueble = false;

  if (parsed.tipo === "arrendador") {
    const inmueble = parsed.data.inmueble;

    const { data: expediente, error: expedienteError } = await supabase
      .from("expedientes")
      .select("id, tipo_poliza, fecha_inicio")
      .eq("id", actor.expediente_id)
      .maybeSingle();

    if (expedienteError || !expediente) {
      return {
        ok: false,
        error: "No se pudo actualizar el inmueble. Intenta de nuevo.",
      };
    }

    let montoPoliza: number | null = null;

    if (inmueble.monto_renta !== null) {
      const rpcArgs = {
        p_tipo_inmueble: inmueble.tipo_inmueble,
        p_tipo_poliza: expediente.tipo_poliza,
        p_monto_renta: inmueble.monto_renta,
        ...(expediente.fecha_inicio
          ? { p_fecha: expediente.fecha_inicio }
          : {}),
      };

      const { data: montoCalculado, error: calculoError } = await supabase.rpc(
        "calcular_monto_poliza",
        rpcArgs,
      );

      if (calculoError) {
        return {
          ok: false,
          error: "No se pudo calcular el monto de la póliza.",
        };
      }

      montoPoliza = montoCalculado ?? null;
    }

    const { error: updateExpedienteError } = await supabase
      .from("expedientes")
      .update({
        tipo_inmueble: inmueble.tipo_inmueble,
        monto_renta: inmueble.monto_renta,
        monto_poliza: montoPoliza,
      })
      .eq("id", actor.expediente_id);

    if (updateExpedienteError) {
      return {
        ok: false,
        error: "No se pudo actualizar el inmueble. Intenta de nuevo.",
      };
    }

    actualizoInmueble = true;
  }

  const meta = await getRequestMeta();

  await supabase.from("auditoria").insert({
    accion: "guardar_captura",
    entidad: "actores",
    entidad_id: actor.id,
    actor_tipo: "actor",
    actor_id: actor.id,
    ip: meta.ip,
    user_agent: meta.userAgent,
    metadata: {
      expediente_id: actor.expediente_id,
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      autosave: Boolean(opciones?.autosave),
      actualizo_inmueble: actualizoInmueble,
    },
  });

  const { error: recalcError } = await supabase.rpc(
    "recalcular_estatus_expediente",
    { p_expediente_id: actor.expediente_id },
  );
  if (recalcError) {
    console.error("Error al recalcular estatus:", recalcError.message);
  }

  return { ok: true, guardadoAt: new Date().toISOString() };
}

export async function subirDocumento(
  token: string,
  tipoDocumentoId: string,
  formData: FormData,
  documentoObjetivoId?: string,
): Promise<SubirDocumentoResult> {
  const contexto = await getContextoToken(token);
  if (!contexto.ok) {
    return { ok: false, error: contexto.error };
  }

  const { supabase, actor } = contexto;

  if (!actor.aviso_privacidad_aceptado_at) {
    return {
      ok: false,
      error: "Debes aceptar el aviso de privacidad antes de cargar documentos.",
    };
  }

  const archivo = formData.get("archivo");

  if (!(archivo instanceof File)) {
    return { ok: false, error: "Selecciona un archivo." };
  }

  if (archivo.size <= 0) {
    return { ok: false, error: "El archivo está vacío." };
  }

  if (archivo.size > MAX_DOCUMENTO_BYTES) {
    return { ok: false, error: "El archivo supera el límite de 10 MB." };
  }

  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const tipoArchivo = detectarTipoArchivo(bytes);

  if (!tipoArchivo) {
    return {
      ok: false,
      error: "Formato no permitido. Usa PDF, JPG, PNG o WEBP.",
    };
  }

  const { data: tipoDocumento } = await supabase
    .from("tipos_documento")
    .select(
      "id, codigo, nombre, descripcion, roles_aplicables, tipos_persona_aplicables, obligatorio, requiere_extranjero, activo, orden, condicion, permite_multiples",
    )
    .eq("id", tipoDocumentoId)
    .maybeSingle();

  if (!tipoDocumento || !tipoDocumento.activo) {
    return { ok: false, error: "Tipo de documento no disponible." };
  }

  if (
    !aplicaDocumento(tipoDocumento, {
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      extranjero: actor.extranjero,
      datos: actor.datos,
    })
  ) {
    return { ok: false, error: "Este documento no aplica a tu perfil." };
  }

  const { data: expediente } = await supabase
    .from("expedientes")
    .select("estatus")
    .eq("id", actor.expediente_id)
    .maybeSingle();

  if (!expediente) {
    return { ok: false, error: "Expediente no encontrado." };
  }

  if (expediente.estatus === "aprobado") {
    return {
      ok: false,
      error: "El expediente ya fue aprobado; no se pueden reemplazar documentos.",
    };
  }

  let existente: {
    id: string;
    archivo_path: string;
    estado: string;
  } | null = null;

  if (documentoObjetivoId) {
    const { data: objetivo, error: objetivoError } = await supabase
      .from("documentos")
      .select("id, archivo_path, estado")
      .eq("id", documentoObjetivoId)
      .eq("actor_id", actor.id)
      .eq("tipo_documento_id", tipoDocumentoId)
      .maybeSingle();

    if (objetivoError || !objetivo) {
      return { ok: false, error: "Documento no encontrado." };
    }

    existente = objetivo;
  } else if (!tipoDocumento.permite_multiples) {
    const { data: actual } = await supabase
      .from("documentos")
      .select("id, archivo_path, estado")
      .eq("actor_id", actor.id)
      .eq("tipo_documento_id", tipoDocumentoId)
      .maybeSingle();

    existente = actual ?? null;
  }

  const hash = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
  const path = `${actor.expediente_id}/${actor.id}/${tipoDocumento.codigo}/${randomUUID()}.${tipoArchivo.extension}`;
  const nombreArchivo =
    archivo.name.replace(/[\\/]/g, "_").trim().slice(0, 200) ||
    `${tipoDocumento.codigo}.${tipoArchivo.extension}`;

  const { error: uploadError } = await supabase.storage
    .from("documentos")
    .upload(path, Buffer.from(bytes), {
      contentType: tipoArchivo.mime,
      upsert: false,
    });

  if (uploadError) {
    console.error(
      "Error al subir documento a Storage:",
      uploadError.message,
    );
    return {
      ok: false,
      error: "No se pudo subir el archivo. Intenta de nuevo.",
    };
  }

  let documentoId: string;

  if (existente) {
    const { error: updateError } = await supabase
      .from("documentos")
      .update({
        archivo_path: path,
        mime: tipoArchivo.mime,
        tamano_bytes: archivo.size,
        hash,
        nombre_archivo: nombreArchivo,
        estado: "recibido",
        reviewed_by: null,
        reviewed_at: null,
        nota_revision: null,
      })
      .eq("id", existente.id);

    if (updateError) {
      console.error(
        "Error al actualizar documento:",
        updateError.message,
      );
      await supabase.storage.from("documentos").remove([path]);
      return { ok: false, error: "No se pudo guardar el documento." };
    }

    documentoId = existente.id;
  } else {
    const { data: nuevo, error: insertError } = await supabase
      .from("documentos")
      .insert({
        actor_id: actor.id,
        tipo_documento_id: tipoDocumentoId,
        archivo_path: path,
        mime: tipoArchivo.mime,
        tamano_bytes: archivo.size,
        hash,
        nombre_archivo: nombreArchivo,
        estado: "recibido",
      })
      .select("id")
      .single();

    if (insertError || !nuevo) {
      console.error(
        "Error al insertar documento:",
        insertError?.message ?? "sin fila devuelta",
      );
      await supabase.storage.from("documentos").remove([path]);
      return { ok: false, error: "No se pudo guardar el documento." };
    }

    documentoId = nuevo.id;
  }

  const meta = await getRequestMeta();

  await supabase.from("auditoria").insert({
    accion: existente ? "reemplazar_documento" : "subir_documento",
    entidad: "documentos",
    entidad_id: documentoId,
    actor_tipo: "actor",
    actor_id: actor.id,
    ip: meta.ip,
    user_agent: meta.userAgent,
    metadata: {
      expediente_id: actor.expediente_id,
      tipo_documento_id: tipoDocumentoId,
      codigo: tipoDocumento.codigo,
      nombre_archivo: nombreArchivo,
      mime: tipoArchivo.mime,
      tamano_bytes: archivo.size,
      hash,
      archivo_path_anterior: existente?.archivo_path ?? null,
      estado_anterior: existente?.estado ?? null,
      documento_objetivo_id: documentoObjetivoId ?? null,
    },
  });

  const { error: recalcError } = await supabase.rpc(
    "recalcular_estatus_expediente",
    { p_expediente_id: actor.expediente_id },
  );
  if (recalcError) {
    console.error("Error al recalcular estatus:", recalcError.message);
  }

  return { ok: true };
}
