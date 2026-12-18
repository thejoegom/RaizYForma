import { describe, expect, it } from "vitest";
import { parseExpedienteFormData } from "@/lib/validations/expediente";
import {
  detectarDuplicadosActores,
  esErrorFuncionInexistente,
  esFechaISOValida,
  formatearMensajeDuplicado,
  formatearRangoRenta,
  mapearErroresZod,
  mapearPathAFieldName,
  parsearMontoRentaOpcional,
  sumarMeses,
} from "./expedientes-form";

describe("sumarMeses", () => {
  it("suma meses conservando el día cuando existe en el mes destino", () => {
    expect(sumarMeses("2026-12-15", 12)).toBe("2027-12-15");
    expect(sumarMeses("2026-01-31", 3)).toBe("2026-04-30");
    expect(sumarMeses("2026-01-15", "1")).toBe("2026-02-15");
  });

  it("ajusta al último día del mes en fin de mes y año bisiesto", () => {
    expect(sumarMeses("2024-01-31", 1)).toBe("2024-02-29");
    expect(sumarMeses("2025-01-31", 1)).toBe("2025-02-28");
    expect(sumarMeses("2024-02-29", 12)).toBe("2025-02-28");
    expect(sumarMeses("2024-01-31", 13)).toBe("2025-02-28");
    expect(sumarMeses("2024-03-31", 1)).toBe("2024-04-30");
  });

  it("devuelve vacío con fecha inválida o meses no enteros", () => {
    expect(sumarMeses("", 12)).toBe("");
    expect(sumarMeses("2024-02-30", 1)).toBe("");
    expect(sumarMeses("2026-01-15", "12.5")).toBe("");
    expect(sumarMeses("2026-01-15", "abc")).toBe("");
  });
});

describe("detección de duplicados entre actores", () => {
  it("normaliza correo y celular y marca a ambos actores involucrados", () => {
    const resultado = detectarDuplicadosActores([
      {
        key: "arrendador",
        etiqueta: "Arrendador",
        correo: " Ana@Correo.com ",
        celular: "55 1234 5678",
      },
      {
        key: "inquilino",
        etiqueta: "Inquilino",
        correo: "ana@correo.com",
        celular: "(55) 1234-5678",
      },
      {
        key: "fiador",
        etiqueta: "Fiador",
        correo: "otro@correo.com",
        celular: "",
      },
    ]);

    expect(resultado.arrendador).toEqual({
      correo: ["Inquilino"],
      celular: ["Inquilino"],
    });
    expect(resultado.inquilino).toEqual({
      correo: ["Arrendador"],
      celular: ["Arrendador"],
    });
    expect(resultado.fiador).toEqual({ correo: [], celular: [] });
  });

  it("nombra a todos los actores coincidentes", () => {
    const resultado = detectarDuplicadosActores([
      {
        key: "arrendador",
        etiqueta: "Arrendador",
        correo: "mismo@correo.com",
        celular: "",
      },
      {
        key: "inquilino",
        etiqueta: "Inquilino",
        correo: "MISMO@correo.com",
        celular: "",
      },
      {
        key: "fiador",
        etiqueta: "Fiador",
        correo: "mismo@correo.com",
        celular: "",
      },
    ]);

    expect(resultado.arrendador.correo).toEqual(["Inquilino", "Fiador"]);
    expect(formatearMensajeDuplicado("correo", resultado.arrendador.correo)).toBe(
      "Este correo ya se capturó en Inquilino y Fiador. Verifica que no estén cruzados los enlaces.",
    );
    expect(
      formatearMensajeDuplicado(
        "celular",
        resultado.arrendador.celular,
      ),
    ).toBeNull();
  });

  it("no marca vacíos como duplicados", () => {
    const resultado = detectarDuplicadosActores([
      { key: "a", etiqueta: "A", correo: "", celular: "  " },
      { key: "b", etiqueta: "B", correo: "", celular: "" },
    ]);

    expect(resultado.a).toEqual({ correo: [], celular: [] });
    expect(resultado.b).toEqual({ correo: [], celular: [] });
  });
});

