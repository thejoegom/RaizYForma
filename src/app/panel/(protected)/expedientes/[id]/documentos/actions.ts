"use server";

import { createHash, randomUUID } from "node:crypto";
import { aplicaDocumento } from "@/lib/documentos";
import {
  detectarTipoArchivo,
  MAX_DOCUMENTO_BYTES,
} from "@/lib/documentos-archivo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { SubirDocumentoManualResult } from "./types";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Carga manual excepcional de un documento por un administrador.
 * Replica el almacenamiento, validaciones y reglas de carga del portal
 * (/c/[token]), pero autenticada con sesión de panel.
 */
export async function subirDocumentoManual(
  expedienteId: string,
  actorId: string,
  tipoDocumentoId: string,
  formData: FormData,
  documentoObjetivoId?: string,
): Promise<SubirDocumentoManualResult> {
  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return { ok: false, error: "Tu sesión expiró. Vuelve a iniciar sesión." };
  }

  const { data: perfil, error: perfilError } = await authClient
    .from("profiles")
    .select("rol, activo")
    .eq("user_id", user.id)
    .maybeSingle();

  if (perfilError) {
    console.error(
      "Error al consultar perfil para carga manual:",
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
      error: "Solo un administrador puede cargar documentos manualmente.",
    };
  }

  if (
    typeof expedienteId !== "string" ||
    typeof actorId !== "string" ||
    typeof tipoDocumentoId !== "string" ||
    !UUID_RE.test(expedienteId) ||
    !UUID_RE.test(actorId) ||
    !UUID_RE.test(tipoDocumentoId) ||
    (documentoObjetivoId !== undefined &&
      (typeof documentoObjetivoId !== "string" ||
        !UUID_RE.test(documentoObjetivoId)))
  ) {
    return { ok: false, error: "Datos inválidos." };
  }

  const archivo = formData?.get("archivo");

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

  const admin = createAdminClient();

  const { data: expediente, error: expedienteError } = await admin
    .from("expedientes")
    .select("id, estatus")
    .eq("id", expedienteId)
    .maybeSingle();

  if (expedienteError) {
    console.error(
      "Error al consultar expediente para carga manual:",
      expedienteError.code,
      expedienteError.message,
    );
    return { ok: false, error: "No se pudo consultar el expediente." };
  }

  if (!expediente) {
    return { ok: false, error: "Expediente no encontrado." };
  }

  if (expediente.estatus === "aprobado") {
    return {
      ok: false,
      error:
        "El expediente ya está aprobado; no se pueden reemplazar documentos.",
    };
  }

  const { data: actor, error: actorError } = await admin
    .from("actores")
    .select("id, rol, tipo_persona, extranjero, datos, expediente_id")
    .eq("id", actorId)
    .maybeSingle();

  if (actorError) {
    console.error(
      "Error al consultar actor para carga manual:",
      actorError.code,
      actorError.message,
    );
    return { ok: false, error: "No se pudo consultar el actor." };
  }

  if (!actor || actor.expediente_id !== expedienteId) {
    return { ok: false, error: "Actor no encontrado en el expediente." };
  }

  const { data: tipoDocumento, error: tipoError } = await admin
    .from("tipos_documento")
    .select(
      "id, codigo, nombre, descripcion, roles_aplicables, tipos_persona_aplicables, obligatorio, requiere_extranjero, activo, orden, condicion, permite_multiples",
    )
    .eq("id", tipoDocumentoId)
    .maybeSingle();

  if (tipoError) {
    console.error(
      "Error al consultar tipo de documento para carga manual:",
      tipoError.code,
      tipoError.message,
    );
    return { ok: false, error: "No se pudo consultar el requisito." };
  }

  if (!tipoDocumento || !aplicaDocumento(tipoDocumento, actor)) {
    return { ok: false, error: "Este documento no aplica al actor." };
  }

  let existente: {
    id: string;
    archivo_path: string;
    estado: string;
  } | null = null;

  if (documentoObjetivoId) {
    const { data: objetivo, error: objetivoError } = await admin
      .from("documentos")
      .select("id, archivo_path, estado")
      .eq("id", documentoObjetivoId)
      .eq("actor_id", actorId)
      .eq("tipo_documento_id", tipoDocumentoId)
      .maybeSingle();

    if (objetivoError) {
      console.error(
        "Error al consultar documento objetivo para carga manual:",
        objetivoError.code,
        objetivoError.message,
      );
      return { ok: false, error: "No se pudo consultar el documento actual." };
    }

    if (!objetivo) {
      return { ok: false, error: "Documento no encontrado." };
    }

    existente = objetivo;
  } else if (!tipoDocumento.permite_multiples) {
    const { data: actual, error: existenteError } = await admin
      .from("documentos")
      .select("id, archivo_path, estado")
      .eq("actor_id", actorId)
      .eq("tipo_documento_id", tipoDocumentoId)
      .maybeSingle();

    if (existenteError) {
      console.error(
        "Error al consultar documento existente para carga manual:",
        existenteError.code,
        existenteError.message,
      );
      return { ok: false, error: "No se pudo consultar el documento actual." };
    }

    existente = actual ?? null;
  }

  const hash = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
  const path = `${expedienteId}/${actorId}/${tipoDocumento.codigo}/${randomUUID()}.${tipoArchivo.extension}`;
  const nombreArchivo =
    archivo.name.replace(/[\\/]/g, "_").trim().slice(0, 200) ||
    `${tipoDocumento.codigo}.${tipoArchivo.extension}`;

  const { error: uploadError } = await admin.storage
    .from("documentos")
    .upload(path, Buffer.from(bytes), {
      contentType: tipoArchivo.mime,
      upsert: false,
    });

  if (uploadError) {
    console.error(
      "Error al subir documento manual a Storage:",
      uploadError.message,
    );
    return {
      ok: false,
      error: "No se pudo subir el archivo. Intenta de nuevo.",
    };
  }

  let documentoId: string;

  if (existente) {
    const { error: updateError } = await admin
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
        "Error al actualizar documento manual:",
        updateError.code,
        updateError.message,
      );
      await admin.storage.from("documentos").remove([path]);
      return { ok: false, error: "No se pudo guardar el documento." };
    }

    documentoId = existente.id;
  } else {
    const { data: nuevo, error: insertError } = await admin
      .from("documentos")
      .insert({
        actor_id: actorId,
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
        "Error al insertar documento manual:",
        insertError?.code,
        insertError?.message ?? "sin fila devuelta",
      );
      await admin.storage.from("documentos").remove([path]);
      return { ok: false, error: "No se pudo guardar el documento." };
    }

    documentoId = nuevo.id;
  }

  const { error: auditoriaError } = await admin.from("auditoria").insert({
    accion: existente
      ? "reemplazar_documento_manual"
      : "subir_documento_manual",
    entidad: "documentos",
    entidad_id: documentoId,
    actor_tipo: "personal",
    actor_id: user.id,
    metadata: {
      origen: "carga_manual_admin",
      expediente_id: expedienteId,
      actor_id: actorId,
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

  if (auditoriaError) {
    console.error(
      "No se pudo registrar auditoría de carga manual:",
      auditoriaError.code,
      auditoriaError.message,
    );
  }

  const { error: recalcError } = await admin.rpc(
    "recalcular_estatus_expediente",
    { p_expediente_id: expedienteId },
  );

  if (recalcError) {
    console.error("Error al recalcular estatus:", recalcError.message);
  }

  return { ok: true };
}
