import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { estadoDocumentoLabels } from "@/lib/documentos";
import {
  estatusContractualLabels,
  estatusLabels,
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  obtenerEstatusContractual,
  rolTitulos,
  tipoInmuebleLabels,
  tipoPersonaLabels,
  tipoPolizaLabels,
} from "@/lib/format";

export type PaqueteDocumento = {
  codigo: string;
  nombre_tipo: string;
  descripcion: string | null;
  obligatorio: boolean;
  estado: string;
  nombre_archivo: string | null;
  mime: string | null;
  tamano_bytes: number | null;
  hash: string | null;
  nota_revision: string | null;
  reviewed_at: string | null;
  archivo_path: string | null;
  contenido: Uint8Array | null;
};

export type PaqueteActor = {
  rol: string;
  tipo_persona: string;
  nombre: string;
  celular: string | null;
  correo: string | null;
  extranjero: boolean;
  datos: Record<string, unknown>;
  aviso_privacidad_aceptado_at: string | null;
  aviso_privacidad_version: string | null;
  documentos: PaqueteDocumento[];
};

export type PaqueteAsesor = {
  nombre: string;
  celular: string | null;
  correo: string | null;
};

export type PaqueteExpediente = {
  folio: string;
  estatus: string;
  tipo_inmueble: string;
  tipo_poliza: string;
  duracion_meses: number;
  fecha_inicio: string | null;
  fecha_terminacion: string | null;
  fecha_firma: string | null;
  periodo_gracia_dias: number;
  monto_renta: number | null;
  monto_poliza: number | null;
  asesor: PaqueteAsesor | null;
  notas: string | null;
  created_at: string;
};

export type PaqueteHistorial = {
  estatus_anterior: string | null;
  estatus_nuevo: string;
  nota: string | null;
  created_at: string;
};

export type PaqueteData = {
  generado_at: string;
  generado_por: string;
  expediente: PaqueteExpediente;
  actores: PaqueteActor[];
  historial: PaqueteHistorial[];
  incidencias: string[];
};

export function sanitizarNombreArchivo(nombre: string): string {
  const limpio = nombre
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, 120);

  return limpio || "archivo";
}

export function limpiarTextoPdf(texto: string): string {
  return texto
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/[\u2022\u00B7]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");
}

function rutaZipDocumento(
  rol: string,
  documento: PaqueteDocumento,
): string | null {
  if (!documento.contenido) {
    return null;
  }

  const nombre = sanitizarNombreArchivo(
    documento.nombre_archivo ?? `${documento.codigo}.bin`,
  );
  return `documentos/${rol}/${documento.codigo}-${nombre}`;
}

function separarExtension(ruta: string): [string, string] {
  const ultimoSlash = ruta.lastIndexOf("/");
  const ultimoPunto = ruta.lastIndexOf(".");

  if (ultimoPunto <= ultimoSlash) {
    return [ruta, ""];
  }

  return [ruta.slice(0, ultimoPunto), ruta.slice(ultimoPunto)];
}

function construirRutasZip(paquete: PaqueteData): Array<Array<string | null>> {
  const usadas = new Set<string>();

  return paquete.actores.map((actor) =>
    actor.documentos.map((documento) => {
      const base = rutaZipDocumento(actor.rol, documento);

      if (!base) {
        return null;
      }

      let ruta = base;

      if (usadas.has(ruta)) {
        const [sinExtension, extension] = separarExtension(base);
        let numero = 2;
        do {
          ruta = `${sinExtension}-${numero}${extension}`;
          numero += 1;
        } while (usadas.has(ruta));
      }

      usadas.add(ruta);
      return ruta;
    }),
  );
}

