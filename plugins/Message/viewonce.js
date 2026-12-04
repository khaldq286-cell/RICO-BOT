// plugins/messages/viewonce.js — قسم الرسائل: .صورة
// المستخدم يعمل ريبلاي لصورة/فيديو "لعرض مرة واحدة" ويكتب .صورة، والبوت يبعتها ليه عادية.
// بيشتغل للمالك وأرقام المطور بس (عشان ما أي زول يفتح صور العرض لمرة واحدة من شات غيرو).

const baileys = require("@whiskeysockets/baileys");

// يفك لفّة "لعرض مرة واحدة" عشان نوصل للصورة/الفيديو
function unwrap(msg) {
  return msg?.viewOnceMessage?.message
    || msg?.viewOnceMessageV2?.message
    || msg?.viewOnceMessageV2Extension?.message
    || msg
    || {};
}

module.exports = {
  name: "view-once",
  category: "messages",
  commands: ["صورة"],
  match: (text, ctx) => {
    if (!/^[.!\/#]\s*صورة\s*$/.test(String(text || "").trim())) return false;
    return !!(ctx.msg?.key?.fromMe || ctx.isOwner || ctx.isDev);
  },
  run: async ctx => {
    const ci = ctx.msg.message?.extendedTextMessage?.contextInfo;
    const quoted = ci?.quotedMessage;
    if (!quoted) return ctx.reply("🔁 اعمل ريبلاي للصورة اللي لعرض مرة واحدة واكتب .صورة");

    const inner = unwrap(quoted);
    const media = inner.imageMessage ? "image" : inner.videoMessage ? "video" : null;
    if (!media) return ctx.reply("❌ الريبلاي دا مش صورة ولا فيديو.");

    try {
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
