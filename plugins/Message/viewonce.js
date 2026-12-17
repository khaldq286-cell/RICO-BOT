// plugins/messages/viewonce.js — قسم الرسائل: .صورة
// المستخدم يعمل ريبلاي لصورة/فيديو "لعرض مرة واحدة" ويكتب .صورة، والبوت يبعتها ليه عادية.
// متاح لأي مستخدم في البوت.

const baileys = require("@whiskeysockets/baileys");
const viewCache = require("../../lib/viewonce-cache");

// يفك لفّة "لعرض مرة واحدة" عشان نوصل للصورة/الفيديو
function unwrap(msg) {
  const m = msg?.ephemeralMessage?.message || msg;
  return m?.viewOnceMessage?.message
    || m?.viewOnceMessageV2?.message
    || m?.viewOnceMessageV2Extension?.message
    || m
    || {};
}

module.exports = {
  name: "view-once",
  category: "messages",
  commands: ["صورة"],
  match: (text, ctx) => {
    return /^[.!\/#]\s*صورة\s*$/.test(String(text || "").trim());
  },
  run: async ctx => {
    // الأمر ممكن يجي جوه ephemeralMessage (لو الشات فيهو رسائل مؤقتة)، فنفكها الأول
    const cmdMsg = ctx.msg?.message?.ephemeralMessage?.message || ctx.msg?.message || {};
    const ci = cmdMsg.extendedTextMessage?.contextInfo;
    const quoted = ci?.quotedMessage;
    if (!quoted) return ctx.reply("🔁 اعمل ريبلاي للصورة اللي لعرض مرة واحدة واكتب .صورة");

    const inner = unwrap(quoted);
    const media = inner.imageMessage ? "image" : inner.videoMessage ? "video" : null;
    if (!media) return ctx.reply("❌ الريبلاي دا مش صورة ولا فيديو.");

    try {
      const saved = viewCache.get(ci.stanzaId);
      if (saved) {
        const payload = saved.media === "image"
          ? { image: saved.buf, caption: saved.caption }
          : { video: saved.buf, caption: saved.caption };
        return void await ctx.sock.sendMessage(ctx.jid, payload, { quoted: ctx.msg });
      }
      const target = {
        key: { remoteJid: ctx.jid, id: ci.stanzaId, participant: ci.participant, fromMe: false },
        message: inner
      };
      const buffer = await baileys.downloadMediaMessage(target, "buffer", {}, {
        logger: ctx.sock.logger,
        reuploadRequest: ctx.sock.updateMediaMessage
      });
      const caption = (media === "image" ? inner.imageMessage : inner.videoMessage).caption || "";
      const payload = media === "image"
        ? { image: buffer, caption }
        : { video: buffer, caption };
      await ctx.sock.sendMessage(ctx.jid, payload, { quoted: ctx.msg });
    } catch (e) {
      console.error("VIEWONCE ERROR", e.message);
      await ctx.reply("❌ ما قدرت أجيب الميديا، يمكن انتهت صلاحيتها.");
    }
  }
};
