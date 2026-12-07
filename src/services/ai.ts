export interface TutorMessage {
  role: "user" | "assistant";
  content: string;
}

export async function getTutorReply(subject: string, messages: TutorMessage[]): Promise<string> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, messages }),
    });
  } catch {
    throw new Error("AI Buddy is unreachable. Please check your internet connection and try again.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("AI Buddy returned an invalid response. Please try again.");
  }
  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === "string"
      ? payload.error
      : `AI Buddy request failed (${response.status}).`;
    throw new Error(message);
  }
  if (!isRecord(payload) || typeof payload.reply !== "string" || !payload.reply.trim()) {
    throw new Error("AI Buddy returned an invalid response.");
  }

  return payload.reply.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