function construirDatosJson(
  paquete: PaqueteData,
  rutas: Array<Array<string | null>>,
) {
  return {
    generado_at: paquete.generado_at,
    generado_por: paquete.generado_por,
    expediente: paquete.expediente,
    actores: paquete.actores.map((actor, actorIndice) => ({
      rol: actor.rol,
      tipo_persona: actor.tipo_persona,
      nombre: actor.nombre,
      celular: actor.celular,
      correo: actor.correo,
      extranjero: actor.extranjero,
      aviso_privacidad_aceptado_at: actor.aviso_privacidad_aceptado_at,
      aviso_privacidad_version: actor.aviso_privacidad_version,
      datos: actor.datos,
      documentos: actor.documentos.map((documento, documentoIndice) => ({
        codigo: documento.codigo,
        nombre_tipo: documento.nombre_tipo,
        obligatorio: documento.obligatorio,
        estado: documento.estado,
        nombre_archivo: documento.nombre_archivo,
        ruta_zip: rutas[actorIndice]?.[documentoIndice] ?? null,
        mime: documento.mime,
        tamano_bytes: documento.tamano_bytes,
        hash: documento.hash,
        nota_revision: documento.nota_revision,
        reviewed_at: documento.reviewed_at,
      })),
    })),
    incidencias: paquete.incidencias,
  };
}

const ETIQUETAS_DATOS: Record<string, string> = {
  rfc: "RFC",
  representante_legal: "Representante legal",
  direccion_actual: "Dirección actual",
  estado_civil: "Estado civil",
  conyuge_nombre: "Cónyuge o pareja",
  conyuge_telefono: "Teléfono del cónyuge o pareja",
  cuenta_clabe: "CLABE",
  cuenta_banco: "Banco",
  cuenta_titular: "Titular de la cuenta",
  inmueble_direccion: "Dirección del inmueble",
  mantenimiento_monto: "Mantenimiento (monto)",
  mantenimiento_incluido: "Mantenimiento",
  servicios_pagados_por: "Servicios pagados por",
  estacionamientos: "Estacionamientos",
  mascotas: "Mascotas",
  ingresos_mensuales: "Ingresos mensuales comprobables",
  otros_ingresos: "Otros ingresos",
  jefe_inmediato_nombre: "Nombre del jefe inmediato",
  jefe_inmediato_telefono: "Teléfono del jefe inmediato",
  tipo_ocupacion: "Tipo de ocupación",
  tiempo_viviendo: "Tiempo de vivir ahí",
  motivo_cambio: "Motivo de cambio",
  personas_ocuparan: "Personas que ocuparán el inmueble",
  ocupacion: "Ocupación",
  lugar_trabajo: "Lugar de trabajo",
  direccion_empresa: "Dirección de la empresa",
  cargo: "Cargo o puesto",
  antiguedad: "Antigüedad",
  direccion_csf: "Dirección según CSF",
  utilidad_inmueble: "Utilidad del inmueble",
  garantia_tipo: "Tipo de garantía",
  propiedad_garantia_direccion: "Dirección de la propiedad en garantía",
  referencias: "Referencias",
};

const VALORES_DATOS: Record<string, Record<string, string>> = {
  estado_civil: {
    soltero: "Soltero(a)",
    casado: "Casado(a)",
    divorciado: "Divorciado(a)",
    viudo: "Viudo(a)",
    union_libre: "Unión libre",
  },
  tipo_ocupacion: {
    casa_familiar: "Casa familiar",
    rentada: "Rentada",
  },
  ocupacion: {
    empleado: "Empleado(a)",
    independiente: "Independiente",
  },
  mantenimiento_incluido: {
    incluido: "Incluido en la renta",
    adicional: "Adicional a la renta",
  },
  servicios_pagados_por: {
    inquilino: "Los paga el inquilino",
    renta: "Los cubre la renta",
  },
  garantia_tipo: {
    propiedad: "Propiedad en garantía",
    ingresos: "Ingresos",
  },
};

