// plugins/ai/claude.js — مزود Claude (يحتاج ANTHROPIC_API_KEY)

const { MODEL, SYSTEM, MAX_OUTPUT_CHARS } = require("./common");

const hasKey = () => !!process.env.ANTHROPIC_API_KEY;

async function ask(messages, maxTokens = 800) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("NO_KEY");

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system: SYSTEM, messages }),
    signal: AbortSignal.timeout(45000)
  });

  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || "api error");

  const out = (d.content || [])
    .filter(b => b.type === "text")
    .map(b => b.text)
    .join("\n")
    .trim();

  return (out || "ما قدرت أرد، جرب تاني.").slice(0, MAX_OUTPUT_CHARS);
}

module.exports = { id: "claude", hasKey, ask };
