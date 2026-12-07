import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type ChatRole = "user" | "assistant";

interface Database {
  public: {
    Tables: {
      study_messages: {
        Row: {
          id: string;
          user_id: string;
          display_name: string;
          subject: string;
          role: ChatRole;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          display_name: string;
          subject: string;
          role: ChatRole;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          display_name?: string;
          subject?: string;
          role?: ChatRole;
          content?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
  import.meta.env.VITE_SUPABASE_ANON_KEY
)?.trim();

function hasValidSupabaseConfig(): boolean {
  if (!supabaseUrl || !supabaseKey) return false;
  if (supabaseUrl.includes("your-project-ref") || supabaseKey.includes("your-supabase")) return false;

  try {
    const url = new URL(supabaseUrl);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

export function getSupabaseConfigError(): string | null {
  return hasValidSupabaseConfig()
    ? null
    : "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local, then restart the app.";
}

let client: SupabaseClient<Database> | null = null;

export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (!hasValidSupabaseConfig()) return null;
  client ??= createClient<Database>(supabaseUrl!, supabaseKey!);
  return client;
}
