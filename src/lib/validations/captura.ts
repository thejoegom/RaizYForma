import { z } from "zod";

export type RolCaptura = "arrendador" | "inquilino" | "fiador";
export type TipoPersonaCaptura = "fisica" | "moral";

const texto = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, "El texto es demasiado largo.")
    .default("");

const fechaOpcional = z
  .string()
  .trim()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, "Fecha inválida.")
  .default("");

const estadoCivilSchema = z
  .enum(["", "soltero", "casado", "divorciado", "viudo", "union_libre"], {
    message: "Selecciona un estado civil válido.",
  })
  .default("");

const extranjeroSchema = z.boolean().optional().default(false);

const capturaBaseSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio.")
    .max(200, "El nombre es demasiado largo."),
  celular: z
    .string()
    .trim()
    .min(1, "El celular es obligatorio.")
    .max(30, "El celular es demasiado largo."),
  correo: z
    .string()
    .trim()
    .email("El correo electrónico no es válido.")
    .max(200, "El correo es demasiado largo."),
  extranjero: extranjeroSchema,
});

const datosArrendadorSchema = z.object({
  rfc: texto(20),
  representante_legal: texto(200),
  direccion_actual: texto(500),
  estado_civil: estadoCivilSchema,
  conyuge_nombre: texto(200),
  conyuge_telefono: texto(30),
  cuenta_clabe: z
    .string()
    .trim()
    .regex(/^\d*$/, "La CLABE debe contener solo números.")
    .max(18, "La CLABE debe tener 18 dígitos.")
    .default(""),
  cuenta_banco: texto(100),
  cuenta_titular: texto(200),
  inmueble_direccion: texto(500),
  mantenimiento_monto: texto(50),
  mantenimiento_incluido: z
    .enum(["", "incluido", "adicional"], {
      message: "Selecciona una opción válida.",
    })
    .default(""),
  servicios_pagados_por: z
    .enum(["", "inquilino", "renta"], {
      message: "Selecciona una opción válida.",
    })
    .default(""),
  estacionamientos: texto(100),
  mascotas: texto(500),
});

const inmuebleSchema = z.object({
  tipo_inmueble: z.enum(["habitacional", "comercial"], {
    message: "Selecciona un tipo de inmueble válido.",
  }),
  monto_renta: z
    .number({ message: "El monto de renta es inválido." })
    .positive("El monto de renta debe ser mayor a 0.")
    .max(9999999999, "El monto de renta es demasiado alto.")
    .nullable()
    .default(null),
});

const referenciaSchema = z.object({
  nombre: texto(200),
  telefono: texto(30),
  relacion: texto(100),
});

const datosPersonaFisicaSchemaBase = z.object({
  rfc: texto(20),
  direccion_actual: texto(500),
  tipo_ocupacion: z
    .enum(["", "casa_familiar", "rentada"], {
      message: "Selecciona una opción válida.",
    })
    .default(""),
  tiempo_viviendo: texto(100),
  tiempo_viviendo_inicio: fechaOpcional,
  tiempo_viviendo_fin: fechaOpcional,
  motivo_cambio: texto(300),
  estado_civil: estadoCivilSchema,
  conyuge_nombre: texto(200),
  conyuge_telefono: texto(30),
  personas_ocuparan: z
    .string()
    .trim()
    .regex(/^\d*$/, "Debe ser un número entero.")
    .max(4, "El número es demasiado largo.")
    .default(""),
  mascotas: texto(500),
  ocupacion: z
    .enum(["", "empleado", "independiente"], {
      message: "Selecciona una opción válida.",
    })
    .default(""),
  lugar_trabajo: texto(200),
  direccion_empresa: texto(500),
  cargo: texto(200),
  antiguedad: texto(100),
  antiguedad_inicio: fechaOpcional,
  antiguedad_fin: fechaOpcional,
  ingresos_mensuales: texto(100),
  otros_ingresos: texto(300),
  jefe_inmediato_nombre: texto(200),
  jefe_inmediato_telefono: texto(30),
  garantia_tipo: z
    .enum(["", "propiedad", "ingresos"], {
      message: "Selecciona un tipo de garantía válido.",
    })
    .default(""),
  propiedad_garantia_direccion: texto(500),
  referencias: z.array(referenciaSchema).length(3),
});

