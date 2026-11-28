// plugins/misc/index.js — .اضافة اقتراح و.المطور
// .المطور بيرسل جهة اتصال المطور (الرقم كـ contact)، مش رابط.

const norm = s => String(s || "").replace(/^[.!\/#]/, "").trim().replace(/\s+/g, " ")
  .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");

const OWNER_NUMBER = process.env.RICO_OWNER_NUMBER || "24926041710";
const api = () => global.ricoDev;

module.exports = [
  {
    name: "suggest",
    category: "suggest",
    commands: ["اضافة اقتراح"],
    match: text => norm(text).startsWith("اضافه اقتراح"),
    run: async ctx => {
      const a = api();
      const body = String(ctx.text).trim().replace(/^\S+\s+\S+\s*/, "").slice(0, 500);
      if (!body) return ctx.reply("اكتب اقتراحك بعد الأمر، مثال:\n.اضافة اقتراح اضيفو لعبة جديدة");
      if (a) {
        a.db.suggestions ||= [];
        a.db.suggestions.push({ from: ctx.sender, text: body, t: Date.now() });
        if (a.db.suggestions.length > 500) a.db.suggestions.splice(0, a.db.suggestions.length - 500);
        a.save();
      }
      return ctx.reply("✅ وصل اقتراحك للمطور، شكراً لك.");
    }
  },
  {
    name: "owner-contact",
    category: "owner",
    commands: ["المطور"],
    match: text => norm(text) === "المطور",
    run: async ctx => {
      const num = OWNER_NUMBER;
      const vcard =
        "BEGIN:VCARD\n" +
        "VERSION:3.0\n" +
        `FN:RICO BOT المطور\n` +
        `TEL;type=CELL;type=VOICE;waid=${num}:+${num}\n` +
        "END:VCARD";
      return ctx.sock.sendMessage(
        ctx.jid,
        { contacts: { displayName: "المطور", contacts: [{ displayName: "المطور", vcard }] } },
        { quoted: ctx.msg }
      );
    }
  }
];
