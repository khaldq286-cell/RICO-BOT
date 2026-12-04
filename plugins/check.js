// .فحص: تقرير سريع. لو عملت ريبلاي على رسالة، يفحص المستخدم الآخر (من شكل ID رسالته)
const pkg = require("../package.json");

const LIB_NAME = "Baileys";
const LIB_VERSION = (pkg.dependencies || {})["@whiskeysockets/baileys"] || "غير معروف";

// Baileys بتولد IDs للرسائل بالشكل 3EB0 + حروف (حسب توثيق Baileys)
const BAILEYS_ID_PREFIX = "3EB0";

// نوع الجهاز من بداية الـID (تخمين، مش أكيد)
function deviceFromId(id) {
  if (!id) return "غير معروف";
  if (id.startsWith("3A")) return "آيفون (iOS)";
  if (id.startsWith("3E")) return "ويب أو ديسكتوب";
  if (/^\d+$/.test(id)) return "أندرويد";
  return "غير معروف";
}

// الرسالة اللي عملت عليها ريبلاي: الـID بتاعها والمرسل الأصلي
function quotedInfo(msg) {
  const inner = Object.values(msg?.message || {}).find(v => v && typeof v === "object" && v.contextInfo);
  const ci = inner?.contextInfo;
  if (!ci?.stanzaId) return null;
  return { id: ci.stanzaId, sender: ci.participant || "" };
}

module.exports = {
  name: "check",
  category: "tools",
  commands: ["فحص"],
  match: text => /^[.!\/#]?\s*فحص\s*$/.test(String(text || "").trim()),
  run: async ctx => {
    // في القروب بدون ريبلاي: فحص القروب (البوتات)، وبالريبلاي: معلومات المستخدم الآخر
    if (ctx.isGroup && !quotedInfo(ctx.msg)) return require("./admin/botguard").scanGroup(ctx);
    const me = ctx.sock?.user || {};
    const user = ctx.msg?.pushName || "غير معروف";
    const botName = me.name || "غير معروف";
    const deviceNum = String(me.id || "").split(":")[1]?.split("@")[0];
    const deviceType = deviceNum ? `جهاز رقم ${deviceNum}` : "غير معروف";

    let text =
      `╭━━━ ⌬〔 فحص البوت 〕⌬ ━━━╮\n\n` +
      `👤 المستخدم: ${user}\n` +
      `📚 نوع المكتبة: ${LIB_NAME} ${LIB_VERSION}\n` +
      `📱 عدد الأجهزة المرتبطة: غير متاح من واتساب\n` +
      `🖥️ نوع الجهاز: ${deviceType}\n` +
      `🤖 اسم البوت: ${botName}\n`;

    const q = quotedInfo(ctx.msg);
    if (q) {
      const lib = q.id.startsWith(BAILEYS_ID_PREFIX)
        ? `${LIB_NAME} (تخمين من شكل ID الرسالة)`
        : "غير معروف";
      text +=
        `\n━━ ⌬〔 المستخدم الآخر 〕⌬ ━━\n\n` +
        `👤 المرسل: ${q.sender ? q.sender.split("@")[0] : "غير معروف"}\n` +
        `📚 المكتبة اللي شغال بيها: ${lib}\n` +
        `🖥️ نوع الجهاز (تخمين): ${deviceFromId(q.id)}\n`;
    }

    text += `\n╰─⟡ 𝐑𝐈𝐂𝐎 𝐁𝐎𝐓 ⟡─╯`;
    return ctx.reply(text);
  }
};
