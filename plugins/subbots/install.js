// plugins/subbots/install.js — أمر .تنصيب (ربط بوت فرعي برقم الهاتف)
//
// الأمر: .تنصيب 249xxxxxxxxx
// يتقبل في الخاص والقروب. كود الاقتران بيظهر في نفس المكان اللي اتطلب منو،
// وبعد نجاح الربط رسالة الترحيب بتتبعت لنفس المكان (من البوت الرئيسي).

const { card, field } = require("../../lib/style");

const USAGE = ".تنصيب 249xxxxxxxxx";
const menuCard = () => card("نظام تنصيب البوتات الفرعية 🤖", [
  field("الحالة", "🟢", "جاهز للاستخدام"),
  field("الأمر", "📌", USAGE),
  field("الطريقة", "💡", "اكتب الأمر ومعاه رقمك مع رمز الدولة، من غير صفر ومن غير +"),
  field("مثال", "⭐", ".تنصيب 249123456789"),
]);
const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";
const COOLDOWN_MS = 60 * 1000;
const cooldown = new Map(); // sender -> آخر وقت طلب

const toLatinDigits = v => String(v).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));

module.exports = {
  name: "subbots-install",
  category: "subbots",
  commands: ["تنصيب"],
  run: async ctx => {
    const api = global.ricoSubBots;
    if (!api) return ctx.reply("نظام التنصيب غير جاهز حالياً.");

    const digits = toLatinDigits(ctx.args.join("")).replace(/\D/g, "");
    if (!digits) return ctx.reply(menuCard());
    if (digits.startsWith("0") || digits.length < 10 || digits.length > 15) {
      return ctx.reply(card("رقم غير صحيح ❌", [
        field("السبب", "⚠️", "اكتب الرقم بمفتاح الدولة، من غير صفر ومن غير +"),
        field("مثال", "⭐", ".تنصيب 249123456789"),
      ]));
    }

    const wait = Math.ceil(((cooldown.get(ctx.sender) || 0) + COOLDOWN_MS - Date.now()) / 1000);
    if (!ctx.isAdmin && wait > 0) {
      return ctx.reply(card("استنى شوية ⏳", [field("المتبقي", "⏱️", `${wait} ثانية`)]));
    }
    cooldown.set(ctx.sender, Date.now());

    await ctx.reply(card("توليد الكود ⏳", [field("الحالة", "🔄", "جاري توليد الكود...")]));
    try {
      const code = await api.pairNumber(digits, { jid: ctx.jid, sock: ctx.sock });
      const shown = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
      await ctx.reply(card("كود الربط 🔐", [
        field("الخطوات", "📱", "واتساب ← الأجهزة المرتبطة ← ربط برقم الهاتف"),
        field("المهلة", "⏰", "دقيقتين بس"),
      ]));
      await ctx.sock.sendMessage(ctx.jid, { text: shown });
    } catch (e) {
      if (e instanceof api.PairError) return ctx.reply(card("تعذر الربط ❌", [field("السبب", "⚠️", e.message)]));
      console.error("PAIR ERROR", e.message);
      await ctx.reply(card("تعذر الربط ❌", [field("السبب", "⚠️", "حاول مرة تانية بعد شوية")]));
    }
  }
};
