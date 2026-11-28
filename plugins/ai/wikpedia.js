// plugins/ai/wikipedia.js — مزود ويكيبيديا (مجاني، بدون مفتاح)
// بيجيب نبذة للشخصيات والمواضيع لما ما يكون في ANTHROPIC_API_KEY.

const { panel } = require("./common");

async function fetchLang(lang, topic) {
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`;
  const r = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "RICO-BOT/1.0" },
    signal: AbortSignal.timeout(10000)
  });
  if (!r.ok) return null;
  const d = await r.json();
  return d.extract ? { title: d.title, text: d.extract } : null;
}

async function summary(topic) {
  try {
    const hit = (await fetchLang("ar", topic)) || (await fetchLang("en", topic));
    if (!hit) return "ما لقيت نتايج عن الموضوع دا. جرب تكتب الاسم بطريقة تانية.";
    return panel("نبذة", `*${hit.title}*\n\n${hit.text.slice(0, 1500)}`);
  } catch (e) {
    console.error("WIKI ERROR", e.message);
    return "تعذر جلب المعلومات الآن، جرب بعد شوية.";
  }
}

module.exports = { id: "wikipedia", summary };