describe("mapeo de errores Zod a nombres de campo", () => {
  it("convierte paths anidados y planos al nombre del input", () => {
    expect(mapearPathAFieldName(["arrendador", "nombre"])).toBe(
      "arrendador_nombre",
    );
    expect(mapearPathAFieldName(["fecha_terminacion"])).toBe(
      "fecha_terminacion",
    );

    expect(
      mapearErroresZod([
        {
          path: ["arrendador", "nombre"],
          message: "El nombre del actor es obligatorio.",
        },
        {
          path: ["fecha_terminacion"],
          message:
            "La fecha de terminación debe ser igual o posterior a la fecha de inicio.",
        },
        {
          path: ["fiador", "nombre"],
          message: "Primer error",
        },
        {
          path: ["fiador", "nombre"],
          message: "Segundo error",
        },
      ]),
    ).toEqual({
      arrendador_nombre: "El nombre del actor es obligatorio.",
      fecha_terminacion:
        "La fecha de terminación debe ser igual o posterior a la fecha de inicio.",
      fiador_nombre: "Primer error",
    });
  });

  it("mapea los issues reales de parseExpedienteFormData", () => {
    const formData = new FormData();
    formData.set("tipo_inmueble", "habitacional");
    formData.set("tipo_poliza", "basica");
    formData.set("duracion_meses", "12");
    formData.set("fecha_inicio", "2027-06-10");
    formData.set("fecha_terminacion", "2027-05-01");

    for (const key of ["arrendador", "inquilino", "fiador"]) {
      formData.set(`${key}_tipo_persona`, "fisica");
      formData.set(`${key}_nombre`, "");
      formData.set(`${key}_celular`, "");
      formData.set(`${key}_correo`, "correo-invalido");
    }

    const result = parseExpedienteFormData(formData);
    expect(result.success).toBe(false);
    if (!result.success) {
      const mapa = mapearErroresZod(result.error.issues);
      expect(mapa.arrendador_nombre).toBe(
        "El nombre del actor es obligatorio.",
      );
      expect(mapa.inquilino_correo).toBe(
        "El correo del actor no es válido.",
      );
      expect(mapa.arrendador_celular).toBe("El celular es obligatorio.");
      expect(mapa.inquilino_celular).toBe("El celular es obligatorio.");
      expect(mapa.fiador_celular).toBe("El celular es obligatorio.");
      expect(mapa.fecha_terminacion).toBe(
        "La fecha de terminación debe ser igual o posterior a la fecha de inicio.",
      );
    }
  });

  it("acepta el alta cuando los tres actores tienen celular", () => {
    const formData = new FormData();
    formData.set("tipo_inmueble", "habitacional");
    formData.set("tipo_poliza", "basica");
    formData.set("duracion_meses", "12");
    formData.set("monto_renta", "$10,000");

    for (const key of ["arrendador", "inquilino", "fiador"]) {
      formData.set(`${key}_tipo_persona`, "fisica");
      formData.set(`${key}_nombre`, `Actor ${key}`);
      formData.set(`${key}_celular`, "55 1234 5678");
      formData.set(`${key}_correo`, `${key}@example.com`);
    }

    const result = parseExpedienteFormData(formData);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.arrendador.celular).toBe("55 1234 5678");
      expect(result.data.inquilino.celular).toBe("55 1234 5678");
      expect(result.data.fiador.celular).toBe("55 1234 5678");
    }
  });
});

describe("formatearRangoRenta", () => {
  it("formatea intervalos (min, max] con montos en MXN", () => {
    expect(formatearRangoRenta(0, 7000)).toBe("De $0.00 a $7,000.00");
    expect(formatearRangoRenta(7000, 10000)).toBe(
      "Más de $7,000.00 y hasta $10,000.00",
    );
    expect(formatearRangoRenta(50000, null)).toBe("Más de $50,000.00");
  });

  it("devuelve null si no hay rango mínimo", () => {
    expect(formatearRangoRenta(null, 10000)).toBeNull();
    expect(formatearRangoRenta(undefined, undefined)).toBeNull();
  });
});

describe("utilidades de fecha, monto y errores de RPC", () => {
  it("valida fechas ISO reales", () => {
    expect(esFechaISOValida("2028-02-29")).toBe(true);
    expect(esFechaISOValida("2027-02-29")).toBe(false);
    expect(esFechaISOValida("2027-1-1")).toBe(false);
  });

  it("parsea montos con símbolo y comas", () => {
    expect(parsearMontoRentaOpcional("$10,000")).toBe(10000);
    expect(parsearMontoRentaOpcional("10,000.50")).toBe(10000.5);
    expect(parsearMontoRentaOpcional("")).toBeNull();
    expect(parsearMontoRentaOpcional("0")).toBeNull();
    expect(parsearMontoRentaOpcional("$0.00")).toBeNull();
  });

  it("detecta errores de función inexistente de PostgREST", () => {
    expect(esErrorFuncionInexistente({ code: "PGRST202" })).toBe(true);
    expect(
      esErrorFuncionInexistente({
        message:
          "Could not find the function public.cotizar_poliza in the schema cache",
      }),
    ).toBe(true);
    expect(
      esErrorFuncionInexistente({
        message: 'function public.cotizar_poliza does not exist',
      }),
    ).toBe(true);
    expect(
      esErrorFuncionInexistente({ code: "42501", message: "permission denied" }),
    ).toBe(false);
    expect(esErrorFuncionInexistente(null)).toBe(false);
  });
});
