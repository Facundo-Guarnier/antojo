export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  antojo: {
    Tables: {
      alimentos: {
        Row: {
          archivado_en: string | null
          calcio_mg: number | null
          carbohidratos_g: number | null
          created_at: string
          dueno: string | null
          estado: string
          fibra_g: number | null
          grasas_g: number | null
          hierro_mg: number | null
          id: string
          kcal: number | null
          nombre: string
          origen: string
          origen_codigo: string | null
          proteinas_g: number | null
          revision: string
          sinonimos: string[]
          sodio_mg: number | null
          updated_at: string
        }
        Insert: {
          archivado_en?: string | null
          calcio_mg?: number | null
          carbohidratos_g?: number | null
          created_at?: string
          dueno?: string | null
          estado: string
          fibra_g?: number | null
          grasas_g?: number | null
          hierro_mg?: number | null
          id?: string
          kcal?: number | null
          nombre: string
          origen?: string
          origen_codigo?: string | null
          proteinas_g?: number | null
          revision?: string
          sinonimos?: string[]
          sodio_mg?: number | null
          updated_at?: string
        }
        Update: {
          archivado_en?: string | null
          calcio_mg?: number | null
          carbohidratos_g?: number | null
          created_at?: string
          dueno?: string | null
          estado?: string
          fibra_g?: number | null
          grasas_g?: number | null
          hierro_mg?: number | null
          id?: string
          kcal?: number | null
          nombre?: string
          origen?: string
          origen_codigo?: string | null
          proteinas_g?: number | null
          revision?: string
          sinonimos?: string[]
          sodio_mg?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      claves_ia: {
        Row: {
          cifrada: string
          created_at: string
          dueno: string
          pista: string
          proveedor: string
          updated_at: string
        }
        Insert: {
          cifrada: string
          created_at?: string
          dueno?: string
          pista: string
          proveedor: string
          updated_at?: string
        }
        Update: {
          cifrada?: string
          created_at?: string
          dueno?: string
          pista?: string
          proveedor?: string
          updated_at?: string
        }
        Relationships: []
      }
      comidas: {
        Row: {
          archivada_en: string | null
          created_at: string
          dueno: string
          favorita: boolean
          id: string
          momento: string | null
          nombre: string
          updated_at: string
        }
        Insert: {
          archivada_en?: string | null
          created_at?: string
          dueno?: string
          favorita?: boolean
          id?: string
          momento?: string | null
          nombre: string
          updated_at?: string
        }
        Update: {
          archivada_en?: string | null
          created_at?: string
          dueno?: string
          favorita?: boolean
          id?: string
          momento?: string | null
          nombre?: string
          updated_at?: string
        }
        Relationships: []
      }
      dias: {
        Row: {
          completo: boolean
          created_at: string
          dia: string
          dueno: string
          notas: string | null
          sueno_calidad: number | null
          sueno_horas: number | null
          updated_at: string
        }
        Insert: {
          completo?: boolean
          created_at?: string
          dia: string
          dueno?: string
          notas?: string | null
          sueno_calidad?: number | null
          sueno_horas?: number | null
          updated_at?: string
        }
        Update: {
          completo?: boolean
          created_at?: string
          dia?: string
          dueno?: string
          notas?: string | null
          sueno_calidad?: number | null
          sueno_horas?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      eventos: {
        Row: {
          comentario: string | null
          created_at: string
          criterios: string[]
          deseo: number | null
          dia: string
          digestion: number | null
          dueno: string
          encuentro: number | null
          energia: number | null
          hora: string | null
          id: string
          nombre: string | null
          salio: number | null
          sin_respuesta: boolean
          tipo: string
          updated_at: string
        }
        Insert: {
          comentario?: string | null
          created_at?: string
          criterios?: string[]
          deseo?: number | null
          dia: string
          digestion?: number | null
          dueno?: string
          encuentro?: number | null
          energia?: number | null
          hora?: string | null
          id?: string
          nombre?: string | null
          salio?: number | null
          sin_respuesta?: boolean
          tipo: string
          updated_at?: string
        }
        Update: {
          comentario?: string | null
          created_at?: string
          criterios?: string[]
          deseo?: number | null
          dia?: string
          digestion?: number | null
          dueno?: string
          encuentro?: number | null
          energia?: number | null
          hora?: string | null
          id?: string
          nombre?: string | null
          salio?: number | null
          sin_respuesta?: boolean
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      ingredientes: {
        Row: {
          alimento_id: string
          cantidad: number
          comida_id: string
          created_at: string
          dueno: string
          gramos: number
          id: string
          orden: number
          porcion_id: string | null
          updated_at: string
        }
        Insert: {
          alimento_id: string
          cantidad?: number
          comida_id: string
          created_at?: string
          dueno?: string
          gramos: number
          id?: string
          orden?: number
          porcion_id?: string | null
          updated_at?: string
        }
        Update: {
          alimento_id?: string
          cantidad?: number
          comida_id?: string
          created_at?: string
          dueno?: string
          gramos?: number
          id?: string
          orden?: number
          porcion_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ingredientes_alimento_id_fkey'
            columns: ['alimento_id']
            isOneToOne: false
            referencedRelation: 'alimentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ingredientes_alimento_id_porcion_id_fkey'
            columns: ['alimento_id', 'porcion_id']
            isOneToOne: false
            referencedRelation: 'porciones'
            referencedColumns: ['alimento_id', 'id']
          },
          {
            foreignKeyName: 'ingredientes_comida_id_fkey'
            columns: ['comida_id']
            isOneToOne: false
            referencedRelation: 'comidas'
            referencedColumns: ['id']
          },
        ]
      }
      modelos_ia: {
        Row: {
          created_at: string
          dueno: string
          id: string
          modelo: string
          nombre: string | null
          predeterminado: boolean
          probado_en: string | null
          proveedor: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          dueno?: string
          id?: string
          modelo: string
          nombre?: string | null
          predeterminado?: boolean
          probado_en?: string | null
          proveedor: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dueno?: string
          id?: string
          modelo?: string
          nombre?: string | null
          predeterminado?: boolean
          probado_en?: string | null
          proveedor?: string
          updated_at?: string
        }
        Relationships: []
      }
      objetivos: {
        Row: {
          carbohidratos_g: number | null
          created_at: string
          dueno: string
          fibra_g: number | null
          grasas_g: number | null
          id: string
          kcal: number | null
          proteinas_g: number | null
          updated_at: string
          vigente_desde: string
        }
        Insert: {
          carbohidratos_g?: number | null
          created_at?: string
          dueno?: string
          fibra_g?: number | null
          grasas_g?: number | null
          id?: string
          kcal?: number | null
          proteinas_g?: number | null
          updated_at?: string
          vigente_desde: string
        }
        Update: {
          carbohidratos_g?: number | null
          created_at?: string
          dueno?: string
          fibra_g?: number | null
          grasas_g?: number | null
          id?: string
          kcal?: number | null
          proteinas_g?: number | null
          updated_at?: string
          vigente_desde?: string
        }
        Relationships: []
      }
      plan: {
        Row: {
          comida_id: string | null
          created_at: string
          dia: string
          dueno: string
          evento_id: string | null
          id: string
          kcal: number | null
          momento: string
          nombre: string
          salteada: boolean
          tamano: string | null
          updated_at: string
        }
        Insert: {
          comida_id?: string | null
          created_at?: string
          dia: string
          dueno?: string
          evento_id?: string | null
          id?: string
          kcal?: number | null
          momento: string
          nombre: string
          salteada?: boolean
          tamano?: string | null
          updated_at?: string
        }
        Update: {
          comida_id?: string | null
          created_at?: string
          dia?: string
          dueno?: string
          evento_id?: string | null
          id?: string
          kcal?: number | null
          momento?: string
          nombre?: string
          salteada?: boolean
          tamano?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'plan_comida_id_fkey'
            columns: ['comida_id']
            isOneToOne: false
            referencedRelation: 'comidas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'plan_evento_id_fkey'
            columns: ['evento_id']
            isOneToOne: false
            referencedRelation: 'eventos'
            referencedColumns: ['id']
          },
        ]
      }
      porciones: {
        Row: {
          alimento_id: string
          created_at: string
          gramos: number
          id: string
          nombre: string
          orden: number
          predeterminada: boolean
          updated_at: string
        }
        Insert: {
          alimento_id: string
          created_at?: string
          gramos: number
          id?: string
          nombre: string
          orden?: number
          predeterminada?: boolean
          updated_at?: string
        }
        Update: {
          alimento_id?: string
          created_at?: string
          gramos?: number
          id?: string
          nombre?: string
          orden?: number
          predeterminada?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'porciones_alimento_id_fkey'
            columns: ['alimento_id']
            isOneToOne: false
            referencedRelation: 'alimentos'
            referencedColumns: ['id']
          },
        ]
      }
      preferencias: {
        Row: {
          consentimiento_en: string | null
          consentimiento_version: number | null
          created_at: string
          dueno: string
          ocultar_numeros: boolean
          updated_at: string
        }
        Insert: {
          consentimiento_en?: string | null
          consentimiento_version?: number | null
          created_at?: string
          dueno?: string
          ocultar_numeros?: boolean
          updated_at?: string
        }
        Update: {
          consentimiento_en?: string | null
          consentimiento_version?: number | null
          created_at?: string
          dueno?: string
          ocultar_numeros?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      registro_items: {
        Row: {
          alimento_id: string | null
          calcio_mg: number | null
          cantidad: number
          carbohidratos_g: number | null
          created_at: string
          dueno: string
          fibra_g: number | null
          gramos: number | null
          grasas_g: number | null
          hierro_mg: number | null
          id: string
          kcal: number | null
          nombre: string
          orden: number
          porcion_nombre: string | null
          proteinas_g: number | null
          registro_id: string
          sodio_mg: number | null
          updated_at: string
        }
        Insert: {
          alimento_id?: string | null
          calcio_mg?: number | null
          cantidad?: number
          carbohidratos_g?: number | null
          created_at?: string
          dueno?: string
          fibra_g?: number | null
          gramos?: number | null
          grasas_g?: number | null
          hierro_mg?: number | null
          id?: string
          kcal?: number | null
          nombre: string
          orden?: number
          porcion_nombre?: string | null
          proteinas_g?: number | null
          registro_id: string
          sodio_mg?: number | null
          updated_at?: string
        }
        Update: {
          alimento_id?: string | null
          calcio_mg?: number | null
          cantidad?: number
          carbohidratos_g?: number | null
          created_at?: string
          dueno?: string
          fibra_g?: number | null
          gramos?: number | null
          grasas_g?: number | null
          hierro_mg?: number | null
          id?: string
          kcal?: number | null
          nombre?: string
          orden?: number
          porcion_nombre?: string | null
          proteinas_g?: number | null
          registro_id?: string
          sodio_mg?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'registro_items_alimento_id_fkey'
            columns: ['alimento_id']
            isOneToOne: false
            referencedRelation: 'alimentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'registro_items_registro_id_fkey'
            columns: ['registro_id']
            isOneToOne: false
            referencedRelation: 'registros'
            referencedColumns: ['id']
          },
        ]
      }
      registros: {
        Row: {
          comida_id: string | null
          comido_en: string
          created_at: string
          dia: string
          dueno: string
          id: string
          momento: string
          nombre: string
          plan_id: string | null
          tamano: string | null
          tipo: string
          updated_at: string
          zona: string
        }
        Insert: {
          comida_id?: string | null
          comido_en: string
          created_at?: string
          dia: string
          dueno?: string
          id: string
          momento: string
          nombre: string
          plan_id?: string | null
          tamano?: string | null
          tipo: string
          updated_at?: string
          zona: string
        }
        Update: {
          comida_id?: string | null
          comido_en?: string
          created_at?: string
          dia?: string
          dueno?: string
          id?: string
          momento?: string
          nombre?: string
          plan_id?: string | null
          tamano?: string | null
          tipo?: string
          updated_at?: string
          zona?: string
        }
        Relationships: [
          {
            foreignKeyName: 'registros_comida_id_fkey'
            columns: ['comida_id']
            isOneToOne: false
            referencedRelation: 'comidas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'registros_plan_id_fkey'
            columns: ['plan_id']
            isOneToOne: false
            referencedRelation: 'plan'
            referencedColumns: ['id']
          },
        ]
      }
      sensaciones: {
        Row: {
          created_at: string
          dia: string
          dueno: string
          grupo: string
          id: string
          updated_at: string
          valor: number
        }
        Insert: {
          created_at?: string
          dia: string
          dueno?: string
          grupo: string
          id?: string
          updated_at?: string
          valor: number
        }
        Update: {
          created_at?: string
          dia?: string
          dueno?: string
          grupo?: string
          id?: string
          updated_at?: string
          valor?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      borrar_mis_datos: { Args: never; Returns: undefined }
      consentimiento_version_vigente: { Args: never; Returns: number }
      consintio: { Args: never; Returns: boolean }
      dia_logico: {
        Args: { p_instante: string; p_zona: string }
        Returns: string
      }
      elegir_modelo_ia: { Args: { p_id: string }; Returns: undefined }
      exigir_escritura: { Args: never; Returns: undefined }
      guardar_comida: { Args: { p: Json }; Returns: string }
      mfa_cumplido: { Args: never; Returns: boolean }
      puede_usar: { Args: never; Returns: boolean }
      reemplazar_registro: {
        Args: { p: Json; p_viejos: string[] }
        Returns: Json
      }
      registrar_comida: { Args: { p: Json }; Returns: Json }
      tengo_acceso: { Args: never; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  antojo: {
    Enums: {},
  },
} as const
