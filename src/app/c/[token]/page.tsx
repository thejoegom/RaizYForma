import type { Metadata } from "next";
import { io } from "next/cache";
import { headers } from "next/headers";
import Image from "next/image";
import { Lock } from "lucide-react";
import { aplicaDocumento, descripcionDocumentoVisible } from "@/lib/documentos";
import { hashToken } from "@/lib/enlaces";
import { fechaHoyCdmx } from "@/lib/fecha";
import { rolTitulos, tipoPersonaLabels } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { PortalActor } from "./portal-actor";

export const instant = false;

export const metadata: Metadata = {
  title: "Captura de datos — Raíz y Forma",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function EnlaceNoDisponible() {
  return (
    <main className="flex min-h-svh flex-1 flex-col items-center justify-center gap-5 px-6 py-12 text-center">
      <div className="inline-flex rounded-2xl border border-border bg-card px-6 py-4 shadow-card">
        <Image
          src="/raiz-y-forma-logo.png"
          alt="Raíz y Forma"
          width={2814}
          height={580}
          className="h-auto w-[220px]"
        />
      </div>
      <h1 className="font-heading text-3xl font-semibold tracking-tight">
        Enlace no disponible
      </h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Este enlace no es válido, expiró o fue revocado. Solicita uno nuevo a
        Raíz y Forma.
      </p>
    </main>
  );
}

export default async function CapturaPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  await io();

  const tokenHash = hashToken(token);
  const supabase = createAdminClient();

  const { data: ahoraDb } = await supabase.rpc("ahora");
  if (!ahoraDb) {
    return <EnlaceNoDisponible />;
  }
  const ahoraSistema = new Date(ahoraDb).getTime();
  const hoy = fechaHoyCdmx(ahoraSistema);

  const { data: enlace } = await supabase
    .from("enlaces_captura")
    .select("id, actor_id, expira_at, revoked_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  const valido =
    enlace &&
    !enlace.revoked_at &&
    new Date(enlace.expira_at).getTime() > ahoraSistema;

  if (!valido) {
    return <EnlaceNoDisponible />;
  }

  const { data: actor } = await supabase
    .from("actores")
    .select(
      "id, nombre, celular, correo, rol, tipo_persona, datos, extranjero, expediente_id, aviso_privacidad_aceptado_at, aviso_privacidad_version",
    )
    .eq("id", enlace.actor_id)
    .maybeSingle();

  if (!actor) {
    return <EnlaceNoDisponible />;
  }

  const { data: expediente } = await supabase
    .from("expedientes")
    .select("folio, tipo_inmueble, monto_renta, fecha_inicio, estatus")
    .eq("id", actor.expediente_id)
    .maybeSingle();

  if (!expediente) {
    return <EnlaceNoDisponible />;
  }

  const { data: tiposDocumento } = await supabase
    .from("tipos_documento")
    .select(
      "id, codigo, nombre, descripcion, roles_aplicables, tipos_persona_aplicables, obligatorio, requiere_extranjero, activo, orden, condicion, permite_multiples",
    )
    .eq("activo", true)
    .order("orden", { ascending: true });

  const { data: documentos } = await supabase
    .from("documentos")
    .select(
      "id, tipo_documento_id, archivo_path, mime, tamano_bytes, nombre_archivo, estado, nota_revision, created_at, updated_at",
    )
    .eq("actor_id", actor.id);

  const documentosConUrl = await Promise.all(
    (documentos ?? []).map(async (documento) => {
      const { data: firma } = await supabase.storage
        .from("documentos")
        .createSignedUrl(documento.archivo_path, 300);

      return { ...documento, urlFirmada: firma?.signedUrl ?? null };
    }),
  );

  const checklist = (tiposDocumento ?? [])
    .filter((tipo) =>
      aplicaDocumento(tipo, {
        rol: actor.rol,
        tipo_persona: actor.tipo_persona,
        extranjero: actor.extranjero,
        datos: actor.datos,
      }),
    )
    .map((tipo) => {
      const documentosTipo = documentosConUrl
        .filter((item) => item.tipo_documento_id === tipo.id)
        .sort((a, b) => {
          const fechaA = a.created_at ?? a.updated_at ?? "";
          const fechaB = b.created_at ?? b.updated_at ?? "";
          return fechaA.localeCompare(fechaB) || a.id.localeCompare(b.id);
        });

      return {
        tipoId: tipo.id,
        codigo: tipo.codigo,
        nombre: tipo.nombre,
        descripcion: descripcionDocumentoVisible(tipo.descripcion, actor.rol),
        obligatorio: tipo.obligatorio,
        permiteMultiples: tipo.permite_multiples,
        documentos: documentosTipo.map((documento) => ({
          id: documento.id,
          nombreArchivo: documento.nombre_archivo,
          mime: documento.mime,
          tamanoBytes: documento.tamano_bytes,
          estado: documento.estado,
          notaRevision: documento.nota_revision,
          subidoAt: documento.updated_at ?? documento.created_at,
          urlFirmada: documento.urlFirmada,
        })),
      };
    });

  const ahora = new Date(ahoraSistema).toISOString();

  await supabase
    .from("enlaces_captura")
    .update({ last_used_at: ahora })
    .eq("id", enlace.id);

  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || null;
  const userAgent = requestHeaders.get("user-agent") || null;

  await supabase.from("auditoria").insert({
    accion: "acceso_enlace",
    entidad: "enlaces_captura",
    entidad_id: enlace.id,
    actor_tipo: "actor",
    actor_id: actor.id,
    ip,
    user_agent: userAgent,
    metadata: {
      expediente_id: actor.expediente_id,
      rol: actor.rol,
    },
  });

  return (
    <main className="flex min-h-svh flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 sm:gap-8">
        <header className="flex flex-col items-center gap-4 text-center">
          <div className="inline-flex rounded-2xl border border-border bg-card px-6 py-4 shadow-card">
            <Image
              src="/raiz-y-forma-logo.png"
              alt="Raíz y Forma"
              width={2814}
              height={580}
              className="h-auto w-[220px]"
            />
          </div>
          <div className="space-y-2">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              Hola, {actor.nombre}
            </h1>
            <p className="text-sm text-muted-foreground">
              Expediente{" "}
              <span className="font-medium text-foreground">
                {expediente.folio}
              </span>{" "}
              · {rolTitulos[actor.rol] ?? actor.rol} ·{" "}
              {tipoPersonaLabels[actor.tipo_persona] ?? actor.tipo_persona}
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="size-3.5" aria-hidden="true" />
              Enlace personal y seguro
            </p>
          </div>
        </header>

        <PortalActor
          token={token}
          hoy={hoy}
          actor={{
            nombre: actor.nombre,
            celular: actor.celular,
            correo: actor.correo,
            rol: actor.rol,
            tipo_persona: actor.tipo_persona,
            datos: actor.datos,
            extranjero: actor.extranjero,
            aviso_privacidad_aceptado_at: actor.aviso_privacidad_aceptado_at,
            aviso_privacidad_version: actor.aviso_privacidad_version,
          }}
          expediente={{
            folio: expediente.folio,
            tipo_inmueble: expediente.tipo_inmueble,
            monto_renta: expediente.monto_renta,
            fecha_inicio: expediente.fecha_inicio,
          }}
          estatus={expediente.estatus}
          checklist={checklist}
          puedeReemplazar={expediente.estatus !== "aprobado"}
        />
      </div>
    </main>
  );
}
