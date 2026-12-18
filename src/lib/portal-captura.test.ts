import { describe, expect, it } from "vitest";
import { MAX_DOCUMENTO_BYTES } from "./documentos-archivo";
import {
  clasificarContenidoDocumento,
  esDocumentoListo,
  esTipoArchivoPermitido,
  evaluarObligatoriosCaptura,
  expedientePortalCompleto,
  formatHoraPortal,
  mensajeExpedienteCompleto,
  porcentajeDocumentos,
  pistaDocumentoPortal,
  resumenDocumentosPortal,
  textoObligatoriosCaptura,
  textoProgresoDocumentos,
  validarArchivoDocumento,
  type ItemChecklistPortal,
  type ResumenDocumentosPortal,
} from "./portal-captura";

const DATOS_ARRENDADOR_COMPLETOS = {
  rfc: "PEGA800101ABC",
  direccion_actual: "Calle 1, CDMX",
  estado_civil: "soltero",
  cuenta_clabe: "012345678901234567",
  cuenta_banco: "Banco Demo",
  cuenta_titular: "Ana López",
  inmueble_direccion: "Calle 2, CDMX",
  mantenimiento_incluido: "incluido",
  servicios_pagados_por: "inquilino",
  estacionamientos: "1",
  mascotas: "No",
};

describe("evaluarObligatoriosCaptura", () => {
  it("marca completos nombre, celular y correo válidos", () => {
    const estado = evaluarObligatoriosCaptura({
      nombre: "Ana López",
      celular: "5512345678",
      correo: "ana@ejemplo.com",
    });

    expect(estado).toEqual({
      total: 3,
      llenos: 3,
      completos: true,
      faltantes: [],
    });
    expect(textoObligatoriosCaptura(estado)).toBe("Datos completos");
  });

  it("cuenta campos faltantes y tolera espacios", () => {
    const sinCorreo = evaluarObligatoriosCaptura({
      nombre: "  Ana  ",
      celular: "5512345678",
      correo: "   ",
    });

    expect(sinCorreo.llenos).toBe(2);
    expect(sinCorreo.completos).toBe(false);
    expect(sinCorreo.faltantes).toEqual(["correo"]);
    expect(textoObligatoriosCaptura(sinCorreo)).toBe("2 de 3 obligatorios");

    const sinCelular = evaluarObligatoriosCaptura({
      nombre: "Ana",
      celular: "   ",
      correo: "ana@ejemplo.com",
    });

    expect(sinCelular.llenos).toBe(2);
    expect(sinCelular.faltantes).toEqual(["celular"]);

    const correoInvalido = evaluarObligatoriosCaptura({
      nombre: "Ana",
      celular: "5512345678",
      correo: "ana-sin-arroba",
    });

    expect(correoInvalido.faltantes).toEqual(["correo"]);

    const vacio = evaluarObligatoriosCaptura({
      nombre: " ",
      celular: "",
      correo: "",
    });
    expect(vacio.llenos).toBe(0);
    expect(vacio.faltantes).toEqual(["nombre", "celular", "correo"]);
  });

  it("solo marca datos completos cuando todos los campos del formulario están llenos", () => {
    const base = {
      rol: "arrendador",
      tipo_persona: "fisica",
      nombre: "Ana López",
      celular: "5512345678",
      correo: "ana@ejemplo.com",
    };

    const parcial = evaluarObligatoriosCaptura({
      ...base,
      datos: { rfc: "PEGA800101ABC" },
    });

    expect(parcial.completos).toBe(false);
    expect(parcial.faltantes).toContain("direccion_actual");
    expect(textoObligatoriosCaptura(parcial)).not.toBe("Datos completos");

    const completo = evaluarObligatoriosCaptura({
      ...base,
      datos: DATOS_ARRENDADOR_COMPLETOS,
    });

    expect(completo.completos).toBe(true);
    expect(completo.total).toBeGreaterThan(3);
    expect(completo.faltantes).toEqual([]);
    expect(textoObligatoriosCaptura(completo)).toBe("Datos completos");
  });
});

describe("formatHoraPortal", () => {
  it("formatea la hora en America/Mexico_City con HH:MM", () => {
    expect(formatHoraPortal("2026-12-15T16:30:00.000Z")).toBe("10:30");
    expect(formatHoraPortal("2026-12-15T06:05:00.000Z")).toBe("00:05");
  });

  it("devuelve null para valores vacíos o inválidos", () => {
    expect(formatHoraPortal(null)).toBeNull();
    expect(formatHoraPortal(undefined)).toBeNull();
    expect(formatHoraPortal("no-es-fecha")).toBeNull();
  });
});

