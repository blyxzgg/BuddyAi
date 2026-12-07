import dotenv from "dotenv";
import { createServer } from "node:http";

dotenv.config({ path: ".env.local" });
dotenv.config();

const port = Number(process.env.PORT ?? 3001);
const apiKey = process.env.DEEPSEEK_API_KEY;
const maxBodyBytes = 24 * 1024;
const maxMessages = 20;
const maxMessageLength = 3000;

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

async function readBody(request, response) {
  const chunks = [];
  let bytes = 0;

  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > maxBodyBytes) {
      sendJson(response, 413, { error: "Request is too large." });
      return null;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    sendJson(response, 400, { error: "Request body must be valid JSON." });
    return null;
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (url.pathname !== "/api/chat") {
    sendJson(response, 404, { error: "Not found." });
    return;
  }
  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }
  if (!apiKey) {
    sendJson(response, 503, { error: "AI service is not configured. Set DEEPSEEK_API_KEY in .env.local or .env." });
    return;
  }

  const payload = await readBody(request, response);
  if (!payload || response.writableEnded) return;
  if (
    typeof payload.subject !== "string" ||
    payload.subject.length > 100 ||
    !Array.isArray(payload.messages) ||
    payload.messages.length === 0 ||
    payload.messages.length > maxMessages
  ) {
    sendJson(response, 400, { error: "Provide a subject and a valid conversation history." });
    return;
  }

  const messages = [];
  for (const message of payload.messages) {
    if (
      typeof message?.content !== "string" ||
      message.content.trim().length === 0 ||
      message.content.length > maxMessageLength ||
      !["user", "assistant"].includes(message.role)
    ) {
      sendJson(response, 400, { error: "Conversation contains an invalid message." });
      return;
    }
    messages.push({ role: message.role, content: message.content.trim() });
  }

  try {
    const upstream = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [
          {
            role: "system",
            content: `You are AI Buddy, a calm, voice-first peer-learning facilitator. Help a student understand ${payload.subject}. Briefly explain ideas, ask one focused question at a time, encourage reasoning and teach-back, and avoid giving a full solution before the student has tried. Keep every reply natural when spoken aloud and under 90 words. Do not use markdown, lists, or stage directions.`,
          },
          ...messages,
        ],
        temperature: 0.6,
        max_tokens: 220,
      }),
    });

    if (!upstream.ok) {
      console.error(`DeepSeek returned HTTP ${upstream.status}.`);
      sendJson(response, 502, { error: "AI Buddy could not get a response. Please try again." });
      return;
    }

    const result = await upstream.json();
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      console.error("DeepSeek response did not contain message content.");
      sendJson(response, 502, { error: "AI Buddy received an empty response. Please try again." });
      return;
    }

    sendJson(response, 200, { reply: reply.trim() });
  } catch (error) {
    console.error("DeepSeek request failed:", error instanceof Error ? error.message : "Unknown network error.");
    sendJson(response, 502, { error: "AI Buddy is temporarily unavailable. Please try again." });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`AI Buddy API server listening on http://127.0.0.1:${port}`);
  if (!apiKey) console.warn("DEEPSEEK_API_KEY is missing. Add a rotated key to .env.");
});
