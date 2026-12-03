// plugins/ai/common.js — أدوات مشتركة لقسم الذكاء الاصطناعي
// الملف ده ما فيهو أمر، فاللودر بيتجاهلو.

const MODEL = process.env.AI_MODEL || "claude-haiku-5-5";
const CMD_RE = /^[.!\/#](?:ai|ذكاء|الذكاء الاصطناعي)(?=\s|$)/i;
const MAX_INPUT = 2000;
const MAX_OUTPUT_CHARS = 3500;
const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";

const SYSTEM =
  "أنت RICO AI، مساعد ذكي داخل واتساب في بوت RICO BOT. " +
  "اتكلم بالدارجة السودانية البسيطة والواضحة مع احترام، ولو المستخدم كتب بالفصحى رد بالفصحى، ولو كتب بالإنجليزية رد بالإنجليزية. " +
  "جاوب برسالة واحدة متصلة وقصيرة قدر الإمكان، من غير عناوين ماركداون ومن غير مقدمات طويلة، وما تستخدم قوائم إلا لو الموضوع محتاجها. " +
  "كن دقيق في المعلومات، ولو ما متأكد من حاجة قول كدا بصراحة ما تخترع.";

const cleanNum = v => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");
const normAr = s => String(s || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const botNumber = sock => cleanNum(sock?.user?.id);
const save = () => { if (global.saveDB) global.saveDB(); };

function settingsOf(sock) {
  return (global.db && global.db.settings && global.db.settings[botNumber(sock)]) || {};
}

function writeSetting(sock, key, value) {
  const all = (global.db.settings ||= {});
  const mine = (all[botNumber(sock)] ||= {});
  mine[key] = value;
  save();
}

function panel(title, body) {
  return `*⪩ ${title} ↯ •*\n${LINE}\n\n${body}\n\n${LINE}\n> ⦂ RICO BOT ╷`;
}

function quotedText(msg) {
  const q = msg.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  if (!q) return "";
  return (
    q.conversation ||
    q.extendedTextMessage?.text ||
    q.imageMessage?.caption ||
    q.videoMessage?.caption ||
    ""
  ).trim();
}

function addressedToBot(ctx) {
  const ci = ctx.msg.message?.extendedTextMessage?.contextInfo || {};
  const mine = [botNumber(ctx.sock), cleanNum(ctx.sock.user?.lid)].filter(Boolean);
  if ((ci.mentionedJid || []).some(j => mine.includes(cleanNum(j)))) return true;
  if (ci.participant && mine.includes(cleanNum(ci.participant))) return true;
  return false;
}

function gameRunning(jid) {
  return global.ricoGames instanceof Set && global.ricoGames.has(jid);
}

// هل المحادثة الطبيعية شغالة لهالرسالة؟
function naturalChatOn(ctx) {
  const s = settingsOf(ctx.sock);
  if (s.aiChat !== true) return false;
  if (s.mode === "private" && !ctx.isAdmin) return false;
  if (!process.env.ANTHROPIC_API_KEY) return false;
  if (gameRunning(ctx.jid)) return false;
  if (ctx.jid.endsWith("@g.us") && !addressedToBot(ctx)) return false;
  return true;
}

module.exports = {
  MODEL, SYSTEM, CMD_RE, MAX_INPUT, MAX_OUTPUT_CHARS, LINE,
  cleanNum, normAr, settingsOf, writeSetting, panel, quotedText, naturalChatOn
};
