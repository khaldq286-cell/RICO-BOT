// plugins/game/instant.js — ألعاب فورية (ما تحتاج رد من اللاعب)
//   .روليت   ← البوت يلف الروليت ويعلن النتيجة
//   .حظي     ← حظك الليلة
//   .الصراحة ← سؤال صراحة عشوائي
//   .الملك   ← البوت يختار ملك القروب (قروبات بس)

const LINE = "━━━━━━━━━━━━━━━";

const ROULETTE = [
  "🔴 أحمر", "⚫ أسود", "🟢 أخضر", "🔴 أحمر", "⚫ أسود", "🔴 أحمر", "⚫ أسود", "🔴 أحمر", "⚫ أسود", "🟢 أخضر"
];

const FORTUNES = [
  "حظك الليلة ممتاز، اطلب اللي في بالك 🌟",
  "يوم هادي، ركّز على شغلك وما تستعجل 🌿",
  "فيه خبر حلو في الطريق إليك 📩",
  "بعض الناس بيحاولو يعطلوك، لكن حظك أقوى 💪",
  "ابتسم، الحظ قريب منك اليوم 😊",
  "الليلة مناسبة لتعمل شي جديد 🚀",
  "ما فيه حظ اليوم، خلي الكلام لبكرة 😅",
  "قلبك بيعرف الطريق، سمع نصيحتو 💛"
];

const TRUTH_QUESTIONS = [
  "آخر مرة كذبت فيها على صاحبك كانت في شنو؟",
  "أكتر حاجة بتخاف منها في الدنيا؟",
  "لو تقدر تغير حاجة واحدة في حياتك، شنو هي؟",
  "أكتر شخص بتحبو في القروب مين؟ (بس بصراحة)",
  "آخر مرة بكيت كانت ليه؟",
  "شي ما قلتو لحد قبل كدا؟",
  "أكتر شي بتندم عليهو؟",
  "لو تقدر تعيش يوم واحد بدون موبايل، بتعملو شنو؟"
];

const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// يطابق الاسم بعد الزخرفة أو المسافات
function matchName(text, names) {
  const t = String(text || "").trim().replace(/^[.!\/#]\s*/, "").replace(/\s+/g, " ");
  return names.includes(t);
}

module.exports = {
  name: "game-instant",
  category: "games",
  commands: ["روليت", "حظي", "الصراحة", "الملك"],
  match: (text) => matchName(text, ["روليت", "حظي", "الصراحة", "الملك"]),
  run: async ctx => {
    const cmd = String(ctx.text || "").trim().replace(/^[.!\/#]\s*/, "").replace(/\s+/g, " ");

    if (cmd === "روليت") {
      const result = pick(ROULETTE);
      return ctx.reply(`🎡 *الروليت لفّ...*\n${LINE}\nالنتيجة: ${result}\n${LINE}`);
    }

    if (cmd === "حظي") {
      return ctx.reply(`🍀 *حظك الليلة*\n${LINE}\n${pick(FORTUNES)}`);
    }

    if (cmd === "الصراحة") {
      return ctx.reply(`🗣️ *الصراحة*\n${LINE}\n${pick(TRUTH_QUESTIONS)}\n\nجاوب بصدق 👇`);
    }

    if (cmd === "الملك") {
      if (!ctx.isGroup) return ctx.reply("👑 الأمر ده للقروبات بس.");
      const meta = await ctx.sock.groupMetadata(ctx.jid).catch(() => null);
      const members = (meta?.participants || []).map(p => p.id).filter(Boolean);
      if (!members.length) return ctx.reply("ما قدرت أجيب أعضاء القروب 🙏");
      const king = pick(members);
      const num = String(king).split("@")[0].split(":")[0];
      return ctx.sock.sendMessage(ctx.jid, {
        text: `👑 *ملك القروب اليوم*\n${LINE}\n@${num} 👑`,
        mentions: [king]
      }, { quoted: ctx.msg });
    }
  }
};
