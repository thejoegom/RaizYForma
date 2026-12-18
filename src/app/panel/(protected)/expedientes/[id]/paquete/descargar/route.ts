import { NextResponse } from "next/server";
import { aplicaDocumento, descripcionDocumentoVisible } from "@/lib/documentos";
import {
  crearPaqueteZip,
  type PaqueteActor,
  type PaqueteData,
  type PaqueteDocumento,
} from "@/lib/paquete";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!UUID_RE.test(id)) {
    return NextResponse.json(
      { error: "Expediente no encontrado." },
      { status: 404 },
    );
  }

  const authClient = await createClient();
  const {
    data: { user },
  } = await authClient.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { data: perfil } = await authClient
    .from("profiles")
    .select("nombre, activo")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!perfil?.activo) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const admin = createAdminClient();

  const { data: expediente } = await admin
    .from("expedientes")
    .select(
      "id, folio, tipo_inmueble, tipo_poliza, duracion_meses, fecha_inicio, fecha_terminacion, fecha_firma, periodo_gracia_dias, monto_renta, monto_poliza, estatus, notas, created_at, asesor:asesores(nombre, celular, correo)",
    )
    .eq("id", id)
    .maybeSingle();

  if (!expediente) {
    return NextResponse.json(
      { error: "Expediente no encontrado." },
      { status: 404 },
    );
  }

  const { data: actores } = await admin
    .from("actores")
    .select(
      "id, rol, tipo_persona, nombre, celular, correo, datos, extranjero, aviso_privacidad_aceptado_at, aviso_privacidad_version",
    )
    .eq("expediente_id", id);

  const { data: tiposDocumento } = await admin
    .from("tipos_documento")
    .select(
      "id, codigo, nombre, descripcion, roles_aplicables, tipos_persona_aplicables, obligatorio, requiere_extranjero, activo, orden, condicion, permite_multiples",
    )
    .eq("activo", true)
    .order("orden", { ascending: true });

  const rolOrden: Record<string, number> = {
    arrendador: 0,
    inquilino: 1,
    fiador: 2,
  };

  const actoresOrdenados = [...(actores ?? [])].sort(
    (a, b) => (rolOrden[a.rol] ?? 99) - (rolOrden[b.rol] ?? 99),
  );

  const actorIds = actoresOrdenados.map((actor) => actor.id);

  const documentos =
    actorIds.length > 0
      ? ((await admin
          .from("documentos")
          .select(
            "id, actor_id, tipo_documento_id, archivo_path, mime, tamano_bytes, hash, nombre_archivo, estado, nota_revision, reviewed_at",
          )
          .in("actor_id", actorIds)).data ?? [])
      : [];

  const incidencias: string[] = [];
  const actoresPaquete: PaqueteActor[] = [];

  for (const actor of actoresOrdenados) {
    const tiposAplicables = (tiposDocumento ?? []).filter((tipo) =>
      aplicaDocumento(tipo, actor),
    );

    const documentosPaquete: PaqueteDocumento[] = [];

    for (const tipo of tiposAplicables) {
      const documentosTipo = documentos
        .filter(
          (item) =>
            item.actor_id === actor.id &&
            item.tipo_documento_id === tipo.id,
        )
        .sort((a, b) => a.id.localeCompare(b.id));

      if (documentosTipo.length === 0) {
        documentosPaquete.push({
          codigo: tipo.codigo,
          nombre_tipo: tipo.nombre,
          descripcion: descripcionDocumentoVisible(tipo.descripcion, actor.rol),
          obligatorio: tipo.obligatorio,
          estado: "pendiente",
          nombre_archivo: null,
          mime: null,
          tamano_bytes: null,
          hash: null,
          nota_revision: null,
          reviewed_at: null,
          archivo_path: null,
          contenido: null,
        });
        continue;
      }

      for (const documento of documentosTipo) {
        let contenido: Uint8Array | null = null;
        const archivoPath = documento.archivo_path ?? null;

        if (documento.archivo_path) {
          const { data: archivo, error: downloadError } = await admin.storage
            .from("documentos")
            .download(documento.archivo_path);

          if (downloadError || !archivo) {
            incidencias.push(
              `No se pudo descargar el documento "${tipo.nombre}"${
                documento.nombre_archivo
                  ? ` (${documento.nombre_archivo})`
                  : ""
              } de ${actor.nombre} (${actor.rol}): ${
                downloadError?.message ?? "archivo no disponible"
              }.`,
            );
          } else {
            contenido = new Uint8Array(await archivo.arrayBuffer());
          }
        }

        documentosPaquete.push({
          codigo: tipo.codigo,
          nombre_tipo: tipo.nombre,
          descripcion: descripcionDocumentoVisible(tipo.descripcion, actor.rol),
          obligatorio: tipo.obligatorio,
          estado: documento.estado,
          nombre_archivo: documento.nombre_archivo,
          mime: documento.mime,
          tamano_bytes: documento.tamano_bytes,
          hash: documento.hash,
          nota_revision: documento.nota_revision,
          reviewed_at: documento.reviewed_at,
          archivo_path: archivoPath,
          contenido,
        });
      }
    }

    const datosActor =
      actor.datos &&
      typeof actor.datos === "object" &&
      !Array.isArray(actor.datos)
        ? (actor.datos as Record<string, unknown>)
        : {};

    actoresPaquete.push({
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      nombre: actor.nombre,
      celular: actor.celular,
      correo: actor.correo,
      extranjero: actor.extranjero,
      datos: datosActor,
      aviso_privacidad_aceptado_at: actor.aviso_privacidad_aceptado_at,
      aviso_privacidad_version: actor.aviso_privacidad_version,
      documentos: documentosPaquete,
    });
  }

  const { data: historial } = await admin
    .from("historial_estatus")
    .select("estatus_anterior, estatus_nuevo, nota, created_at")
    .eq("expediente_id", id)
    .order("created_at", { ascending: true });

  const paquete: PaqueteData = {
    generado_at: new Date().toISOString(),
    generado_por: perfil.nombre || user.email || "Raíz y Forma",
    expediente: {
      folio: expediente.folio,
      estatus: expediente.estatus,
      tipo_inmueble: expediente.tipo_inmueble,
      tipo_poliza: expediente.tipo_poliza,
      duracion_meses: expediente.duracion_meses,
      fecha_inicio: expediente.fecha_inicio,
      fecha_terminacion: expediente.fecha_terminacion,
      fecha_firma: expediente.fecha_firma,
      periodo_gracia_dias: expediente.periodo_gracia_dias,
      monto_renta: expediente.monto_renta,
      monto_poliza: expediente.monto_poliza,
      asesor: expediente.asesor
        ? {
            nombre: expediente.asesor.nombre,
            celular: expediente.asesor.celular,
            correo: expediente.asesor.correo,
          }
        : null,
      notas: expediente.notas,
      created_at: expediente.created_at,
    },
    actores: actoresPaquete,
    historial: historial ?? [],
    incidencias,
  };

  try {
    const zipBytes = await crearPaqueteZip(paquete);
    const documentosIncluidos = actoresPaquete.reduce(
      (total, actor) =>
        total +
        actor.documentos.filter((documento) => documento.contenido).length,
      0,
    );

    await admin.from("auditoria").insert({
      accion: "descargar_paquete",
      entidad: "expedientes",
      entidad_id: id,
      actor_tipo: "personal",
      actor_id: user.id,
      metadata: {
        expediente_id: id,
        documentos_incluidos: documentosIncluidos,
        incidencias: incidencias.length,
      },
    });

    const nombreArchivo = `paquete-${expediente.folio}.zip`;
    const body = new Uint8Array(zipBytes);

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${nombreArchivo}"`,
        "Content-Length": String(body.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error al generar el paquete:", error);
    return NextResponse.json(
      { error: "No se pudo generar el paquete." },
      { status: 500 },
    );
  }
}