function humanizarClave(key: string): string {
  const texto = key.replace(/_/g, " ");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function formatearDato(key: string, value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "boolean") {
    return value ? "Sí" : "No";
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (typeof value === "string") {
    return VALORES_DATOS[key]?.[value] ?? value;
  }

  if (Array.isArray(value)) {
    if (key === "referencias") {
      return value
        .map((item, index) => {
          if (!item || typeof item !== "object") {
            return "";
          }

          const referencia = item as Record<string, unknown>;
          const partes = [
            referencia.nombre,
            referencia.telefono,
            referencia.relacion,
          ]
            .map((parte) => (typeof parte === "string" ? parte.trim() : ""))
            .filter(Boolean);

          return partes.length > 0
            ? `Referencia ${index + 1}: ${partes.join(" - ")}`
            : "";
        })
        .filter(Boolean)
        .join("\n");
    }

    return JSON.stringify(value);
  }

  return JSON.stringify(value);
}

export async function crearFichaPdf(paquete: PaqueteData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageSize: [number, number] = [595.28, 841.89];
  const marginX = 48;
  const bottomY = 48;
  const maxWidth = pageSize[0] - marginX * 2;
  const gris = rgb(0.42, 0.45, 0.5);
  const tinta = rgb(0.1, 0.12, 0.16);

  let page = doc.addPage(pageSize);
  let y = pageSize[1] - 48;

  function nuevaPagina() {
    page = doc.addPage(pageSize);
    y = pageSize[1] - 48;
  }

  function asegurar(alto: number) {
    if (y - alto < bottomY) {
      nuevaPagina();
    }
  }

  function envolver(
    texto: string,
    fuente: PDFFont,
    size: number,
    ancho: number,
  ): string[] {
    const limpio = limpiarTextoPdf(texto);
    const lineas: string[] = [];

    for (const parrafo of limpio.split("\n")) {
      if (parrafo.trim() === "") {
        lineas.push("");
        continue;
      }

      const palabras = parrafo.split(/\s+/);
      let actual = "";

      for (const palabra of palabras) {
        const prueba = actual ? `${actual} ${palabra}` : palabra;

        if (fuente.widthOfTextAtSize(prueba, size) <= ancho) {
          actual = prueba;
          continue;
        }

        if (actual) {
          lineas.push(actual);
          actual = "";
        }

        let resto = palabra;

        while (
          fuente.widthOfTextAtSize(resto, size) > ancho &&
          resto.length > 1
        ) {
          let corte = resto.length - 1;

          while (
            corte > 1 &&
            fuente.widthOfTextAtSize(resto.slice(0, corte), size) > ancho
          ) {
            corte -= 1;
          }

          lineas.push(resto.slice(0, corte));
          resto = resto.slice(corte);
        }

        actual = resto;
      }

      if (actual) {
        lineas.push(actual);
      }
    }

    return lineas;
  }

  function dibujarLineas(
    texto: string,
    opciones: {
      fuente?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      x?: number;
      lineHeight?: number;
      ancho?: number;
    } = {},
  ) {
    const fuente = opciones.fuente ?? font;
    const size = opciones.size ?? 10;
    const color = opciones.color ?? tinta;
    const x = opciones.x ?? marginX;
    const lineHeight = opciones.lineHeight ?? size * 1.35;
    const ancho = opciones.ancho ?? maxWidth - (x - marginX);
    const lineas = envolver(texto, fuente, size, ancho);

    for (const linea of lineas) {
      asegurar(lineHeight);

      if (linea) {
        page.drawText(linea, { x, y, size, font: fuente, color });
      }

      y -= lineHeight;
    }
  }

  function titulo(texto: string, size = 13) {
    y -= 10;
    asegurar(size * 1.5 + 8);
    dibujarLineas(texto, {
      fuente: bold,
      size,
      color: tinta,
      lineHeight: size * 1.3,
    });
    y -= 2;
  }

  function campo(etiqueta: string, valor: string) {
    const textoValor = limpiarTextoPdf(valor).trim();

    if (!textoValor) {
      return;
    }

    asegurar(28);
    page.drawText(limpiarTextoPdf(etiqueta), {
      x: marginX,
      y,
      size: 8,
      font: bold,
      color: gris,
    });
    y -= 12;
    dibujarLineas(textoValor, { size: 10 });
    y -= 2;
  }

  const { expediente } = paquete;
  const contractual = obtenerEstatusContractual(expediente.estatus);

  dibujarLineas("RAÍZ Y FORMA", {
    fuente: bold,
    size: 9,
    color: gris,
    lineHeight: 14,
  });
  dibujarLineas("Ficha del expediente", {
    fuente: bold,
    size: 22,
    lineHeight: 30,
  });
  dibujarLineas(expediente.folio, {
    fuente: bold,
    size: 14,
    color: rgb(0.2, 0.25, 0.33),
    lineHeight: 22,
  });
  dibujarLineas(
    `Estatus contractual: ${estatusContractualLabels[contractual]} | Estatus interno: ${
      estatusLabels[expediente.estatus] ?? expediente.estatus
    }`,
    { size: 9, color: gris, lineHeight: 14 },
  );
  dibujarLineas(
    `Generado: ${formatDateTime(paquete.generado_at)} | Por: ${paquete.generado_por}`,
    { size: 9, color: gris, lineHeight: 14 },
  );

  titulo("Expediente");
  campo(
    "Tipo de inmueble",
    tipoInmuebleLabels[expediente.tipo_inmueble] ?? expediente.tipo_inmueble,
  );
  campo(
    "Tipo de póliza",
    tipoPolizaLabels[expediente.tipo_poliza] ?? expediente.tipo_poliza,
  );
  campo("Duración", `${expediente.duracion_meses} meses`);
  campo("Periodo de gracia", `${expediente.periodo_gracia_dias} días`);
  campo("Renta mensual (MXN)", formatCurrency(expediente.monto_renta));
  campo("Monto de póliza (sin IVA)", formatCurrency(expediente.monto_poliza));
  campo("Fecha de inicio", formatDateOnly(expediente.fecha_inicio));
  campo(
    "Fecha de terminación",
    formatDateOnly(expediente.fecha_terminacion),
  );
  campo("Fecha de firma", formatDateOnly(expediente.fecha_firma));
  campo("Asesor", expediente.asesor?.nombre ?? "");
  if (expediente.asesor?.celular || expediente.asesor?.correo) {
    campo(
      "Contacto del asesor",
      [expediente.asesor.celular, expediente.asesor.correo]
        .filter(Boolean)
        .join(" | "),
    );
  }
  campo("Notas", expediente.notas ?? "");
  campo("Creado", formatDateTime(expediente.created_at));

  titulo("Actores");
  for (const actor of paquete.actores) {
    titulo(
      `${rolTitulos[actor.rol] ?? actor.rol} - ${actor.nombre}`,
      12,
    );
    dibujarLineas(
      `Tipo de persona: ${
        tipoPersonaLabels[actor.tipo_persona] ?? actor.tipo_persona
      } | Extranjero: ${actor.extranjero ? "Sí" : "No"}`,
      { size: 9, color: gris, lineHeight: 13 },
    );
    campo("Celular", actor.celular ?? "");
    campo("Correo", actor.correo ?? "");
    campo(
      "Aviso de privacidad",
      actor.aviso_privacidad_aceptado_at
        ? `Aceptado el ${formatDateTime(actor.aviso_privacidad_aceptado_at)} (versión ${
            actor.aviso_privacidad_version ?? "-"
          })`
        : "Pendiente",
    );

    const entradasDatos = Object.entries(actor.datos ?? {}).filter(
      ([key, value]) => formatearDato(key, value).trim() !== "",
    );

    dibujarLineas("Datos capturados", {
      fuente: bold,
      size: 10,
      color: rgb(0.2, 0.25, 0.33),
      lineHeight: 15,
    });

    if (entradasDatos.length === 0) {
      dibujarLineas("Sin datos capturados.", { size: 9, color: gris });
    } else {
      for (const [key, value] of entradasDatos) {
        campo(
          ETIQUETAS_DATOS[key] ?? humanizarClave(key),
          formatearDato(key, value),
        );
      }
    }

    dibujarLineas("Documentos", {
      fuente: bold,
      size: 10,
      color: rgb(0.2, 0.25, 0.33),
      lineHeight: 15,
    });

    if (actor.documentos.length === 0) {
      dibujarLineas("Sin documentos aplicables.", { size: 9, color: gris });
    } else {
      for (const documento of actor.documentos) {
        const estado =
          estadoDocumentoLabels[documento.estado] ?? documento.estado;
        const archivo = documento.nombre_archivo
          ? ` (${documento.nombre_archivo})`
          : documento.estado === "pendiente"
            ? " (sin archivo)"
            : "";
        dibujarLineas(
          `${documento.obligatorio ? "* " : ""}${documento.nombre_tipo}: ${estado}${archivo}`,
          { size: 9.5, lineHeight: 13 },
        );

        if (documento.nota_revision) {
          dibujarLineas(`Nota: ${documento.nota_revision}`, {
            size: 8.5,
            color: rgb(0.55, 0.35, 0.05),
            x: marginX + 12,
            lineHeight: 12,
          });
        }
      }
    }
  }

  titulo("Historial de estatus");
  if (paquete.historial.length === 0) {
    dibujarLineas("Sin movimientos registrados.", { size: 9, color: gris });
  } else {
    for (const movimiento of paquete.historial) {
      const transicion = movimiento.estatus_anterior
        ? `${
            estatusLabels[movimiento.estatus_anterior] ??
            movimiento.estatus_anterior
          } -> ${
            estatusLabels[movimiento.estatus_nuevo] ??
            movimiento.estatus_nuevo
          }`
        : (estatusLabels[movimiento.estatus_nuevo] ??
          movimiento.estatus_nuevo);

      dibujarLineas(
        `${formatDateTime(movimiento.created_at)} | ${transicion}${
          movimiento.nota ? ` | ${movimiento.nota}` : ""
        }`,
        { size: 9, lineHeight: 13 },
      );
    }
  }

  if (paquete.incidencias.length > 0) {
    titulo("Incidencias del paquete");
    for (const incidencia of paquete.incidencias) {
      dibujarLineas(`- ${incidencia}`, {
        size: 9,
        color: rgb(0.55, 0.2, 0.1),
        lineHeight: 13,
      });
    }
  }

  const paginas = doc.getPages();
  paginas.forEach((pagina, indice) => {
    pagina.drawText(limpiarTextoPdf(`Raíz y Forma - ${expediente.folio}`), {
      x: marginX,
      y: 26,
      size: 8,
      font,
      color: rgb(0.55, 0.58, 0.62),
    });

    const etiquetaPagina = `Página ${indice + 1} de ${paginas.length}`;
    const anchoPagina = font.widthOfTextAtSize(etiquetaPagina, 8);
    pagina.drawText(etiquetaPagina, {
      x: pageSize[0] - marginX - anchoPagina,
      y: 26,
      size: 8,
      font,
      color: rgb(0.55, 0.58, 0.62),
    });
  });

  return doc.save();
}

export async function crearPaqueteZip(
  paquete: PaqueteData,
): Promise<Uint8Array> {
  const zip = new JSZip();
  const ficha = await crearFichaPdf(paquete);
  const rutas = construirRutasZip(paquete);

  zip.file("ficha.pdf", ficha);
  zip.file(
    "datos.json",
    JSON.stringify(construirDatosJson(paquete, rutas), null, 2),
  );
  zip.file(
    "historial_estatus.json",
    JSON.stringify(paquete.historial, null, 2),
  );

  for (let actorIndice = 0; actorIndice < paquete.actores.length; actorIndice += 1) {
    const actor = paquete.actores[actorIndice];

    for (
      let documentoIndice = 0;
      documentoIndice < actor.documentos.length;
      documentoIndice += 1
    ) {
      const documento = actor.documentos[documentoIndice];
      const ruta = rutas[actorIndice]?.[documentoIndice];

      if (documento.contenido && ruta) {
        zip.file(ruta, documento.contenido);
      }
    }
  }

  if (paquete.incidencias.length > 0) {
    zip.file("incidencias.txt", paquete.incidencias.join("\n"));
  }

  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
