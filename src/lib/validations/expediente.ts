import { z } from "zod";
import { limpiarMoneda } from "@/lib/moneda";

const actorSchema = z.object({
  tipo_persona: z.enum(["fisica", "moral"], {
    message: "Selecciona un tipo de persona válido.",
  }),
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre del actor es obligatorio.")
    .max(200, "El nombre es demasiado largo."),
  celular: z
    .string()
    .trim()
    .min(1, "El celular es obligatorio.")
    .max(30, "El celular es demasiado largo."),
  correo: z
    .string()
    .trim()
    .email("El correo del actor no es válido.")
    .max(200, "El correo es demasiado largo."),
});

export const crearExpedienteSchema = z
  .object({
    asesor_nombre: z.string().trim().max(200).optional(),
    asesor_celular: z.string().trim().max(30).optional(),
    asesor_correo: z
      .string()
      .trim()
      .email("El correo del asesor no es válido.")
      .max(200)
      .optional(),
    tipo_inmueble: z.enum(["habitacional", "comercial"], {
      message: "Selecciona un tipo de inmueble válido.",
    }),
    tipo_poliza: z.enum(["basica", "plus"], {
      message: "Selecciona un tipo de póliza válido.",
    }),
    duracion_meses: z
      .number({ message: "La duración es inválida." })
      .int("La duración debe ser un número entero.")
      .min(1, "La duración debe ser mayor a 0.")
      .max(240, "La duración máxima es de 240 meses."),
    fecha_inicio: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de inicio inválida.")
      .optional(),
    fecha_terminacion: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de terminación inválida.")
      .optional(),
    fecha_firma: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de firma inválida.")
      .optional(),
    periodo_gracia_dias: z
      .number({ message: "El periodo de gracia es inválido." })
      .int("El periodo de gracia debe ser un número entero.")
      .min(0, "El periodo de gracia no puede ser negativo.")
      .max(365, "El periodo de gracia máximo es de 365 días."),
    monto_renta: z
      .number({ message: "El monto de renta es inválido." })
      .positive("El monto de renta debe ser mayor a 0.")
      .max(9999999999, "El monto de renta es demasiado alto.")
      .optional(),
    notas: z
      .string()
      .trim()
      .max(2000, "Las notas son demasiado largas.")
      .optional(),
    arrendador: actorSchema,
    inquilino: actorSchema,
    fiador: actorSchema,
  })
  .superRefine((data, ctx) => {
    if (
      data.fecha_inicio &&
      data.fecha_terminacion &&
      data.fecha_terminacion < data.fecha_inicio
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fecha_terminacion"],
        message:
          "La fecha de terminación debe ser igual o posterior a la fecha de inicio.",
      });
    }
  });

export type CrearExpedienteInput = z.infer<typeof crearExpedienteSchema>;

export function parseExpedienteFormData(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value.trim() : "";
  };
  const optional = (key: string) => {
    const value = text(key);
    return value === "" ? undefined : value;
  };
  const optionalMoney = (key: string) => {
    const value = text(key);
    if (value === "") {
      return undefined;
    }
    const limpio = limpiarMoneda(value);
    return limpio === "" ? Number.NaN : Number(limpio);
  };

  const duracion = text("duracion_meses");
  const gracia = text("periodo_gracia_dias");

  const raw = {
    asesor_nombre: optional("asesor_nombre"),
    asesor_celular: optional("asesor_celular"),
    asesor_correo: optional("asesor_correo"),
    tipo_inmueble: text("tipo_inmueble"),
    tipo_poliza: text("tipo_poliza"),
    duracion_meses: duracion === "" ? Number.NaN : Number(duracion),
    fecha_inicio: optional("fecha_inicio"),
    fecha_terminacion: optional("fecha_terminacion"),
    fecha_firma: optional("fecha_firma"),
    periodo_gracia_dias: gracia === "" ? 0 : Number(gracia),
    monto_renta: optionalMoney("monto_renta"),
    notas: optional("notas"),
    arrendador: {
      tipo_persona: text("arrendador_tipo_persona"),
      nombre: text("arrendador_nombre"),
      celular: text("arrendador_celular"),
      correo: text("arrendador_correo"),
    },
    inquilino: {
      tipo_persona: text("inquilino_tipo_persona"),
      nombre: text("inquilino_nombre"),
      celular: text("inquilino_celular"),
      correo: text("inquilino_correo"),
    },
    fiador: {
      tipo_persona: text("fiador_tipo_persona"),
      nombre: text("fiador_nombre"),
      celular: text("fiador_celular"),
      correo: text("fiador_correo"),
    },
  };

  return crearExpedienteSchema.safeParse(raw);
}