function item(
  obligatorio: boolean,
  estado: string | null,
): ItemChecklistPortal {
  return {
    obligatorio,
    documentos: estado === null ? [] : [{ estado }],
  };
}

function itemMultiple(
  obligatorio: boolean,
  estados: string[],
): ItemChecklistPortal {
  return {
    obligatorio,
    documentos: estados.map((estado) => ({ estado })),
  };
}

describe("resumenDocumentosPortal", () => {
  it("distingue cargados, listos y por corregir solo en obligatorios", () => {
    const resumen = resumenDocumentosPortal([
      item(true, null),
      item(true, "recibido"),
      item(true, "validado"),
      item(true, "por_corregir"),
      item(false, "recibido"),
    ]);

    expect(resumen).toEqual({
      totalObligatorios: 4,
      cargados: 3,
      listos: 2,
      porCorregir: 1,
      completos: false,
    });
    expect(porcentajeDocumentos(resumen)).toBe(75);
    expect(textoProgresoDocumentos(resumen)).toBe(
      "3 de 4 documentos obligatorios cargados",
    );
  });

  it("considera completos cuando todos los obligatorios están recibidos o validados", () => {
    const resumen = resumenDocumentosPortal([
      item(true, "recibido"),
      item(true, "validado"),
      item(false, null),
    ]);

    expect(resumen.completos).toBe(true);
    expect(resumen.cargados).toBe(2);
    expect(resumen.listos).toBe(2);
    expect(porcentajeDocumentos(resumen)).toBe(100);
  });

  it("marca completo cuando no hay documentos obligatorios", () => {
    const resumen = resumenDocumentosPortal([item(false, "recibido")]);

    expect(resumen).toEqual({
      totalObligatorios: 0,
      cargados: 0,
      listos: 0,
      porCorregir: 0,
      completos: true,
    });
    expect(porcentajeDocumentos(resumen)).toBe(0);
  });

  it("agrupa varios archivos por requisito: cargado con ≥1, listo solo si todos están listos", () => {
    const variosListos = resumenDocumentosPortal([
      itemMultiple(true, ["recibido", "validado"]),
    ]);

    expect(variosListos).toEqual({
      totalObligatorios: 1,
      cargados: 1,
      listos: 1,
      porCorregir: 0,
      completos: true,
    });

    const conCorreccion = resumenDocumentosPortal([
      itemMultiple(true, ["validado", "por_corregir"]),
    ]);

    expect(conCorreccion).toEqual({
      totalObligatorios: 1,
      cargados: 1,
      listos: 0,
      porCorregir: 1,
      completos: false,
    });

    const unoPendiente = resumenDocumentosPortal([
      itemMultiple(true, ["recibido", "pendiente"]),
    ]);

    expect(unoPendiente.cargados).toBe(1);
    expect(unoPendiente.listos).toBe(0);
    expect(unoPendiente.completos).toBe(false);
  });

  it("reconoce estados listos", () => {
    expect(esDocumentoListo("recibido")).toBe(true);
    expect(esDocumentoListo("validado")).toBe(true);
    expect(esDocumentoListo("por_corregir")).toBe(false);
    expect(esDocumentoListo("pendiente")).toBe(false);
    expect(esDocumentoListo(null)).toBe(false);
  });
});

describe("pistaDocumentoPortal", () => {
  it("devuelve pistas específicas para INE y escritura", () => {
    expect(pistaDocumentoPortal("ine_pasaporte")).toBe(
      "Sube un solo archivo (si son dos fotos de frente y vuelta, júntalas en un PDF o imagen).",
    );
    expect(pistaDocumentoPortal("escritura")).toBe(
      "Sube un solo archivo PDF con el documento completo (máx. 10 MB).",
    );
    expect(pistaDocumentoPortal("predial")).toBeNull();
  });
});

