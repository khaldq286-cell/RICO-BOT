// plugins/ai/gemini.js — مزود Gemini (Google AI Studio). يحتاج GEMINI_API_KEY
// الموديل من GEMINI_MODEL (الافتراضي gemini-2.5-flash)

const { SYSTEM, MAX_OUTPUT_CHARS } = require("./common");

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const hasKey = () => !!process.env.GEMINI_API_KEY;

async function ask(messages, maxTokens = 800) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("NO_KEY");

  // Gemini بيستخدم role "model" بدل "assistant"
  const contents = messages.map(m => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: String(m.content || "") }]
  }));

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents,
      generationConfig: { maxOutputTokens: maxTokens }
    }),
    signal: AbortSignal.timeout(45000)
  });

  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || "api error");

  const out = (d.candidates?.[0]?.content?.parts || [])
    .map(p => p.text || "")
    .join("\n")
    .trim();

  return (out || "ما قدرت أرد، جرب تاني.").slice(0, MAX_OUTPUT_CHARS);
}

module.exports = { id: "gemini", hasKey, ask };
