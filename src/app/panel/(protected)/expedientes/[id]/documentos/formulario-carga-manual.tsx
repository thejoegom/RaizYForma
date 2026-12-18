"use client";

import {
  AlertCircle,
  Loader2,
  Upload,
} from "lucide-react";
import { useId, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rolActorLabels } from "@/lib/format";
import { validarArchivoDocumento } from "@/lib/portal-captura";
import type { ActorRevision, ItemRevision } from "@/lib/revision-documentos";
import { formatFileSize } from "@/lib/format";
import { subirDocumentoManual } from "./actions";
import { DialogoRevision } from "./dialogo-revision";

const ACCEPT_DOCUMENTOS =
  ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";

export function FormularioCargaManual({
  expedienteId,
  actor,
  item,
  onCerrar,
  onSubido,
}: {
  expedienteId: string;
  actor: ActorRevision;
  item: ItemRevision;
  onCerrar: () => void;
  onSubido: () => void;
}) {
  const inputId = useId();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function manejarCambioArchivo(event: ChangeEvent<HTMLInputElement>) {
    const seleccionado = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (!seleccionado) {
      setArchivo(null);
      return;
    }

    const errorValidacion = validarArchivoDocumento({
      name: seleccionado.name,
      type: seleccionado.type,
      size: seleccionado.size,
    });

    if (errorValidacion) {
      setArchivo(null);
      setError(errorValidacion);
      return;
    }

    setArchivo(seleccionado);
    setError(null);
  }

  async function manejarEnvio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) {
      return;
    }

    if (!archivo) {
      setError("Selecciona un archivo.");
      return;
    }

    const errorValidacion = validarArchivoDocumento({
      name: archivo.name,
      type: archivo.type,
      size: archivo.size,
    });

    if (errorValidacion) {
      setError(errorValidacion);
      return;
    }

    setError(null);
    setEnviando(true);

    const formData = new FormData();
    formData.append("archivo", archivo);

    try {
      const resultado = item.documentoId
        ? await subirDocumentoManual(
            expedienteId,
            actor.id,
            item.tipoDocumentoId,
            formData,
            item.documentoId,
          )
        : await subirDocumentoManual(
            expedienteId,
            actor.id,
            item.tipoDocumentoId,
            formData,
          );

      if (!resultado.ok) {
        setError(resultado.error);
        setEnviando(false);
        return;
      }

      setEnviando(false);
      onSubido();
    } catch {
      setError("No se pudo subir el archivo. Intenta de nuevo.");
      setEnviando(false);
    }
  }

  return (
    <DialogoRevision
      abierto
      titulo="Carga manual (excepción)"
      descripcion="Reemplaza el enlace personal solo para casos excepcionales."
      onCerrar={() => {
        if (!enviando) {
          onCerrar();
        }
      }}
      pendiente={enviando}
    >
      <form onSubmit={manejarEnvio} noValidate className="space-y-4">
        <p className="rounded-lg bg-status-warning px-3 py-2 text-xs text-status-warning-foreground">
          Uso excepcional: se recomienda que el actor cargue sus documentos
          desde su enlace personal.
        </p>

        <div className="space-y-1 text-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {rolActorLabels[actor.rol] ?? actor.rol} · {actor.nombre}
          </p>
          <p className="font-medium">
            {item.nombre}
            {item.obligatorio ? (
              <span className="ml-1 text-destructive">*</span>
            ) : (
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                Opcional
              </span>
            )}
          </p>
          {item.documentoId && item.nombreArchivo ? (
            <p
              className="truncate text-xs text-muted-foreground"
              title={item.nombreArchivo}
            >
              Archivo actual: {item.nombreArchivo}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor={inputId}>
            {item.documentoId ? "Reemplazar archivo" : "Seleccionar archivo"}
          </Label>
          <Input
            id={inputId}
            type="file"
            accept={ACCEPT_DOCUMENTOS}
            onChange={manejarCambioArchivo}
            disabled={enviando}
            className="h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-primary"
          />
          <p className="text-xs text-muted-foreground">
            PDF, JPG, PNG o WEBP · Máx. 10 MB.
          </p>
          {archivo ? (
            <p className="flex items-center gap-1.5 text-xs text-foreground">
              <Upload className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate" title={archivo.name}>
                {archivo.name}
              </span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {formatFileSize(archivo.size)}
              </span>
            </p>
          ) : null}
        </div>

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 text-sm text-destructive"
          >
            <AlertCircle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onCerrar}
            disabled={enviando}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={enviando || !archivo}>
            {enviando ? (
              <>
                <Loader2
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Subiendo…
              </>
            ) : item.documentoId ? (
              "Reemplazar archivo"
            ) : (
              "Subir archivo"
            )}
          </Button>
        </div>
      </form>
    </DialogoRevision>
  );
}
