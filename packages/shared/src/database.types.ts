export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.15";
  };
  public: {
    Tables: {
      api_keys: {
        Row: {
          created_at: string;
          id: string;
          key: string;
          label: string;
          owner_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          key: string;
          label?: string;
          owner_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          key?: string;
          label?: string;
          owner_id?: string | null;
        };
        Relationships: [];
      };
      audit: {
        Row: {
          action: string;
          actor: string;
          entity: string;
          entity_id: string | null;
          id: number;
          summary: string;
          ts: string;
        };
        Insert: {
          action: string;
          actor: string;
          entity: string;
          entity_id?: string | null;
          id?: number;
          summary: string;
          ts?: string;
        };
        Update: {
          action?: string;
          actor?: string;
          entity?: string;
          entity_id?: string | null;
          id?: number;
          summary?: string;
          ts?: string;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          affected_files: string[];
          created_at: string;
          id: string;
          merged_task_ids: string[];
          owner_id: string | null;
          project_id: string;
          rejection_reason: string | null;
          result: Json | null;
          sections: Json;
          status: string;
          summary: string;
          supersedes_plan_id: string | null;
          task_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          affected_files?: string[];
          created_at?: string;
          id?: string;
          merged_task_ids?: string[];
          owner_id?: string | null;
          project_id: string;
          rejection_reason?: string | null;
          result?: Json | null;
          sections: Json;
          status?: string;
          summary?: string;
          supersedes_plan_id?: string | null;
          task_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          affected_files?: string[];
          created_at?: string;
          id?: string;
          merged_task_ids?: string[];
          owner_id?: string | null;
          project_id?: string;
          rejection_reason?: string | null;
          result?: Json | null;
          sections?: Json;
          status?: string;
          summary?: string;
          supersedes_plan_id?: string | null;
          task_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plans_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plans_supersedes_plan_id_fkey";
            columns: ["supersedes_plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "plans_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          lock_expires: string | null;
          lock_token: string | null;
          name: string;
          owner_id: string | null;
          portal_enabled: boolean;
          portal_slug: string | null;
          portal_welcome: string | null;
          repo_path: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          lock_expires?: string | null;
          lock_token?: string | null;
          name: string;
          owner_id?: string | null;
          portal_enabled?: boolean;
          portal_slug?: string | null;
          portal_welcome?: string | null;
          repo_path?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          lock_expires?: string | null;
          lock_token?: string | null;
          name?: string;
          owner_id?: string | null;
          portal_enabled?: boolean;
          portal_slug?: string | null;
          portal_welcome?: string | null;
          repo_path?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          analysis: string | null;
          attachments: Json;
          body: string;
          created_at: string;
          id: string;
          owner_id: string | null;
          project_id: string;
          source: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          analysis?: string | null;
          attachments?: Json;
          body?: string;
          created_at?: string;
          id?: string;
          owner_id?: string | null;
          project_id: string;
          source?: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          analysis?: string | null;
          attachments?: Json;
          body?: string;
          created_at?: string;
          id?: string;
          owner_id?: string | null;
          project_id?: string;
          source?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;
