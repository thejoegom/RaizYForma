import { describe, expect, it } from "vitest";
import {
  aplicaDocumento,
  descripcionDocumentoVisible,
  type TipoDocumentoAplicable,
} from "./documentos";

const baseTipo: TipoDocumentoAplicable = {
  id: "t1",
  codigo: "ine_pasaporte",
  nombre: "INE o pasaporte",
  descripcion: null,
  roles_aplicables: ["arrendador", "inquilino", "fiador"],
  tipos_persona_aplicables: ["fisica"],
  obligatorio: true,
  requiere_extranjero: false,
  activo: true,
  orden: 10,
  condicion: null,
  permite_multiples: false,
};

describe("aplicaDocumento", () => {
  it("aplica a un inquilino persona física", () => {
    expect(
      aplicaDocumento(baseTipo, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
      }),
    ).toBe(true);
  });

  it("no aplica a persona moral si solo es para física", () => {
    expect(
      aplicaDocumento(baseTipo, {
        rol: "inquilino",
        tipo_persona: "moral",
        extranjero: false,
      }),
    ).toBe(false);
  });

  it("no aplica a un rol fuera de roles_aplicables", () => {
    expect(
      aplicaDocumento(
        { ...baseTipo, roles_aplicables: ["fiador"] },
        { rol: "arrendador", tipo_persona: "fisica", extranjero: false },
      ),
    ).toBe(false);
  });

  it("solo aplica la forma migratoria a extranjeros", () => {
    const formaMigratoria: TipoDocumentoAplicable = {
      ...baseTipo,
      codigo: "forma_migratoria",
      requiere_extranjero: true,
    };

    expect(
      aplicaDocumento(formaMigratoria, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
      }),
    ).toBe(false);

    expect(
      aplicaDocumento(formaMigratoria, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: true,
      }),
    ).toBe(true);
  });

  it("no aplica si el catálogo está inactivo", () => {
    expect(
      aplicaDocumento(
        { ...baseTipo, activo: false },
        { rol: "arrendador", tipo_persona: "fisica", extranjero: false },
      ),
    ).toBe(false);
  });

  it("excluye INE para extranjeros cuando la condición es no_extranjero", () => {
    const ine: TipoDocumentoAplicable = {
      ...baseTipo,
      condicion: "no_extranjero",
    };

    expect(
      aplicaDocumento(ine, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
      }),
    ).toBe(true);
    expect(
      aplicaDocumento(ine, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: true,
      }),
    ).toBe(false);
  });

  it("aplica la CSF actualizada solo a inquilinos independientes", () => {
    const csf: TipoDocumentoAplicable = {
      ...baseTipo,
      codigo: "constancia_situacion_fiscal_independiente",
      roles_aplicables: ["inquilino"],
      condicion: "ocupacion_independiente",
    };

    expect(
      aplicaDocumento(csf, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
        datos: { ocupacion: "independiente" },
      }),
    ).toBe(true);
    expect(
      aplicaDocumento(csf, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
        datos: { ocupacion: "empleado" },
      }),
    ).toBe(false);
    expect(
      aplicaDocumento(csf, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
      }),
    ).toBe(false);
  });

  it("condiciona predial y escritura de fiador a garantía con propiedad", () => {
    const predial: TipoDocumentoAplicable = {
      ...baseTipo,
      codigo: "predial",
      roles_aplicables: ["arrendador", "fiador"],
      tipos_persona_aplicables: ["fisica", "moral"],
      condicion: "fiador_propiedad",
    };

    expect(
      aplicaDocumento(predial, {
        rol: "arrendador",
        tipo_persona: "fisica",
        extranjero: false,
        datos: {},
      }),
    ).toBe(true);
    expect(
      aplicaDocumento(predial, {
        rol: "fiador",
        tipo_persona: "fisica",
        extranjero: false,
        datos: { garantia_tipo: "propiedad" },
      }),
    ).toBe(true);
    expect(
      aplicaDocumento(predial, {
        rol: "fiador",
        tipo_persona: "fisica",
        extranjero: false,
        datos: { garantia_tipo: "ingresos" },
      }),
    ).toBe(false);
  });

  it("condiciona comprobante de ingresos de fiador a garantía con ingresos", () => {
    const comprobante: TipoDocumentoAplicable = {
      ...baseTipo,
      codigo: "comprobante_ingresos",
      roles_aplicables: ["inquilino", "fiador"],
      condicion: "fiador_ingresos",
      permite_multiples: true,
    };

    expect(
      aplicaDocumento(comprobante, {
        rol: "inquilino",
        tipo_persona: "fisica",
        extranjero: false,
        datos: {},
      }),
    ).toBe(true);
    expect(
      aplicaDocumento(comprobante, {
        rol: "fiador",
        tipo_persona: "fisica",
        extranjero: false,
        datos: { garantia_tipo: "ingresos" },
      }),
    ).toBe(true);
    expect(
      aplicaDocumento(comprobante, {
        rol: "fiador",
        tipo_persona: "fisica",
        extranjero: false,
        datos: { garantia_tipo: "propiedad" },
      }),
    ).toBe(false);
  });
});

describe("descripcionDocumentoVisible", () => {
  const comprobante =
    "Sube un solo archivo con todos los recibos de nómina y estados de cuenta que comprueben los ingresos de los últimos 3 meses. Para fiador puede sustituirse por propiedad en garantía (pendiente de confirmar).";

  it("quita la nota interna de desarrollo", () => {
    expect(
      descripcionDocumentoVisible(
        "Alternativa al comprobante de ingresos para fiador (pendiente de confirmar).",
        "fiador",
      ),
    ).toBe("Alternativa al comprobante de ingresos para fiador.");

    expect(descripcionDocumentoVisible(comprobante, "fiador")).toBe(
      "Sube un solo archivo con todos los recibos de nómina y estados de cuenta que comprueben los ingresos de los últimos 3 meses. Para fiador puede sustituirse por propiedad en garantía.",
    );
  });

  it("oculta la nota de fiador a roles distintos de fiador", () => {
    expect(descripcionDocumentoVisible(comprobante, "inquilino")).toBe(
      "Sube un solo archivo con todos los recibos de nómina y estados de cuenta que comprueben los ingresos de los últimos 3 meses.",
    );
    expect(descripcionDocumentoVisible(comprobante, "arrendador")).not.toContain(
      "fiador",
    );
    expect(descripcionDocumentoVisible(comprobante, "inquilino")).not.toContain(
      "pendiente de confirmar",
    );
  });

  it("devuelve null con descripciones vacías", () => {
    expect(descripcionDocumentoVisible(null)).toBeNull();
    expect(descripcionDocumentoVisible("")).toBeNull();
  });
});
