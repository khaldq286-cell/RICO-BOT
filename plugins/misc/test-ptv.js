// plugins/misc/test-ptv.js — أمر .تست: يبعت الفيديو الثابت (plugins/misc/assets/test.mp4) في كل مرة
// الفيديو بيتبعت كفيديو عادي عشان الأبعاد (720x1280) ما تتقص.

const fs = require("fs");
const path = require("path");

const VIDEO = path.join(__dirname, "assets", "test.mp4");

module.exports = {
  name: "test-ptv",
  category: "misc",
  commands: ["تست"],
  match: text => /^[.!\/#]\s*تست\s*$/.test(String(text || "").trim()),
  run: async ctx => {
    try {
      const video = fs.readFileSync(VIDEO);
      await ctx.sock.sendMessage(ctx.jid, { video, caption: "تست ✅" }, { quoted: ctx.msg });
    } catch (e) {
      console.error("TEST VIDEO ERROR", e.message);
      await ctx.reply("❌ ما قدرت أبعت الفيديو.");
    }
  }
};
