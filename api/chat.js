export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Method not allowed." });
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return response.status(503).json({
      error: "AI service is not configured. Add DEEPSEEK_API_KEY in Vercel environment variables.",
    });
  }

  const { subject, messages } = request.body ?? {};
  if (
    typeof subject !== "string" ||
    subject.length === 0 ||
    subject.length > 100 ||
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > 20
  ) {
    return response.status(400).json({ error: "Provide a subject and a valid conversation history." });
  }

  const validMessages = [];
  for (const message of messages) {
    if (
      typeof message?.content !== "string" ||
      !message.content.trim() ||
      message.content.length > 3000 ||
      !["user", "assistant"].includes(message.role)
    ) {
      return response.status(400).json({ error: "Conversation contains an invalid message." });
    }
    validMessages.push({ role: message.role, content: message.content.trim() });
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
            content: `You are AI Buddy, an educational discussion facilitator. Explain concepts clearly, ask questions that encourage discussion, help students teach each other, give hints instead of complete solutions whenever possible, and keep students engaged. The current subject is ${subject}. Always end explanations with a discussion question.`,
          },
          ...validMessages,
        ],
        temperature: 0.6,
        max_tokens: 220,
      }),
    });

    if (!upstream.ok) {
      console.error(`DeepSeek returned HTTP ${upstream.status}`);
      return response.status(502).json({ error: "AI Buddy could not get a response. Please try again." });
    }

    const result = await upstream.json();
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return response.status(502).json({ error: "AI Buddy received an empty response. Please try again." });
    }

    return response.status(200).json({ reply: reply.trim() });
  } catch (error) {
    console.error("DeepSeek request failed:", error);
    return response.status(502).json({ error: "AI Buddy is temporarily unavailable. Please try again." });
  }
}
