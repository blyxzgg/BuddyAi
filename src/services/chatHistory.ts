import { getSupabaseClient, type ChatRole } from "../lib/supabase";

export interface SavedChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  created_at: string;
}

export async function loadChatHistory(userId: string, subject: string): Promise<SavedChatMessage[]> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase is not configured. Add its URL and publishable key to .env.local.");

  const { data, error } = await supabase
    .from("study_messages")
    .select("id, role, content, created_at")
    .eq("user_id", userId)
    .eq("subject", subject)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(error.message);
  return (data ?? []).reverse();
}

export async function saveChatMessage(
  userId: string,
  displayName: string,
  subject: string,
  role: ChatRole,
  content: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase is not configured. Add its URL and publishable key to .env.local.");

  const { error } = await supabase.from("study_messages").insert({
    user_id: userId,
    display_name: displayName,
    subject,
    role,
    content,
  });

  if (error) throw new Error(error.message);
}
