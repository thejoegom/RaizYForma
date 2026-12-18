"use client";

import { cn } from "cn";
import {
  Check,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { useCallback, useState } from "react";
import {
  evaluarObligatoriosCaptura,
  expedientePortalCompleto,
  mensajeExpedienteCompleto,
  resumenDocumentosPortal,
  textoObligatoriosCaptura,
  type EstadoFormularioPortal,
} from "@/lib/portal-captura";
import { AceptarAvisoPrivacidad } from "./aceptar-aviso";
import {
  DocumentosActor,
  type ChecklistDocumentoPortal,
} from "./documentos-actor";
import { FormularioCaptura } from "./formulario-captura";
import type { ActorPortal, ExpedientePortal } from "./portal-tipos";
import { scrollASeccion } from "./scroll-seccion";

type PasoPortal = 1 | 2 | 3;

export function PortalActor({
  token,
  hoy,
  actor,
  expediente,
  estatus,
  checklist,
  puedeReemplazar,
}: {
  token: string;
  hoy: string;
  actor: ActorPortal;
  expediente: ExpedientePortal;
  estatus: string;
  checklist: ChecklistDocumentoPortal[];
  puedeReemplazar: boolean;
}) {
  const avisoAceptado = Boolean(actor.aviso_privacidad_aceptado_at);
  const documentos = resumenDocumentosPortal(checklist);
  const aprobado = estatus === "aprobado";

  const [formulario, setFormulario] = useState<EstadoFormularioPortal>(() => ({
    obligatorios: evaluarObligatoriosCaptura({
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      nombre: actor.nombre,
      celular: actor.celular ?? "",
      correo: actor.correo ?? "",
      datos: actor.datos,
    }),
    sincronizado: true,
  }));

  const handleEstadoFormulario = useCallback(
    (nuevo: EstadoFormularioPortal) => {
      setFormulario((previo) => {
        if (
          previo.sincronizado === nuevo.sincronizado &&
          previo.obligatorios.llenos === nuevo.obligatorios.llenos &&
          previo.obligatorios.total === nuevo.obligatorios.total &&
          previo.obligatorios.completos === nuevo.obligatorios.completos &&
          previo.obligatorios.faltantes.join(",") ===
            nuevo.obligatorios.faltantes.join(",")
        ) {
          return previo;
        }

        return nuevo;
      });
    },
    [],
  );

  const datosCompletos =
    avisoAceptado && formulario.obligatorios.completos && formulario.sincronizado;
  const docsCompletos = avisoAceptado && documentos.completos;

  const pasoActual: PasoPortal = !avisoAceptado
    ? 1
    : !datosCompletos
      ? 2
      : 3;

  const completo = expedientePortalCompleto({
    avisoAceptado,
    formulario,
    documentos,
  });

  const pasos: Array<{
    numero: PasoPortal;
    etiquetaCorta: string;
    etiqueta: string;
    detalle: string;
    completado: boolean;
    bloqueado: boolean;
    destino: string | null;
  }> = [
    {
      numero: 1,
      etiquetaCorta: "Aviso",
      etiqueta: "Aviso de privacidad",
      detalle: avisoAceptado ? "Aceptado" : "Pendiente",
      completado: avisoAceptado,
      bloqueado: false,
      destino: avisoAceptado ? "tus-datos" : null,
    },
    {
      numero: 2,
      etiquetaCorta: "Tus datos",
      etiqueta: "Tus datos",
      detalle: avisoAceptado
        ? textoObligatoriosCaptura(formulario.obligatorios)
        : "Bloqueado",
      completado: datosCompletos,
      bloqueado: !avisoAceptado,
      destino: avisoAceptado ? "tus-datos" : null,
    },
    {
      numero: 3,
      etiquetaCorta: "Documentos",
      etiqueta: "Documentos",
      detalle: !avisoAceptado
        ? "Bloqueado"
        : documentos.totalObligatorios === 0
          ? "Sin obligatorios"
          : `${documentos.listos} de ${documentos.totalObligatorios} obligatorios`,
      completado: docsCompletos,
      bloqueado: !avisoAceptado,
      destino: avisoAceptado ? "documentos" : null,
    },
  ];

  return (
    <>
      <nav
        aria-label="Progreso del expediente"
        className="sticky top-0 z-30 -mx-4 border-b border-border bg-background/95 px-3 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4"
      >
        <ol className="grid grid-cols-3 gap-1 sm:gap-2">
          {pasos.map((paso) => {
            const esActual = pasoActual === paso.numero;
            const contenido = (
              <>
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                      paso.completado
                        ? "border-status-approved-foreground/20 bg-status-approved text-status-approved-foreground"
                        : esActual
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {paso.bloqueado ? (
                      <Lock className="size-3" />
                    ) : paso.completado ? (
                      <Check className="size-3.5" />
                    ) : (
                      paso.numero
                    )}
                  </span>
                  <span className="min-w-0 truncate text-xs font-medium">
                    <span className="sm:hidden">{paso.etiquetaCorta}</span>
                    <span className="hidden sm:inline">{paso.etiqueta}</span>
                  </span>
                </span>
                <span
                  className={cn(
                    "block truncate text-[11px] leading-tight text-muted-foreground tabular-nums sm:text-xs",
                    esActual && !paso.completado && "text-foreground",
                  )}
                >
                  {paso.detalle}
                </span>
              </>
            );

            const clases = cn(
              "flex min-h-11 w-full flex-col items-start justify-center gap-0.5 rounded-lg px-1.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-2",
              esActual
                ? "bg-secondary text-secondary-foreground ring-1 ring-primary/25"
                : paso.completado
                  ? "text-foreground hover:bg-muted/60"
                  : "text-muted-foreground",
              paso.bloqueado && "cursor-not-allowed opacity-70",
            );

            const destino = paso.destino;

            if (destino) {
              return (
                <li key={paso.numero} className="min-w-0">
                  <button
                    type="button"
                    aria-current={esActual ? "step" : undefined}
                    onClick={() => scrollASeccion(destino)}
                    className={clases}
                  >
                    {contenido}
                  </button>
                </li>
              );
            }

            return (
              <li key={paso.numero} className="min-w-0">
                <button
                  type="button"
                  disabled
                  aria-current={esActual ? "step" : undefined}
                  className={clases}
                >
                  {contenido}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {!avisoAceptado ? (
        <div id="aviso-privacidad" className="scroll-mt-24 sm:scroll-mt-28">
          <AceptarAvisoPrivacidad token={token} />
        </div>
      ) : (
        <>
          {completo ? (
            <div
              role="status"
              data-testid="banner-expediente-completo"
              className="flex items-start gap-3 rounded-xl border border-status-approved-foreground/20 bg-status-approved p-4 text-sm text-status-approved-foreground shadow-card"
            >
              <CheckCircle2
                className="mt-0.5 size-5 shrink-0"
                aria-hidden="true"
              />
              <p>{mensajeExpedienteCompleto(aprobado)}</p>
            </div>
          ) : null}

          <FormularioCaptura
            token={token}
            hoy={hoy}
            actor={actor}
            expediente={expediente}
            onEstadoChange={handleEstadoFormulario}
          />
          <DocumentosActor
            token={token}
            items={checklist}
            puedeReemplazar={puedeReemplazar}
          />
        </>
      )}
    </>
  );
}
