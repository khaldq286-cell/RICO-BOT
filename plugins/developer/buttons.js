// plugins/developer/buttons.js — تجربة الأزرار التفاعلية في واتساب (للمطور بس، في الخاص)
//
// الأمر: .زر تجربة   → يبعت رسالة فيها أزرار
// لو الزرار ظهر وضغطت عليهو، البوت بيرد: "ضغطت: <الزر>"
//
// ملاحظة: الأزرار التفاعلية في Baileys ما مضمونة لكل الحسابات.
// لو ما ظهرت الأزرار، بنرجع للوحة النص.

const DEV_BUTTONS = [
  { id: "dev_stats", text: "📊 الإحصائيات" },
  { id: "dev_announce", text: "📢 الإعلانات" },
  { id: "dev_maint", text: "🔒 الصيانة" }
];

// لو الرسالة رد على زر: نرجّع رقم الزر، وإلا null
function tappedId(msg) {
  const inter = msg?.message?.interactiveResponseMessage;
  const native = inter?.nativeFlowResponseMessage?.paramsJson;
  if (native) {
    try {
      return JSON.parse(native).id || null;
    } catch {
      return null;
    }
  }
  return msg?.message?.buttonsResponseMessage?.selectedButtonId || null;
}

module.exports = {
  name: "dev-buttons-test",
  category: "owner",
  dev: true,
  match: (text, ctx) => {
    if (ctx?.isGroup) return false;
    if (tappedId(ctx?.msg)) return true;
    return /^[.!\/#]زر(\s+تجربه|\s+تجربة)?$/.test(String(text || "").trim());
  },

  async run(ctx) {
    const tapped = tappedId(ctx.msg);
    if (tapped) {
      const label = DEV_BUTTONS.find(b => b.id === tapped)?.text || tapped;
      return ctx.reply(`✅ ضغطت: ${label}`);
    }

    await ctx.sock.sendMessage(
      ctx.jid,
      {
        text: "*⪩ تجربة الأزرار ↯ •*\nاختار زر من تحت 👇",
        footer: "RICO BOT",
        interactiveButtons: DEV_BUTTONS.map(b => ({
          name: "quick_reply",
          buttonParamsJson: JSON.stringify({ display_text: b.text, id: b.id })
        }))
      },
      { quoted: ctx.msg }
    );
  }
};
