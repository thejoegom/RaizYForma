import type { Metadata } from "next";
import { io } from "next/cache";
import {
  AlertTriangle,
  CheckCircle2,
  FileImage,
  FileText,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { estadoDocumentoLabels } from "@/lib/documentos";
import {
  estatusContractualBadgeClasses,
  estatusContractualLabels,
  estatusLabels,
  formatFileSize,
  obtenerEstatusContractual,
  rolActorLabels,
} from "@/lib/format";
import { clasificarContenidoDocumento } from "@/lib/portal-captura";
import {
  construirActorRevision,
  ESTADO_PAQUETE_BADGE_CLASSES,
  ESTADO_PAQUETE_LABELS,
  ordenarActoresRevision,
  resumirRevision,
} from "@/lib/revision-documentos";
import { createClient } from "@/lib/supabase/server";
import { DescargarPaqueteBoton } from "./descargar-paquete";

export const instant = false;

export const metadata: Metadata = {
  title: "Paquete — Raíz y Forma",
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Props = {
  params: Promise<{ id: string }>;
};

export default async function PaqueteExpedientePage({ params }: Props) {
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
            "id, actor_id, tipo_documento_id, nombre_archivo, mime, tamano_bytes, estado, nota_revision, created_at, updated_at",
          )
          .in("actor_id", actorIds)).data ?? [])
      : [];

  const actoresRevision = ordenarActoresRevision(actores ?? []).map((actor) =>
    construirActorRevision(actor, tiposDocumento ?? [], documentos),
  );
  const resumen = resumirRevision(
    actoresRevision.flatMap((actor) => actor.items),
  );
  const contractual = obtenerEstatusContractual(expediente.estatus);
  const urlDocumentos = `/panel/expedientes/${id}/documentos`;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href={`/panel/expedientes/${id}`}
          className="text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover"
        >
          ← {expediente.folio}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-3xl font-semibold tracking-tight">
            Paquete de investigación
          </h1>
          <span
            data-testid="estatus-contractual"
            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${estatusContractualBadgeClasses[contractual]}`}
          >
            {estatusContractualLabels[contractual]}
          </span>
          <span className="text-xs text-muted-foreground">
            Interno: {estatusLabels[expediente.estatus] ?? expediente.estatus}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Se genera al momento de la descarga con los datos y documentos
          vigentes del expediente.
        </p>
      </div>

      {resumen.completoYValidado ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl bg-status-approved px-4 py-3 text-sm font-medium text-status-approved-foreground"
        >
          <CheckCircle2
            className="mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            Expediente completo y validado. Listo para descargar y enviar a
            investigación.
          </p>
        </div>
      ) : (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-xl bg-status-warning px-4 py-3 text-sm text-status-warning-foreground sm:flex-row sm:items-start sm:justify-between sm:gap-4"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <p className="tabular-nums">
              Paquete parcial: {resumen.obligatoriosCargados} de{" "}
              {resumen.totalObligatorios} documentos obligatorios cargados ·{" "}
              {resumen.obligatoriosValidados} validados. Puedes descargar un
              corte preliminar, pero faltan elementos por completar o validar.
            </p>
          </div>
          <Link
            href={urlDocumentos}
            className="shrink-0 text-sm font-semibold underline underline-offset-4 hover:opacity-80"
          >
            Revisar documentos
          </Link>
        </div>
      )}

      <section className="space-y-5 rounded-xl border border-border bg-card p-4 shadow-card sm:p-6">
        <div className="space-y-1">
          <h2 className="font-heading text-xl font-semibold">
            Contenido del paquete
          </h2>
          <p className="text-xs text-muted-foreground">
            Vista previa de lo que incluirá el ZIP con la versión vigente de
            los datos.
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Documentación operativa
          </h3>

          <div className="flex items-start gap-3 rounded-lg border border-primary/20 bg-secondary/40 p-3 sm:p-4">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary"
              aria-hidden="true"
            >
              <FileText className="size-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium">ficha.pdf</p>
              <p className="text-xs text-muted-foreground sm:text-sm">
                Resumen del expediente, actores, datos capturados, documentos e
                historial.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {actoresRevision.map((actor) => {
              if (actor.items.length === 0) {
                return null;
              }

              return (
                <div key={actor.id} className="space-y-2">
                  <h4 className="font-heading text-base font-semibold">
                    {rolActorLabels[actor.rol] ?? actor.rol}{" "}
                    <span className="font-sans text-xs font-normal text-muted-foreground">
                      · {actor.nombre}
                    </span>
                  </h4>
                  <ul className="space-y-1.5">
                    {actor.items.map((item) => {
                      if (item.documentoId === null) {
                        return (
                          <li
                            key={item.id}
                            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border border-dashed border-border/70 px-3 py-1.5"
                          >
                            <span className="min-w-0 text-sm text-muted-foreground">
                              {item.nombre}
                              {item.obligatorio ? (
                                <span className="ml-1 text-destructive">*</span>
                              ) : null}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground/80">
                              No se incluye — sin archivo
                            </span>
                          </li>
                        );
                      }

                      const contenido = clasificarContenidoDocumento({
                        mime: item.mime ?? "",
                        nombreArchivo: item.nombreArchivo,
                      });
                      const nombreArchivo =
                        item.nombreArchivo ?? "Archivo cargado";

                      return (
                        <li
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-lg border border-border bg-background px-3 py-2"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span
                              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50 text-muted-foreground"
                              aria-hidden="true"
                            >
                              {contenido === "imagen" ? (
                                <FileImage className="size-4" />
                              ) : (
                                <FileText className="size-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p
                                className="truncate text-sm font-medium"
                                title={nombreArchivo}
                              >
                                {nombreArchivo}
                              </p>
                              <p
                                className="truncate text-xs text-muted-foreground"
                                title={item.nombre}
                              >
                                {item.nombre}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {formatFileSize(item.tamanoBytes)}
                            </span>
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2.5 py-1 text-xs font-medium",
                                ESTADO_PAQUETE_BADGE_CLASSES[item.estado] ??
                                  "bg-status-neutral text-status-neutral-foreground",
                              )}
                            >
                              {ESTADO_PAQUETE_LABELS[item.estado] ??
                                estadoDocumentoLabels[item.estado] ??
                                item.estado}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>

        <details className="rounded-lg border border-border bg-muted/20 px-4 py-3">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground sm:text-sm">
            Archivos técnicos y de auditoría incluidos en el ZIP
          </summary>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <strong>datos.json</strong>: datos estructurados del expediente,
              actores y documentos.
            </li>
            <li>
              <strong>historial_estatus.json</strong>: movimientos de estatus
              del expediente.
            </li>
          </ul>
        </details>

        <p className="text-xs text-muted-foreground">
          Los documentos pendientes o sin archivo se listan en la ficha y en
          datos.json, pero no se incluyen como archivos.
        </p>

        <div className="flex flex-wrap items-start gap-3">
          <DescargarPaqueteBoton expedienteId={expediente.id} />
          <Link
            href={urlDocumentos}
            className={buttonVariants({ variant: "outline" })}
          >
            Revisar documentos
          </Link>
        </div>
      </section>
    </div>
  );
}
