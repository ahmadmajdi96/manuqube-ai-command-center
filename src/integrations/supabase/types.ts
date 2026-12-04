export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      approvals: {
        Row: {
          actions: NonNullable<Json>
          conversation_id: string | null
          created_at: string
          decided_at: string | null
          facts: NonNullable<Json>
          id: string
          result: string | null
          status: string
          summary: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actions?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          decided_at?: string | null
          facts?: NonNullable<Json>
          id?: string
          result?: string | null
          status?: string
          summary?: string
          title: string
          user_id: string
        }
        Update: {
          actions?: NonNullable<Json>
          conversation_id?: string | null
          created_at?: string
          decided_at?: string | null
          facts?: NonNullable<Json>
          id?: string
          result?: string | null
          status?: string
          summary?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approvals_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      factory_customer_orders: {
        Row: {
          code: string
          customer: string
          due_date: string
          note: string
          product: string
          quantity: number
          status: string
          work_order_code: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          customer: string
          due_date: string
          note?: string
          product: string
          quantity: number
          status?: string
          work_order_code?: string | null
        }
        Update: {
          code?: string
          customer?: string
          due_date?: string
          note?: string
          product?: string
          quantity?: number
          status?: string
          work_order_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "factory_customer_orders_work_order_code_fkey"
            columns: ["work_order_code"]
            isOneToOne: false
            referencedRelation: "factory_work_orders"
            referencedColumns: ["code"]
          },
        ]
      }
      factory_events: {
        Row: {
          approval_id: string | null
          created_at: string
          id: string
          module: string
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approval_id?: string | null
          created_at?: string
          id?: string
          module: string
          summary: string
          user_id: string
        }
        Update: {
          approval_id?: string | null
          created_at?: string
          id?: string
          module?: string
          summary?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_events_approval_id_fkey"
            columns: ["approval_id"]
            isOneToOne: false
            referencedRelation: "approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_lines: {
        Row: {
          name: string
          note: string
          status: string
        }
        ComputedFields: never
        Insert: {
          name: string
          note?: string
          status?: string
        }
        Update: {
          name?: string
          note?: string
          status?: string
        }
        Relationships: []
      }
      factory_lots: {
        Row: {
          code: string
          material: string
          note: string
          quantity: string
          status: string
          supplier: string
        }
        ComputedFields: never
        Insert: {
          code: string
          material: string
          note?: string
          quantity: string
          status?: string
          supplier: string
        }
        Update: {
          code?: string
          material?: string
          note?: string
          quantity?: string
          status?: string
          supplier?: string
        }
        Relationships: []
      }
      factory_materials: {
        Row: {
          code: string
          name: string
          next_receipt: string | null
          on_hand: number
          required: number
          supplier: string
          unit: string
        }
        ComputedFields: never
        Insert: {
          code: string
          name: string
          next_receipt?: string | null
          on_hand: number
          required: number
          supplier: string
          unit: string
        }
        Update: {
          code?: string
          name?: string
          next_receipt?: string | null
          on_hand?: number
          required?: number
          supplier?: string
          unit?: string
        }
        Relationships: []
      }
      factory_replenishments: {
        Row: {
          created_at: string
          created_by: string
          expected_date: string
          id: string
          material_code: string
          quantity: number
          status: string
          supplier: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expected_date: string
          id?: string
          material_code: string
          quantity: number
          status?: string
          supplier: string
        }
        Update: {
          created_at?: string
          created_by?: string
          expected_date?: string
          id?: string
          material_code?: string
          quantity?: number
          status?: string
          supplier?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_replenishments_material_code_fkey"
            columns: ["material_code"]
            isOneToOne: false
            referencedRelation: "factory_materials"
            referencedColumns: ["code"]
          },
        ]
      }
      factory_work_orders: {
        Row: {
          code: string
          due_date: string
          line: string
          lot_code: string | null
          product: string
          start_date: string
          status: string
        }
        ComputedFields: never
        Insert: {
          code: string
          due_date: string
          line: string
          lot_code?: string | null
          product: string
          start_date: string
          status?: string
        }
        Update: {
          code?: string
          due_date?: string
          line?: string
          lot_code?: string | null
          product?: string
          start_date?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_work_orders_line_fkey"
            columns: ["line"]
            isOneToOne: false
            referencedRelation: "factory_lines"
            referencedColumns: ["name"]
          },
          {
            foreignKeyName: "factory_work_orders_lot_code_fkey"
            columns: ["lot_code"]
            isOneToOne: false
            referencedRelation: "factory_lots"
            referencedColumns: ["code"]
          },
        ]
      }
      messages: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          parts: NonNullable<Json>
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          parts?: NonNullable<Json>
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_prompts: {
        Row: {
          created_at: string
          hint: string
          id: string
          instruction: string
          kind: string
          last_run_at: string | null
          module: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          hint?: string
          id?: string
          instruction: string
          kind: string
          last_run_at?: string | null
          module?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          hint?: string
          id?: string
          instruction?: string
          kind?: string
          last_run_at?: string | null
          module?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