function validarFechasPersonaFisica(
  data: {
    tiempo_viviendo_inicio: string;
    tiempo_viviendo_fin: string;
    antiguedad_inicio: string;
    antiguedad_fin: string;
  },
  ctx: z.RefinementCtx,
) {
  if (
    data.tiempo_viviendo_inicio &&
    data.tiempo_viviendo_fin &&
    data.tiempo_viviendo_fin < data.tiempo_viviendo_inicio
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["tiempo_viviendo_fin"],
      message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
    });
  }

  if (
    data.antiguedad_inicio &&
    data.antiguedad_fin &&
    data.antiguedad_fin < data.antiguedad_inicio
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["antiguedad_fin"],
      message: "La fecha de fin no puede ser anterior a la fecha de inicio.",
    });
  }
}

const datosPersonaFisicaSchema = datosPersonaFisicaSchemaBase.superRefine(
  validarFechasPersonaFisica,
);

const datosFiadorPersonaFisicaSchema =
  datosPersonaFisicaSchemaBase.superRefine((data, ctx) => {
    if (!data.garantia_tipo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["garantia_tipo"],
        message: "Selecciona el tipo de garantía del fiador.",
      });
      return;
    }

    validarFechasPersonaFisica(data, ctx);

    if (
      data.garantia_tipo === "propiedad" &&
      !data.propiedad_garantia_direccion.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["propiedad_garantia_direccion"],
        message: "La dirección de la propiedad en garantía es obligatoria.",
      });
    }
  });

const datosPersonaMoralSchema = z.object({
  rfc: texto(20),
  direccion_csf: texto(500),
  representante_legal: texto(200),
  utilidad_inmueble: texto(500),
});

export const capturaArrendadorSchema = capturaBaseSchema.extend({
  datos: datosArrendadorSchema,
  inmueble: inmuebleSchema,
});

export const capturaPersonaFisicaSchema = capturaBaseSchema.extend({
  datos: datosPersonaFisicaSchema,
});

const capturaFiadorPersonaFisicaSchema = capturaBaseSchema.extend({
  datos: datosFiadorPersonaFisicaSchema,
});

export const capturaPersonaMoralSchema = capturaBaseSchema.extend({
  datos: datosPersonaMoralSchema,
});

export type CapturaPayloadInput = {
  nombre: string;
  celular: string;
  correo: string;
  extranjero?: boolean;
  datos: Record<string, unknown>;
  inmueble?: {
    tipo_inmueble: string;
    monto_renta: number | null;
  };
};

export type ParsedCaptura =
  | { tipo: "arrendador"; data: z.infer<typeof capturaArrendadorSchema> }
  | { tipo: "fisica"; data: z.infer<typeof capturaPersonaFisicaSchema> }
  | { tipo: "moral"; data: z.infer<typeof capturaPersonaMoralSchema> };

export type ValidacionCaptura =
  | { ok: true; parsed: ParsedCaptura }
  | { ok: false; error: string };

export function validarCaptura(
  rol: RolCaptura,
  tipoPersona: TipoPersonaCaptura,
  payload: unknown,
): ValidacionCaptura {
  if (rol === "arrendador") {
    const result = capturaArrendadorSchema.safeParse(payload);
    if (!result.success) {
      return {
        ok: false,
        error: result.error.issues[0]?.message ?? "Revisa los datos.",
      };
    }
    return { ok: true, parsed: { tipo: "arrendador", data: result.data } };
  }

  if (tipoPersona === "fisica") {
    const schema =
      rol === "fiador"
        ? capturaFiadorPersonaFisicaSchema
        : capturaPersonaFisicaSchema;
    const result = schema.safeParse(payload);
    if (!result.success) {
      return {
        ok: false,
        error: result.error.issues[0]?.message ?? "Revisa los datos.",
      };
    }
    return { ok: true, parsed: { tipo: "fisica", data: result.data } };
  }

  const result = capturaPersonaMoralSchema.safeParse(payload);
  if (!result.success) {
    return {
      ok: false,
      error: result.error.issues[0]?.message ?? "Revisa los datos.",
    };
  }
  return { ok: true, parsed: { tipo: "moral", data: result.data } };
}
