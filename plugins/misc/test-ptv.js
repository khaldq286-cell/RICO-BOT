// plugins/misc/test-ptv.js — أمر .تست: يبعت الفيديو الدائري (plugins/misc/test-round.mp4) في كل مرة
// الفيديو مربع 480x480 عشان يطلع دائري، وبيتبعت كرسالة جديدة (مش إعادة توجيه).

const fs = require("fs");
const path = require("path");

const VIDEO = path.join(__dirname, "test-round.mp4");

module.exports = {
  name: "test-ptv",
  category: "misc",
  commands: ["تست"],
  match: text => /^[.!\/#]\s*تست\s*$/.test(String(text || "").trim()),
  run: async ctx => {
    try {
      const video = fs.readFileSync(VIDEO);
      await ctx.sock.sendMessage(ctx.jid, { video, ptv: true });
    } catch (e) {
      console.error("TEST VIDEO ERROR", e.message);
      await ctx.reply("❌ ما قدرت أبعت الفيديو.");
    }
  }
};
