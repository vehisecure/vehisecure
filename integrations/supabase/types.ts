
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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean | null
          message: string
          metadata: Json | null
          related_entity_id: string | null
          related_entity_type: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean | null
          message: string
          metadata?: Json | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean | null
          message?: string
          metadata?: Json | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      friends: {
        Row: {
          created_at: string
          friend_user_id: string
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          friend_user_id: string
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          friend_user_id?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "friends_friend_user_id_fkey"
            columns: ["friend_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friends_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      fraud_reports: {
        Row: {
          action_taken: string | null
          created_at: string
          detected_at: string
          id: string
          report_count: number
          report_locations: Json
          reported_user_id: string
        }
        Insert: {
          action_taken?: string | null
          created_at?: string
          detected_at?: string
          id?: string
          report_count?: number
          report_locations: Json
          reported_user_id: string
        }
        Update: {
          action_taken?: string | null
          created_at?: string
          detected_at?: string
          id?: string
          report_count?: number
          report_locations?: Json
          reported_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fraud_reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      search_history: {
        Row: {
          created_at: string
          found_stolen: boolean | null
          id: string
          license_plate: string
          user_id: string
        }
        Insert: {
          created_at?: string
          found_stolen?: boolean | null
          id?: string
          license_plate: string
          user_id: string
        }
        Update: {
          created_at?: string
          found_stolen?: boolean | null
          id?: string
          license_plate?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "search_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      theft_reports: {
        Row: {
          created_at: string
          description: string | null
          found_by_user_id: string | null
          found_latitude: string | null
          found_location: string | null
          found_longitude: string | null
          id: string
          is_validated: boolean | null
          latitude: string | null
          location: string | null
          longitude: string | null
          police_complaint_key: string | null
          police_complaint_rejection_reason: string | null
          police_complaint_status: string | null
          police_complaint_verified_at: string | null
          police_complaint_verified_by_user_id: string | null
          reported_at: string
          reported_by_user_id: string
          resolved_at: string | null
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          found_by_user_id?: string | null
          found_latitude?: string | null
          found_location?: string | null
          found_longitude?: string | null
          id?: string
          is_validated?: boolean | null
          latitude?: string | null
          location?: string | null
          longitude?: string | null
          police_complaint_key?: string | null
          police_complaint_rejection_reason?: string | null
          police_complaint_status?: string | null
          police_complaint_verified_at?: string | null
          police_complaint_verified_by_user_id?: string | null
          reported_at?: string
          reported_by_user_id: string
          resolved_at?: string | null
          vehicle_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          found_by_user_id?: string | null
          found_latitude?: string | null
          found_location?: string | null
          found_longitude?: string | null
          id?: string
          is_validated?: boolean | null
          latitude?: string | null
          location?: string | null
          longitude?: string | null
          police_complaint_key?: string | null
          police_complaint_rejection_reason?: string | null
          police_complaint_status?: string | null
          police_complaint_verified_at?: string | null
          police_complaint_verified_by_user_id?: string | null
          reported_at?: string
          resolved_at?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "theft_reports_found_by_user_id_fkey"
            columns: ["found_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "theft_reports_police_complaint_verified_by_user_id_fkey"
            columns: ["police_complaint_verified_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "theft_reports_reported_by_user_id_fkey"
            columns: ["reported_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "theft_reports_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          blocked_at: string | null
          blocked_reason: string | null
          country_code: string
          country_code_updated_at: string
          created_at: string
          email: string
          expo_push_token: string | null
          id: string
          identity_document_path: string | null
          identity_validation_status: string | null
          identity_rejection_reason: string | null
          identity_verified_at: string | null
          identity_verified_by_user_id: string | null
          is_blocked: boolean | null
          name: string
          phone: string | null
          profile_image_key: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        Insert: {
          blocked_at?: string | null
          blocked_reason?: string | null
          country_code?: string
          country_code_updated_at?: string
          created_at?: string
          email: string
          expo_push_token?: string | null
          id: string
          identity_document_path?: string | null
          identity_validation_status?: string | null
          identity_rejection_reason?: string | null
          identity_verified_at?: string | null
          identity_verified_by_user_id?: string | null
          is_blocked?: boolean | null
          name: string
          phone?: string | null
          profile_image_key?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          blocked_at?: string | null
          blocked_reason?: string | null
          country_code?: string
          country_code_updated_at?: string
          created_at?: string
          email?: string
          expo_push_token?: string | null
          id?: string
          identity_document_path?: string | null
          identity_validation_status?: string | null
          identity_rejection_reason?: string | null
          identity_verified_at?: string | null
          identity_verified_by_user_id?: string | null
          is_blocked?: boolean | null
          name?: string
          phone?: string | null
          profile_image_key?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_identity_verified_by_user_id_fkey"
            columns: ["identity_verified_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_alert_shares: {
        Row: {
          created_at: string
          id: string
          owner_user_id: string
          shared_with_user_id: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          owner_user_id: string
          shared_with_user_id: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_user_id?: string
          shared_with_user_id?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_alert_shares_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_alert_shares_shared_with_user_id_fkey"
            columns: ["shared_with_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_alert_shares_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_documents: {
        Row: {
          created_at: string
          document_key: string
          document_type: string
          id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by_user_id: string | null
          status: Database["public"]["Enums"]["document_status"]
          uploaded_at: string
          vehicle_id: string
        }
        Insert: {
          created_at?: string
          document_key: string
          document_type: string
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          uploaded_at?: string
          vehicle_id: string
        }
        Update: {
          created_at?: string
          document_key?: string
          document_type?: string
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by_user_id?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          uploaded_at?: string
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_documents_reviewed_by_user_id_fkey"
            columns: ["reviewed_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          brand: string | null
          chassis_number: string | null
          chassis_photo_key: string | null
          color: string | null
          created_at: string
          id: string
          is_registration_validated: boolean | null
          license_plate: string
          model: string | null
          registration_document_key: string | null
          status: Database["public"]["Enums"]["vehicle_status"]
          type: Database["public"]["Enums"]["vehicle_type"]
          updated_at: string
          user_id: string
          vin: string | null
          year: number | null
        }
        Insert: {
          brand?: string | null
          chassis_number?: string | null
          chassis_photo_key?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_registration_validated?: boolean | null
          license_plate: string
          model?: string | null
          registration_document_key?: string | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          type: Database["public"]["Enums"]["vehicle_type"]
          updated_at?: string
          user_id: string
          vin?: string | null
          year?: number | null
        }
        Update: {
          brand?: string | null
          chassis_number?: string | null
          chassis_photo_key?: string | null
          color?: string | null
          created_at?: string
          id?: string
          is_registration_validated?: boolean | null
          license_plate?: string
          model?: string | null
          registration_document_key?: string | null
          status?: Database["public"]["Enums"]["vehicle_status"]
          type?: Database["public"]["Enums"]["vehicle_type"]
          updated_at?: string
          user_id?: string
          vin?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      document_status: "pending" | "approved" | "rejected"
      notification_type:
        | "document_validation"
        | "vehicle_found"
        | "vehicle_search"
        | "vehicle_registration_attempt"
      user_role: "member" | "moderator" | "admin"
      vehicle_status: "active" | "stolen" | "found"
      vehicle_type: "car" | "motorcycle" | "truck" | "bus" | "electric_scooter" | "quad" | "tractor" | "trailer" | "electric_bike"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      document_status: ["pending", "approved", "rejected"],
      notification_type: [
        "document_validation",
        "vehicle_found",
        "vehicle_search",
        "vehicle_registration_attempt",
      ],
      user_role: ["member", "moderator", "admin"],
      vehicle_status: ["active", "stolen", "found"],
      vehicle_type: ["car", "motorcycle", "truck", "bus", "electric_scooter", "quad", "tractor", "trailer", "electric_bike"],
    },
  },
} as const
