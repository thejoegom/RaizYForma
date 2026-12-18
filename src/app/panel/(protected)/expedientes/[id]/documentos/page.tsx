import type { Metadata } from "next";
import { io } from "next/cache";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import {
  construirActorRevision,
  ordenarActoresRevision,
  type ActorRevision,
} from "@/lib/revision-documentos";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DocumentosRevision } from "./documentos-revision";

export const instant = false;

export const metadata: Metadata = {
  title: "Documentos — Raíz y Forma",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ id: string }>;
};

export default async function DocumentosExpedientePage({ params }: Props) {
  const { id } = await params;

  if (!UUID_RE.test(id)) {
    notFound();
  }

  await io();

  const supabase = await createClient();

  const { data: expediente } = await supabase
    .from("expedientes")
    .select("id, folio, estatus")
    .eq("id", id)
    .maybeSingle();

  if (!expediente) {
    notFound();
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let esAdmin = false;

  if (user) {
    const { data: perfil } = await supabase
      .from("profiles")
      .select("rol, activo")
      .eq("user_id", user.id)
      .maybeSingle();

    esAdmin = perfil?.activo === true && perfil.rol === "admin";
  }

  const [{ data: actores }, { data: tiposDocumento }] = await Promise.all([
    supabase
      .from("actores")
      .select("id, rol, tipo_persona, nombre, extranjero, datos")
      .eq("expediente_id", id),
    supabase
      .from("tipos_documento")
      .select(
        "id, codigo, nombre, descripcion, roles_aplicables, tipos_persona_aplicables, obligatorio, requiere_extranjero, activo, orden, condicion, permite_multiples",
      )
      .eq("activo", true)
      .order("orden", { ascending: true }),
  ]);

  const actorIds = (actores ?? []).map((actor) => actor.id);

  const documentos =
    actorIds.length > 0
      ? ((await supabase
          .from("documentos")
          .select(
            "id, actor_id, tipo_documento_id, archivo_path, mime, tamano_bytes, nombre_archivo, estado, nota_revision, created_at, updated_at",
          )
          .in("actor_id", actorIds)).data ?? [])
      : [];

  const admin = createAdminClient();
  const documentosConUrl = await Promise.all(
    documentos.map(async (documento) => {
      const { data: firma } = await admin.storage
        .from("documentos")
        .createSignedUrl(documento.archivo_path, 900);

      return { ...documento, urlFirmada: firma?.signedUrl ?? null };
    }),
  );

  const actoresRevision: ActorRevision[] = ordenarActoresRevision(
    actores ?? [],
  ).map((actor) =>
    construirActorRevision(actor, tiposDocumento ?? [], documentosConUrl),
  );

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Link
          href={`/panel/expedientes/${id}`}
          className="text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          ← {expediente.folio}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-heading text-3xl font-semibold tracking-tight">
              Documentos
            </h1>
            <p className="text-sm text-muted-foreground">
              Revisión y validación de documentos por actor.
            </p>
          </div>
          <Link
            href={`/panel/expedientes/${id}/paquete`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Ir a Paquete
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>

      <DocumentosRevision
        expedienteId={id}
        actores={actoresRevision}
        esAdmin={esAdmin}
      />
    </div>
  );
}
