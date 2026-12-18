import { evaluarCompletitudDatos } from "@/lib/captura-completitud";
import { MAX_DOCUMENTO_BYTES } from "@/lib/documentos-archivo";

export type EstadoObligatoriosCaptura = {
  total: number;
  llenos: number;
  completos: boolean;
  faltantes: string[];
};

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function evaluarObligatoriosCaptura(entrada: {
  rol?: string;
  tipo_persona?: string;
  nombre: string;
  celular: string;
  correo: string;
  datos?: unknown;
}): EstadoObligatoriosCaptura {
  const faltantes: string[] = [];

  if (!entrada.nombre.trim()) {
    faltantes.push("nombre");
  }

  if (!entrada.celular.trim()) {
    faltantes.push("celular");
  }

  if (!CORREO_RE.test(entrada.correo.trim())) {
    faltantes.push("correo");
  }

  let totalDatos = 0;

  if (entrada.rol && entrada.tipo_persona) {
    const resultadoDatos = evaluarCompletitudDatos({
      rol: entrada.rol,
      tipo_persona: entrada.tipo_persona,
      datos: entrada.datos,
    });
    faltantes.push(...resultadoDatos.faltantes);
    totalDatos = resultadoDatos.total;
  }

  const total = 3 + totalDatos;

  return {
    total,
    llenos: total - faltantes.length,
    completos: faltantes.length === 0,
    faltantes,
  };
}

export function textoObligatoriosCaptura(
  estado: EstadoObligatoriosCaptura,
): string {
  if (estado.completos) {
    return "Datos completos";
  }

  return `${estado.llenos} de ${estado.total} obligatorios`;
}

export function formatHoraPortal(valor: string | null | undefined): string | null {
  if (!valor) {
    return null;
  }

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    return null;
  }

  const partes = new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);

  const hora = partes.find((parte) => parte.type === "hour")?.value ?? "";
  const minuto = partes.find((parte) => parte.type === "minute")?.value ?? "";

  if (!hora || !minuto) {
    return null;
  }

  return `${hora.padStart(2, "0")}:${minuto.padStart(2, "0")}`;
}

export type ItemChecklistPortal = {
  obligatorio: boolean;
  documentos: ReadonlyArray<{ estado: string }>;
};

export type ResumenDocumentosPortal = {
  totalObligatorios: number;
  cargados: number;
  listos: number;
  porCorregir: number;
  completos: boolean;
};

export function esDocumentoListo(estado: string | null | undefined): boolean {
  return estado === "recibido" || estado === "validado";
}

export function resumenDocumentosPortal(
  items: ReadonlyArray<ItemChecklistPortal>,
): ResumenDocumentosPortal {
  const obligatorios = items.filter((item) => item.obligatorio);
  let cargados = 0;
  let listos = 0;
  let porCorregir = 0;

  for (const item of obligatorios) {
    if (item.documentos.length === 0) {
      continue;
    }

    cargados += 1;

    if (item.documentos.every((documento) => esDocumentoListo(documento.estado))) {
      listos += 1;
    }

    if (item.documentos.some((documento) => documento.estado === "por_corregir")) {
      porCorregir += 1;
    }
  }

  return {
    totalObligatorios: obligatorios.length,
    cargados,
    listos,
    porCorregir,
    completos: obligatorios.length === 0 || listos === obligatorios.length,
  };
}

export function porcentajeDocumentos(resumen: ResumenDocumentosPortal): number {
  if (resumen.totalObligatorios === 0) {
    return 0;
  }

  return Math.round(
    (resumen.cargados / resumen.totalObligatorios) * 100,
  );
}

export function textoProgresoDocumentos(
  resumen: ResumenDocumentosPortal,
): string {
  return `${resumen.cargados} de ${resumen.totalObligatorios} documentos obligatorios cargados`;
}

const PISTAS_DOCUMENTO: Record<string, string> = {
  ine_pasaporte:
    "Sube un solo archivo (si son dos fotos de frente y vuelta, júntalas en un PDF o imagen).",
  escritura:
    "Sube un solo archivo PDF con el documento completo (máx. 10 MB).",
};

export function pistaDocumentoPortal(codigo: string): string | null {
  return PISTAS_DOCUMENTO[codigo] ?? null;
}

export type ArchivoValidable = {
  name: string;
  type: string;
  size: number;
};

export const TIPOS_ARCHIVO_PERMITIDOS = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const EXTENSIONES_ARCHIVO_PERMITIDAS = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
] as const;

export function esTipoArchivoPermitido(archivo: {
  name: string;
  type: string;
}): boolean {
  const mime = archivo.type.toLowerCase().trim();

  if ((TIPOS_ARCHIVO_PERMITIDOS as readonly string[]).includes(mime)) {
    return true;
  }

  const nombre = archivo.name.toLowerCase();

  return EXTENSIONES_ARCHIVO_PERMITIDAS.some((extension) =>
    nombre.endsWith(extension),
  );
}

export function validarArchivoDocumento(
  archivo: ArchivoValidable,
): string | null {
  if (archivo.size <= 0) {
    return "El archivo está vacío.";
  }

  if (archivo.size > MAX_DOCUMENTO_BYTES) {
    return "El archivo supera el límite de 10 MB.";
  }

  if (!esTipoArchivoPermitido(archivo)) {
    return "Formato no permitido. Usa PDF, JPG, PNG o WEBP.";
  }

  return null;
}

export type ContenidoDocumento = "pdf" | "imagen" | "otro";

export function clasificarContenidoDocumento(archivo: {
  mime: string;
  nombreArchivo?: string | null;
}): ContenidoDocumento {
  const mime = archivo.mime.toLowerCase();
  const nombre = (archivo.nombreArchivo ?? "").toLowerCase();

  if (mime === "application/pdf" || nombre.endsWith(".pdf")) {
    return "pdf";
  }

  if (mime.startsWith("image/") || /\.(jpe?g|png|webp)$/.test(nombre)) {
    return "imagen";
  }

  return "otro";
}

export type EstadoFormularioPortal = {
  obligatorios: EstadoObligatoriosCaptura;
  sincronizado: boolean;
};

export function expedientePortalCompleto(entrada: {
  avisoAceptado: boolean;
  formulario: EstadoFormularioPortal;
  documentos: ResumenDocumentosPortal;
}): boolean {
  return (
    entrada.avisoAceptado &&
    entrada.formulario.obligatorios.completos &&
    entrada.formulario.sincronizado &&
    entrada.documentos.completos
  );
}

export function mensajeExpedienteCompleto(aprobado: boolean): string {
  if (aprobado) {
    return "Información completa. Tu expediente está listo para revisión por parte de Raíz y Forma. El expediente ya está aprobado, por lo que no es posible editar ni reemplazar archivos.";
  }

  return "Información completa. Tu expediente está listo para revisión por parte de Raíz y Forma; puedes editar o reemplazar archivos mientras no sea aprobado.";
}