describe("validarArchivoDocumento", () => {
  it("rechaza archivos vacíos", () => {
    expect(
      validarArchivoDocumento({ name: "doc.pdf", type: "application/pdf", size: 0 }),
    ).toBe("El archivo está vacío.");
  });

  it("rechaza archivos mayores a 10 MB y acepta el límite exacto", () => {
    expect(
      validarArchivoDocumento({
        name: "doc.pdf",
        type: "application/pdf",
        size: MAX_DOCUMENTO_BYTES + 1,
      }),
    ).toBe("El archivo supera el límite de 10 MB.");

    expect(
      validarArchivoDocumento({
        name: "doc.pdf",
        type: "application/pdf",
        size: MAX_DOCUMENTO_BYTES,
      }),
    ).toBeNull();
  });

  it("acepta PDF, JPG, PNG y WEBP por MIME o extensión", () => {
    expect(
      validarArchivoDocumento({
        name: "foto",
        type: "image/jpeg",
        size: 1000,
      }),
    ).toBeNull();
    expect(
      validarArchivoDocumento({
        name: "FOTO.JPG",
        type: "application/octet-stream",
        size: 1000,
      }),
    ).toBeNull();
    expect(
      validarArchivoDocumento({
        name: "escaneo.jpeg",
        type: "",
        size: 1000,
      }),
    ).toBeNull();
    expect(
      validarArchivoDocumento({
        name: "imagen.webp",
        type: "image/webp",
        size: 1000,
      }),
    ).toBeNull();
    expect(
      validarArchivoDocumento({
        name: "documento.pdf",
        type: "",
        size: 1000,
      }),
    ).toBeNull();
  });

  it("rechaza formatos no permitidos con mensaje claro", () => {
    expect(
      validarArchivoDocumento({
        name: "contrato.docx",
        type: "application/msword",
        size: 1000,
      }),
    ).toBe("Formato no permitido. Usa PDF, JPG, PNG o WEBP.");
    expect(
      esTipoArchivoPermitido({ name: "notas.txt", type: "text/plain" }),
    ).toBe(false);
  });
});

describe("clasificarContenidoDocumento", () => {
  it("identifica PDF, imagen y otros", () => {
    expect(
      clasificarContenidoDocumento({
        mime: "application/pdf",
        nombreArchivo: "doc.pdf",
      }),
    ).toBe("pdf");
    expect(
      clasificarContenidoDocumento({
        mime: "application/octet-stream",
        nombreArchivo: "DOC.PDF",
      }),
    ).toBe("pdf");
    expect(
      clasificarContenidoDocumento({
        mime: "image/png",
        nombreArchivo: "foto.png",
      }),
    ).toBe("imagen");
    expect(
      clasificarContenidoDocumento({
        mime: "",
        nombreArchivo: "foto.webp",
      }),
    ).toBe("imagen");
    expect(
      clasificarContenidoDocumento({
        mime: "application/vnd.ms-excel",
        nombreArchivo: "datos.xls",
      }),
    ).toBe("otro");
  });
});

describe("cierre del portal", () => {
  const docsCompletos: ResumenDocumentosPortal = {
    totalObligatorios: 2,
    cargados: 2,
    listos: 2,
    porCorregir: 0,
    completos: true,
  };

  it("exige aviso, obligatorios completos, guardado sincronizado y documentos listos", () => {
    const base = {
      avisoAceptado: true,
      formulario: {
        obligatorios: evaluarObligatoriosCaptura({
          rol: "arrendador",
          tipo_persona: "fisica",
          nombre: "Ana",
          celular: "5512345678",
          correo: "ana@ejemplo.com",
          datos: DATOS_ARRENDADOR_COMPLETOS,
        }),
        sincronizado: true,
      },
      documentos: docsCompletos,
    };

    expect(expedientePortalCompleto(base)).toBe(true);
    expect(expedientePortalCompleto({ ...base, avisoAceptado: false })).toBe(
      false,
    );
    expect(
      expedientePortalCompleto({
        ...base,
        formulario: { ...base.formulario, sincronizado: false },
      }),
    ).toBe(false);
    expect(
      expedientePortalCompleto({
        ...base,
        formulario: {
          ...base.formulario,
          obligatorios: evaluarObligatoriosCaptura({
            rol: "arrendador",
            tipo_persona: "fisica",
            nombre: "",
            celular: "5512345678",
            correo: "ana@ejemplo.com",
            datos: DATOS_ARRENDADOR_COMPLETOS,
          }),
        },
      }),
    ).toBe(false);
    expect(
      expedientePortalCompleto({
        ...base,
        documentos: { ...docsCompletos, completos: false },
      }),
    ).toBe(false);
  });

  it("adapta el mensaje cuando el expediente ya está aprobado", () => {
    const abierto = mensajeExpedienteCompleto(false);
    expect(abierto).toBe(
      "Información completa. Tu expediente está listo para revisión por parte de Raíz y Forma; puedes editar o reemplazar archivos mientras no sea aprobado.",
    );

    const aprobado = mensajeExpedienteCompleto(true);
    expect(aprobado).toContain("Información completa.");
    expect(aprobado).toContain("ya está aprobado");
    expect(aprobado).toContain("no es posible editar ni reemplazar");
  });
});
