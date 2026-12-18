"use client";

import { AlertTriangle, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  estatusLabels,
  formatDateTime,
  rolActorLabels,
  tipoInmuebleLabels,
  tipoPolizaLabels,
  tipoPersonaLabels,
} from "@/lib/format";
import { eliminarExpediente } from "../actions";
import { DialogoRevision } from "./documentos/dialogo-revision";

export type ActorResumenEliminacion = {
  rol: string;
  nombre: string;
  tipoPersona: string;
};

export type ResumenEliminacion = {
  documentos: number;
  enlaces: number;
  notificaciones: number;
  historial: number;
};

export function EliminarExpediente({
  expediente,
  resumen,
}: {
  expediente: {
    id: string;
    folio: string;
    estatus: string;
    tipoInmueble: string;
    tipoPoliza: string;
    createdAt: string;
    actores: ActorResumenEliminacion[];
  };
  resumen: ResumenEliminacion;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [entiendeIrreversible, setEntiendeIrreversible] = useState(false);
  const [entiendeAlcance, setEntiendeAlcance] = useState(false);
  const [folioInput, setFolioInput] = useState("");
  const [fraseInput, setFraseInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState(false);

  const folio = expediente.folio.trim().toUpperCase();
  const fraseEsperada = `ELIMINAR ${folio}`;
  const folioCoincide = folioInput.trim().toUpperCase() === folio;
  const fraseCoincide = fraseInput.trim().toUpperCase() === fraseEsperada;

  function reiniciar() {
    setPaso(1);
    setEntiendeIrreversible(false);
    setEntiendeAlcance(false);
    setFolioInput("");
    setFraseInput("");
    setError(null);
    setPendiente(false);
  }

  function abrir() {
    reiniciar();
    setAbierto(true);
  }

  function cerrar() {
    if (!pendiente) {
      setAbierto(false);
      reiniciar();
    }
  }

  function continuarPaso2(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!folioCoincide) {
      return;
    }

    setError(null);
    setPaso(3);
  }

  async function confirmarEliminacion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!fraseCoincide || pendiente) {
      return;
    }

    setError(null);
    setPendiente(true);

    try {
      const resultado = await eliminarExpediente(expediente.id, {
        folio: folioInput,
        frase: fraseInput,
        aceptoConsecuencias: entiendeIrreversible && entiendeAlcance,
      });

      if (!resultado.ok) {
        setError(resultado.error);
        setPendiente(false);
        return;
      }

      setAbierto(false);
      router.push("/panel/expedientes");
      router.refresh();
    } catch {
      setError("No se pudo eliminar el expediente. Intenta de nuevo.");
      setPendiente(false);
    }
  }

  const titulo =
    paso === 1
      ? `Eliminar expediente ${folio}`
      : paso === 2
        ? "Verifica el expediente correcto"
        : "Confirmación final";
  const descripcion =
    paso === 1
      ? "Revisa con atención lo que implica borrar este expediente."
      : paso === 2
        ? "Confirma que se trata del expediente que deseas eliminar."
        : "Escribe la frase exacta para habilitar la eliminación definitiva.";

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={abrir}
        className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 aria-hidden="true" className="size-4" />
        Eliminar expediente
      </Button>

      {abierto ? (
        <DialogoRevision
          abierto={abierto}
          titulo={titulo}
          descripcion={descripcion}
          onCerrar={cerrar}
          pendiente={pendiente}
        >
            {paso === 1 ? (
              <div className="space-y-4">
                <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <p className="flex items-start gap-2 font-medium text-destructive">
                    <AlertTriangle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0"
                    />
                    Esta acción es permanente e irreversible.
                  </p>
                  <p className="text-muted-foreground">
                    Al eliminar el expediente{" "}
                    <strong className="text-foreground">{folio}</strong> se
                    borrará:
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                    <li>El expediente y todos sus datos generales.</li>
                    <li>
                      Los {expediente.actores.length} actores, incluyendo su
                      contacto, datos capturados y aceptación del aviso de
                      privacidad.
                    </li>
                    <li>
                      Los {resumen.documentos} documentos registrados y todos
                      los archivos del almacenamiento asociados al expediente,
                      incluidas versiones anteriores reemplazadas.
                    </li>
                    <li>
                      Los {resumen.enlaces} enlaces de captura; los actores ya
                      no podrán acceder a su portal.
                    </li>
                    <li>
                      Las {resumen.notificaciones} notificaciones y el historial
                      de estatus ({resumen.historial} movimientos).
                    </li>
                  </ul>
                  <p className="text-xs text-muted-foreground">
                    El catálogo de asesores y el historial de auditoría interno
                    se conservan. Esta acción no se puede deshacer ni recuperar
                    la información.
                  </p>
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={entiendeIrreversible}
                    onChange={(event) =>
                      setEntiendeIrreversible(event.target.checked)
                    }
                    disabled={pendiente}
                    className="mt-0.5 size-5 shrink-0 accent-primary"
                  />
                  <span>
                    Entiendo que esta acción es irreversible y que no podré
                    recuperar el expediente ni sus datos.
                  </span>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={entiendeAlcance}
                    onChange={(event) =>
                      setEntiendeAlcance(event.target.checked)
                    }
                    disabled={pendiente}
                    className="mt-0.5 size-5 shrink-0 accent-primary"
                  />
                  <span>
                    Entiendo que se eliminarán los documentos y archivos del
                    expediente, y que los enlaces de los actores dejarán de
                    funcionar.
                  </span>
                </label>

                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={cerrar}
                    disabled={pendiente}
                    data-autofocus="true"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setError(null);
                      setPaso(2);
                    }}
                    disabled={!entiendeIrreversible || !entiendeAlcance}
                  >
                    Continuar a verificación
                  </Button>
                </div>
              </div>
            ) : null}

            {paso === 2 ? (
              <form onSubmit={continuarPaso2} className="space-y-4">
                <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    Expediente a eliminar
                  </p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Folio</dt>
                      <dd className="font-semibold">{expediente.folio}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Estatus</dt>
                      <dd>
                        {estatusLabels[expediente.estatus] ??
                          expediente.estatus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Tipo de inmueble
                      </dt>
                      <dd>
                        {tipoInmuebleLabels[expediente.tipoInmueble] ??
                          expediente.tipoInmueble}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Tipo de póliza
                      </dt>
                      <dd>
                        {tipoPolizaLabels[expediente.tipoPoliza] ??
                          expediente.tipoPoliza}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-xs text-muted-foreground">Creado</dt>
                      <dd>{formatDateTime(expediente.createdAt)}</dd>
                    </div>
                  </dl>
                  <div>
                    <p className="text-xs text-muted-foreground">Actores</p>
                    <ul className="mt-1 space-y-1">
                      {expediente.actores.map((actor) => (
                        <li
                          key={`${actor.rol}-${actor.nombre}`}
                          className="flex flex-wrap items-baseline gap-x-2"
                        >
                          <span className="font-medium">
                            {rolActorLabels[actor.rol] ?? actor.rol}:
                          </span>
                          <span>{actor.nombre}</span>
                          <span className="text-xs text-muted-foreground">
                            ({tipoPersonaLabels[actor.tipoPersona] ?? actor.tipoPersona})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {resumen.documentos} documentos · {resumen.enlaces} enlaces ·{" "}
                    {resumen.notificaciones} notificaciones ·{" "}
                    {resumen.historial} movimientos de estatus
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmar_folio_eliminar">
                    Escribe el folio del expediente para confirmar
                  </Label>
                  <Input
                    id="confirmar_folio_eliminar"
                    value={folioInput}
                    onChange={(event) => {
                      setFolioInput(event.target.value);
                      setError(null);
                    }}
                    placeholder={expediente.folio}
                    autoComplete="off"
                    disabled={pendiente}
                  />
                  <p className="text-xs text-muted-foreground">
                    Debe coincidir exactamente con{" "}
                    <span className="font-mono font-medium text-foreground">
                      {expediente.folio}
                    </span>
                    .
                  </p>
                </div>

                {error ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setError(null);
                      setPaso(1);
                    }}
                    disabled={pendiente}
                  >
                    ← Volver
                  </Button>
                  <Button type="submit" disabled={!folioCoincide}>
                    Continuar a confirmación final
                  </Button>
                </div>
              </form>
            ) : null}

            {paso === 3 ? (
              <form onSubmit={confirmarEliminacion} className="space-y-4">
                <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                  <p className="font-medium text-destructive">
                    Última confirmación
                  </p>
                  <p>
                    Vas a eliminar definitivamente el expediente{" "}
                    <strong>{expediente.folio}</strong> junto con sus{" "}
                    {expediente.actores.length} actores,{" "}
                    {resumen.documentos} documentos y archivos asociados. Esta
                    acción no se puede deshacer.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirmar_frase_eliminar">
                    Escribe exactamente:{" "}
                    <span className="font-mono font-semibold">
                      {fraseEsperada}
                    </span>
                  </Label>
                  <Input
                    id="confirmar_frase_eliminar"
                    value={fraseInput}
                    onChange={(event) => {
                      setFraseInput(event.target.value);
                      setError(null);
                    }}
                    placeholder={fraseEsperada}
                    autoComplete="off"
                    disabled={pendiente}
                  />
                  <p className="text-xs text-muted-foreground">
                    Puedes escribirlo en mayúsculas o minúsculas; debe incluir
                    el folio completo.
                  </p>
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                  >
                    {error}
                  </p>
                ) : null}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setError(null);
                      setPaso(2);
                    }}
                    disabled={pendiente}
                  >
                    ← Volver
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={!fraseCoincide || pendiente}
                  >
                    {pendiente ? "Eliminando…" : "Eliminar definitivamente"}
                  </Button>
                </div>
              </form>
            ) : null}
        </DialogoRevision>
      ) : null}
    </>
  );
}
