// plugins/messages/reveal.js — قسم الرسائل: .كشف
// بيعرض آخر رسالة اتحذفت في الشات دا (آخر 24 ساعة). للمالك وأرقام المطور بس.

const antiDelete = require("../../lib/antidelete");

module.exports = {
  name: "reveal-deleted",
  category: "messages",
  commands: ["كشف"],
  match: (text, ctx) => {
    if (!/^[.!\/#]\s*كشف\s*$/.test(String(text || "").trim())) return false;
    return !!(ctx.msg?.key?.fromMe || ctx.isOwner || ctx.isDev);
  },
  run: async ctx => {
    const d = antiDelete.lastDeleted(ctx.jid);
    if (!d) return ctx.reply("🔍 ما في رسالة محذوفة في الشات دا آخر 24 ساعة.");
    const num = String(d.sender || "").split("@")[0].split(":")[0];
    const body = d.kind === "text"
      ? `"${d.text}"`
      : `(${d.kind}${d.text ? ": " + d.text : ""}) ما بقدر أرجعها بالكامل`;
    await ctx.sock.sendMessage(ctx.jid, {
      text: `🔍 آخر رسالة محذوفة ${num ? `من @${num}` : ""}:\n${body}`,
      mentions: num ? [`${num}@s.whatsapp.net`] : []
    }, { quoted: ctx.msg });
  }
};
