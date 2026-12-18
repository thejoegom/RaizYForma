// @vitest-environment node

import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import {
  crearFichaPdf,
  crearPaqueteZip,
  limpiarTextoPdf,
  sanitizarNombreArchivo,
  type PaqueteData,
} from "./paquete";

const pdf = new TextEncoder().encode("%PDF-1.4\ncontenido de prueba\n%%EOF");

const paquete: PaqueteData = {
  generado_at: "2026-12-14T18:00:00.000Z",
  generado_por: "E2E",
  expediente: {
    folio: "RF-2026-0001",
    estatus: "completo_por_aprobar",
    tipo_inmueble: "habitacional",
    tipo_poliza: "basica",
    duracion_meses: 12,
    fecha_inicio: "2027-01-01",
    fecha_terminacion: null,
    fecha_firma: null,
    periodo_gracia_dias: 0,
    monto_renta: 10000,
    monto_poliza: 3750,
    asesor: { nombre: "Asesor Prueba", celular: null, correo: null },
    notas: "Notas con acentos: ñ á é í ó ú y una flecha → —",
    created_at: "2026-12-14T17:00:00.000Z",
  },
  actores: [
    {
      rol: "arrendador",
      tipo_persona: "fisica",
      nombre: "Ana Pérez",
      celular: "5512345678",
      correo: "ana@example.com",
      extranjero: false,
      datos: {
        rfc: "PEGA800101ABC",
        estado_civil: "casado",
        referencias: [
          { nombre: "Ref 1", telefono: "5500000001", relacion: "Familiar" },
        ],
      },
      aviso_privacidad_aceptado_at: "2026-12-14T17:05:00.000Z",
      aviso_privacidad_version: "v0.1-preliminar-2026-12",
      documentos: [
        {
          codigo: "ine_pasaporte",
          nombre_tipo: "INE o pasaporte",
          descripcion: null,
          obligatorio: true,
          estado: "recibido",
          nombre_archivo: "ine.pdf",
          mime: "application/pdf",
          tamano_bytes: pdf.length,
          hash: "abc",
          nota_revision: null,
          reviewed_at: null,
          archivo_path: "exp/actor/ine_pasaporte/uuid.pdf",
          contenido: pdf,
        },
        {
          codigo: "predial_escritura",
          nombre_tipo: "Predial y escritura",
          descripcion: null,
          obligatorio: true,
          estado: "pendiente",
          nombre_archivo: null,
          mime: null,
          tamano_bytes: null,
          hash: null,
          nota_revision: null,
          reviewed_at: null,
          archivo_path: null,
          contenido: null,
        },
      ],
    },
  ],
  historial: [
    {
      estatus_anterior: null,
      estatus_nuevo: "recibiendo_informacion",
      nota: null,
      created_at: "2026-12-14T17:00:00.000Z",
    },
  ],
  incidencias: [],
};

describe("paquete", () => {
  it("limpia texto para el PDF conservando acentos", () => {
    expect(limpiarTextoPdf("A → B — “hola”… ñ")).toBe(
      'A -> B - "hola"... ñ',
    );
  });

  it("sanea nombres de archivo", () => {
    expect(sanitizarNombreArchivo("../ine:uno?.pdf")).toBe(
      ".._ine_uno_.pdf",
    );
  });

  it("genera una ficha PDF válida", async () => {
    const bytes = await crearFichaPdf(paquete);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("genera el ZIP con ficha, datos, historial y documento", async () => {
    const zipBytes = await crearPaqueteZip(paquete);
    const zip = await JSZip.loadAsync(zipBytes);
    const nombres = Object.keys(zip.files);

    expect(nombres).toContain("ficha.pdf");
    expect(nombres).toContain("datos.json");
    expect(nombres).toContain("historial_estatus.json");
    expect(nombres).toContain(
      "documentos/arrendador/ine_pasaporte-ine.pdf",
    );

    const datosTexto = await zip.file("datos.json")!.async("string");
    expect(datosTexto).not.toContain("token_hash");
    expect(datosTexto).not.toContain("contenido");

    const datos = JSON.parse(datosTexto);
    expect(datos.expediente.folio).toBe("RF-2026-0001");
    expect(datos.actores[0].documentos[0].ruta_zip).toBe(
      "documentos/arrendador/ine_pasaporte-ine.pdf",
    );
    expect(datos.actores[0].documentos[1].ruta_zip).toBeNull();

    const docBytes = await zip
      .file("documentos/arrendador/ine_pasaporte-ine.pdf")!
      .async("uint8array");
    expect(Buffer.from(docBytes)).toEqual(Buffer.from(pdf));
  });

  it("evita rutas duplicadas en el ZIP con sufijos -2, -3 y las refleja en datos.json", async () => {
    const documento = paquete.actores[0].documentos[0];
    const paqueteDuplicado: PaqueteData = {
      ...paquete,
      actores: [
        {
          ...paquete.actores[0],
          documentos: [
            documento,
            { ...documento, hash: "def" },
            { ...documento, hash: "ghi" },
          ],
        },
      ],
    };

    const zipBytes = await crearPaqueteZip(paqueteDuplicado);
    const zip = await JSZip.loadAsync(zipBytes);
    const nombres = Object.keys(zip.files);

    expect(nombres).toContain(
      "documentos/arrendador/ine_pasaporte-ine.pdf",
    );
    expect(nombres).toContain(
      "documentos/arrendador/ine_pasaporte-ine-2.pdf",
    );
    expect(nombres).toContain(
      "documentos/arrendador/ine_pasaporte-ine-3.pdf",
    );

    const datos = JSON.parse(
      await zip.file("datos.json")!.async("string"),
    );
    expect(
      datos.actores[0].documentos.map(
        (item: { ruta_zip: string }) => item.ruta_zip,
      ),
    ).toEqual([
      "documentos/arrendador/ine_pasaporte-ine.pdf",
      "documentos/arrendador/ine_pasaporte-ine-2.pdf",
      "documentos/arrendador/ine_pasaporte-ine-3.pdf",
    ]);
  });
});
