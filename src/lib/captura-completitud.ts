export type ActorCompletitudDatos = {
  rol: string;
  tipo_persona: string;
  datos?: unknown;
};

export type ResultadoCompletitudDatos = {
  completos: boolean;
  total: number;
  llenos: number;
  faltantes: string[];
};

function esObjetoDatos(datos: unknown): datos is Record<string, unknown> {
  return Boolean(datos && typeof datos === "object" && !Array.isArray(datos));
}

function valorTexto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function campoLleno(datos: Record<string, unknown>, key: string): boolean {
  return valorTexto(datos[key]).length > 0;
}

function camposRequeridosDatos(
  actor: Pick<ActorCompletitudDatos, "rol" | "tipo_persona">,
  datos: Record<string, unknown>,
): string[] {
  const estadoCivil = valorTexto(datos.estado_civil);
  const requiereConyuge = estadoCivil !== "" && estadoCivil !== "soltero";

  if (actor.rol === "arrendador") {
    const campos = [
      "rfc",
      "direccion_actual",
      "estado_civil",
      "cuenta_clabe",
      "cuenta_banco",
      "cuenta_titular",
      "inmueble_direccion",
      "mantenimiento_incluido",
      "servicios_pagados_por",
      "estacionamientos",
      "mascotas",
    ];

    if (actor.tipo_persona === "moral") {
      campos.push("representante_legal");
    }
    if (requiereConyuge) {
      campos.push("conyuge_nombre", "conyuge_telefono");
    }
    if (valorTexto(datos.mantenimiento_incluido) === "adicional") {
      campos.push("mantenimiento_monto");
    }

    return campos;
  }

  if (actor.tipo_persona === "fisica") {
    const esFiador = actor.rol === "fiador";
    const garantiaTipo = valorTexto(datos.garantia_tipo);
    const campos = [
      "rfc",
      "tipo_ocupacion",
      "direccion_actual",
      "tiempo_viviendo",
      "tiempo_viviendo_inicio",
      "estado_civil",
    ];

    if (!esFiador) {
      campos.push("motivo_cambio", "personas_ocuparan", "mascotas");
    }
    if (requiereConyuge) {
      campos.push("conyuge_nombre", "conyuge_telefono");
    }
    if (esFiador) {
      campos.push("garantia_tipo");
      if (garantiaTipo === "propiedad") {
        campos.push("propiedad_garantia_direccion");
      }
    }
    if (!esFiador || garantiaTipo === "ingresos") {
      campos.push(
        "ocupacion",
        "lugar_trabajo",
        "direccion_empresa",
        "cargo",
        "antiguedad",
        "antiguedad_inicio",
        "ingresos_mensuales",
        "otros_ingresos",
        "jefe_inmediato_nombre",
        "jefe_inmediato_telefono",
      );
    }

    return campos;
  }

  return [
    "rfc",
    "representante_legal",
    "direccion_csf",
    "utilidad_inmueble",
  ];
}

export function evaluarCompletitudDatos(
  actor: ActorCompletitudDatos,
): ResultadoCompletitudDatos {
  const datos = esObjetoDatos(actor.datos) ? actor.datos : {};
  const campos = camposRequeridosDatos(actor, datos);
  const faltantes: string[] = [];

  for (const key of campos) {
    if (!campoLleno(datos, key)) {
      faltantes.push(key);
    }
  }

  let total = campos.length;

  if (actor.rol !== "arrendador" && actor.tipo_persona === "fisica") {
    const referencias = Array.isArray(datos.referencias)
      ? datos.referencias
      : [];

    for (let indice = 0; indice < 3; indice += 1) {
      const referencia = referencias[indice];

      for (const key of ["nombre", "telefono", "relacion"]) {
        total += 1;

        if (!esObjetoDatos(referencia) || !campoLleno(referencia, key)) {
          faltantes.push(`referencias.${indice}.${key}`);
        }
      }
    }
  }

  return {
    completos: faltantes.length === 0,
    total,
    llenos: total - faltantes.length,
    faltantes,
  };
}
