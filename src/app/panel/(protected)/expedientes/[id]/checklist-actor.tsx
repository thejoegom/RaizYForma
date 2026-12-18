import { CheckCircle2, Circle, Clock } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ProgresoActor } from "@/lib/progreso-actores";

function textoDocumentos(progreso: ProgresoActor): string {
  const { total, listos, porCorregir } = progreso.documentos;

  if (total === 0) {
    return "Documentos obligatorios: sin documentos aplicables";
  }

  let texto = `Documentos obligatorios: ${listos}/${total} listos`;

  if (porCorregir > 0) {
    texto += ` · ${porCorregir} por corregir`;
  }

  return texto;
}

export function ChecklistActor({ progreso }: { progreso: ProgresoActor }) {
  const estadoDatos =
    progreso.estadoDatos ??
    (progreso.datosCapturados && progreso.hitos.datos
      ? "completo"
      : "pendiente");
  const items: Array<{
    key: string;
    estado: "completado" | "en_proceso" | "pendiente";
    texto: string;
  }> = [
    {
      key: "aviso",
      estado: progreso.hitos.aviso ? "completado" : "pendiente",
      texto: progreso.avisoAceptadoAt
        ? `Aviso de privacidad: aceptado el ${formatDateTime(progreso.avisoAceptadoAt)}`
        : "Aviso de privacidad: pendiente",
    },
    {
      key: "datos",
      estado:
        estadoDatos === "completo"
          ? "completado"
          : estadoDatos === "en_proceso"
            ? "en_proceso"
            : "pendiente",
      texto:
        estadoDatos === "completo"
          ? "Datos de captura: capturados"
          : estadoDatos === "en_proceso"
            ? "Datos de captura: en proceso"
            : "Datos de captura: pendientes",
    },
    {
      key: "documentos",
      estado: progreso.hitos.documentos ? "completado" : "pendiente",
      texto: textoDocumentos(progreso),
    },
  ];

  return (
    <ul className="space-y-1.5 text-xs">
      {items.map((item) => (
        <li key={item.key} className="flex items-start gap-2">
          {item.estado === "completado" ? (
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-primary"
            />
          ) : item.estado === "en_proceso" ? (
            <Clock
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-status-warning-foreground"
            />
          ) : (
            <Circle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground/60"
            />
          )}
          <span
            className={
              item.estado === "completado"
                ? "text-foreground"
                : item.estado === "en_proceso"
                  ? "text-status-warning-foreground"
                  : "text-muted-foreground"
            }
          >
            {item.texto}
          </span>
        </li>
      ))}
    </ul>
  );
}
