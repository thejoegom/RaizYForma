
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "actores": {
                  Row: {
                    "aviso_privacidad_aceptado_at": string | null,"aviso_privacidad_version": string | null,"celular": string | null,"correo": string | null,"created_at": string,"datos": NonNullable<Json>,"expediente_id": string,"extranjero": boolean,"id": string,"nombre": string,"rol": Database["public"]['Enums']["rol_actor"],"tipo_persona": Database["public"]['Enums']["tipo_persona"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aviso_privacidad_aceptado_at"?: string | null,"aviso_privacidad_version"?: string | null,"celular"?: string | null,"correo"?: string | null,"created_at"?: string,"datos"?: NonNullable<Json>,"expediente_id": string,"extranjero"?: boolean,"id"?: string,"nombre": string,"rol": Database["public"]['Enums']["rol_actor"],"tipo_persona": Database["public"]['Enums']["tipo_persona"],"updated_at"?: string
                  }
                  Update: {
                    "aviso_privacidad_aceptado_at"?: string | null,"aviso_privacidad_version"?: string | null,"celular"?: string | null,"correo"?: string | null,"created_at"?: string,"datos"?: NonNullable<Json>,"expediente_id"?: string,"extranjero"?: boolean,"id"?: string,"nombre"?: string,"rol"?: Database["public"]['Enums']["rol_actor"],"tipo_persona"?: Database["public"]['Enums']["tipo_persona"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "actores_expediente_id_fkey"
      columns: ["expediente_id"]
isOneToOne: false
      referencedRelation: "expedientes"
      referencedColumns: ["id"]
    }
                  ]
                },"asesores": {
                  Row: {
                    "activo": boolean,"celular": string | null,"correo": string | null,"created_at": string,"id": string,"nombre": string,"notas": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"celular"?: string | null,"correo"?: string | null,"created_at"?: string,"id"?: string,"nombre": string,"notas"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "activo"?: boolean,"celular"?: string | null,"correo"?: string | null,"created_at"?: string,"id"?: string,"nombre"?: string,"notas"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"auditoria": {
                  Row: {
                    "accion": string,"actor_id": string | null,"actor_tipo": Database["public"]['Enums']["tipo_actor_auditoria"],"created_at": string,"entidad": string,"entidad_id": string | null,"id": string,"ip": unknown,"metadata": NonNullable<Json>,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"actor_id"?: string | null,"actor_tipo"?: Database["public"]['Enums']["tipo_actor_auditoria"],"created_at"?: string,"entidad": string,"entidad_id"?: string | null,"id"?: string,"ip"?: unknown,"metadata"?: NonNullable<Json>,"user_agent"?: string | null
                  }
                  Update: {
                    "accion"?: string,"actor_id"?: string | null,"actor_tipo"?: Database["public"]['Enums']["tipo_actor_auditoria"],"created_at"?: string,"entidad"?: string,"entidad_id"?: string | null,"id"?: string,"ip"?: unknown,"metadata"?: NonNullable<Json>,"user_agent"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"documentos": {
                  Row: {
                    "actor_id": string,"archivo_path": string,"created_at": string,"estado": Database["public"]['Enums']["estado_documento"],"hash": string | null,"id": string,"mime": string,"nombre_archivo": string | null,"nota_revision": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"tamano_bytes": number,"tipo_documento_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"archivo_path": string,"created_at"?: string,"estado"?: Database["public"]['Enums']["estado_documento"],"hash"?: string | null,"id"?: string,"mime": string,"nombre_archivo"?: string | null,"nota_revision"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"tamano_bytes": number,"tipo_documento_id": string,"updated_at"?: string
                  }
                  Update: {
                    "actor_id"?: string,"archivo_path"?: string,"created_at"?: string,"estado"?: Database["public"]['Enums']["estado_documento"],"hash"?: string | null,"id"?: string,"mime"?: string,"nombre_archivo"?: string | null,"nota_revision"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"tamano_bytes"?: number,"tipo_documento_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documentos_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "actores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documentos_tipo_documento_id_fkey"
      columns: ["tipo_documento_id"]
isOneToOne: false
      referencedRelation: "tipos_documento"
      referencedColumns: ["id"]
    }
                  ]
                },"enlaces_captura": {
                  Row: {
                    "actor_id": string,"canal": Database["public"]['Enums']["canal_envio"],"created_at": string,"expira_at": string,"id": string,"last_used_at": string | null,"revoked_at": string | null,"sent_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"canal"?: Database["public"]['Enums']["canal_envio"],"created_at"?: string,"expira_at": string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"sent_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "actor_id"?: string,"canal"?: Database["public"]['Enums']["canal_envio"],"created_at"?: string,"expira_at"?: string,"id"?: string,"last_used_at"?: string | null,"revoked_at"?: string | null,"sent_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "enlaces_captura_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "actores"
      referencedColumns: ["id"]
    }
                  ]
                },"expedientes": {
                  Row: {
                    "asesor_id": string | null,"created_at": string,"created_by": string | null,"duracion_meses": number,"estatus": Database["public"]['Enums']["estatus_expediente"],"fecha_firma": string | null,"fecha_inicio": string | null,"fecha_terminacion": string | null,"folio": string,"id": string,"monto_poliza": number | null,"monto_renta": number | null,"notas": string | null,"periodo_gracia_dias": number,"tipo_inmueble": Database["public"]['Enums']["tipo_inmueble"],"tipo_poliza": Database["public"]['Enums']["tipo_poliza"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "asesor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"duracion_meses": number,"estatus"?: Database["public"]['Enums']["estatus_expediente"],"fecha_firma"?: string | null,"fecha_inicio"?: string | null,"fecha_terminacion"?: string | null,"folio"?: string,"id"?: string,"monto_poliza"?: number | null,"monto_renta"?: number | null,"notas"?: string | null,"periodo_gracia_dias"?: number,"tipo_inmueble": Database["public"]['Enums']["tipo_inmueble"],"tipo_poliza": Database["public"]['Enums']["tipo_poliza"],"updated_at"?: string
                  }
                  Update: {
                    "asesor_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"duracion_meses"?: number,"estatus"?: Database["public"]['Enums']["estatus_expediente"],"fecha_firma"?: string | null,"fecha_inicio"?: string | null,"fecha_terminacion"?: string | null,"folio"?: string,"id"?: string,"monto_poliza"?: number | null,"monto_renta"?: number | null,"notas"?: string | null,"periodo_gracia_dias"?: number,"tipo_inmueble"?: Database["public"]['Enums']["tipo_inmueble"],"tipo_poliza"?: Database["public"]['Enums']["tipo_poliza"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expedientes_asesor_id_fkey"
      columns: ["asesor_id"]
isOneToOne: false
      referencedRelation: "asesores"
      referencedColumns: ["id"]
    }
                  ]
                },"historial_estatus": {
                  Row: {
                    "created_at": string,"estatus_anterior": Database["public"]['Enums']["estatus_expediente"] | null,"estatus_nuevo": Database["public"]['Enums']["estatus_expediente"],"expediente_id": string,"id": string,"nota": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"estatus_anterior"?: Database["public"]['Enums']["estatus_expediente"] | null,"estatus_nuevo": Database["public"]['Enums']["estatus_expediente"],"expediente_id": string,"id"?: string,"nota"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"estatus_anterior"?: Database["public"]['Enums']["estatus_expediente"] | null,"estatus_nuevo"?: Database["public"]['Enums']["estatus_expediente"],"expediente_id"?: string,"id"?: string,"nota"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "historial_estatus_expediente_id_fkey"
      columns: ["expediente_id"]
isOneToOne: false
      referencedRelation: "expedientes"
      referencedColumns: ["id"]
    }
                  ]
                },"notificaciones": {
                  Row: {
                    "actor_id": string | null,"canal": Database["public"]['Enums']["canal_envio"],"created_at": string,"destinatario": string,"error": string | null,"estado": Database["public"]['Enums']["estado_notificacion"],"id": string,"plantilla": string | null,"provider_message_id": string | null,"sent_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"canal": Database["public"]['Enums']["canal_envio"],"created_at"?: string,"destinatario": string,"error"?: string | null,"estado"?: Database["public"]['Enums']["estado_notificacion"],"id"?: string,"plantilla"?: string | null,"provider_message_id"?: string | null,"sent_at"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"canal"?: Database["public"]['Enums']["canal_envio"],"created_at"?: string,"destinatario"?: string,"error"?: string | null,"estado"?: Database["public"]['Enums']["estado_notificacion"],"id"?: string,"plantilla"?: string | null,"provider_message_id"?: string | null,"sent_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notificaciones_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "actores"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "activo": boolean,"correo": string,"created_at": string,"id": string,"nombre": string,"rol": Database["public"]['Enums']["rol_personal"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"correo": string,"created_at"?: string,"id"?: string,"nombre": string,"rol"?: Database["public"]['Enums']["rol_personal"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "activo"?: boolean,"correo"?: string,"created_at"?: string,"id"?: string,"nombre"?: string,"rol"?: Database["public"]['Enums']["rol_personal"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tabulador_poliza": {
                  Row: {
                    "created_at": string,"id": string,"monto_poliza": number,"rango_renta_max": number | null,"rango_renta_min": number,"tipo_inmueble": Database["public"]['Enums']["tipo_inmueble"],"tipo_poliza": Database["public"]['Enums']["tipo_poliza"],"updated_at": string,"vigente_desde": string,"vigente_hasta": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"monto_poliza": number,"rango_renta_max"?: number | null,"rango_renta_min": number,"tipo_inmueble": Database["public"]['Enums']["tipo_inmueble"],"tipo_poliza": Database["public"]['Enums']["tipo_poliza"],"updated_at"?: string,"vigente_desde": string,"vigente_hasta"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"monto_poliza"?: number,"rango_renta_max"?: number | null,"rango_renta_min"?: number,"tipo_inmueble"?: Database["public"]['Enums']["tipo_inmueble"],"tipo_poliza"?: Database["public"]['Enums']["tipo_poliza"],"updated_at"?: string,"vigente_desde"?: string,"vigente_hasta"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"tipos_documento": {
                  Row: {
                    "activo": boolean,"codigo": string,"condicion": string | null,"created_at": string,"descripcion": string | null,"id": string,"nombre": string,"obligatorio": boolean,"orden": number,"permite_multiples": boolean,"requiere_extranjero": boolean,"roles_aplicables": (Database["public"]['Enums']["rol_actor"])[],"tipos_persona_aplicables": (Database["public"]['Enums']["tipo_persona"])[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"codigo": string,"condicion"?: string | null,"created_at"?: string,"descripcion"?: string | null,"id"?: string,"nombre": string,"obligatorio"?: boolean,"orden"?: number,"permite_multiples"?: boolean,"requiere_extranjero"?: boolean,"roles_aplicables": (Database["public"]['Enums']["rol_actor"])[],"tipos_persona_aplicables"?: (Database["public"]['Enums']["tipo_persona"])[],"updated_at"?: string
                  }
                  Update: {
                    "activo"?: boolean,"codigo"?: string,"condicion"?: string | null,"created_at"?: string,"descripcion"?: string | null,"id"?: string,"nombre"?: string,"obligatorio"?: boolean,"orden"?: number,"permite_multiples"?: boolean,"requiere_extranjero"?: boolean,"roles_aplicables"?: (Database["public"]['Enums']["rol_actor"])[],"tipos_persona_aplicables"?: (Database["public"]['Enums']["tipo_persona"])[],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "ahora":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"calcular_monto_poliza":
{ Args: { "p_fecha"?: string,"p_monto_renta": number,"p_tipo_inmueble": Database["public"]['Enums']["tipo_inmueble"],"p_tipo_poliza": Database["public"]['Enums']["tipo_poliza"] }; Returns: number
                           },
"cotizar_poliza":
{ Args: { "p_fecha"?: string,"p_monto_renta": number,"p_tipo_inmueble": Database["public"]['Enums']["tipo_inmueble"],"p_tipo_poliza": Database["public"]['Enums']["tipo_poliza"] }; Returns: {
              "monto_poliza": number,"rango_renta_max": number | null,"rango_renta_min": number,"vigente_desde": string,"vigente_hasta": string | null
            }[]
                           },
"cambiar_estatus_expediente":
{ Args: { "p_expediente_id": string,"p_nota"?: string,"p_nuevo_estatus": string }; Returns: string
                           },
"crear_expediente_completo":
{ Args: { "p_actores": Json,"p_asesor_id": string,"p_duracion_meses": number,"p_fecha_firma": string,"p_fecha_inicio": string,"p_fecha_terminacion": string,"p_monto_renta": number,"p_notas": string,"p_periodo_gracia_dias": number,"p_tipo_inmueble": string,"p_tipo_poliza": string }; Returns: {
              "expediente_id": string,"folio": string
            }[]
                           },
"expediente_esta_completo":
{ Args: { "p_expediente_id": string }; Returns: boolean
                           },
"generar_folio_expediente":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"recalcular_estatus_expediente":
{ Args: { "p_expediente_id": string }; Returns: string
                           }
          }
          Enums: {
            "canal_envio": "correo"|"whatsapp","estado_documento": "pendiente"|"recibido"|"por_corregir"|"validado","estado_notificacion": "pendiente"|"enviada"|"fallida","estatus_expediente": "recibiendo_informacion"|"en_revision"|"completo_por_aprobar"|"listo_para_investigacion"|"en_investigacion"|"aprobado"|"observado","rol_actor": "arrendador"|"inquilino"|"fiador","rol_personal": "admin"|"operador","tipo_actor_auditoria": "personal"|"actor"|"sistema"|"anonimo","tipo_inmueble": "habitacional"|"comercial","tipo_persona": "fisica"|"moral","tipo_poliza": "basica"|"plus"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "canal_envio": ["correo", "whatsapp"],"estado_documento": ["pendiente", "recibido", "por_corregir", "validado"],"estado_notificacion": ["pendiente", "enviada", "fallida"],"estatus_expediente": ["recibiendo_informacion", "en_revision", "completo_por_aprobar", "listo_para_investigacion", "en_investigacion", "aprobado", "observado"],"rol_actor": ["arrendador", "inquilino", "fiador"],"rol_personal": ["admin", "operador"],"tipo_actor_auditoria": ["personal", "actor", "sistema", "anonimo"],"tipo_inmueble": ["habitacional", "comercial"],"tipo_persona": ["fisica", "moral"],"tipo_poliza": ["basica", "plus"]
          }
        }
} as const
