// plugins/developer/index.js — لوحة المطور في RICO BOT
// في الخاص بس، ومطور بس (RICO_ADMIN_NUMBERS أو الأرقام اللي اتضافت بـ .اضافة مطور مساعد)
//
// الأوامر:
//   .لوحة المطور                    اللوحة كاملة
//   .زيادة حد التنصيب N             يزود الحد الأقصى للتنصيب
//   .تقليل حد التنصيب N             ينقص الحد الأقصى للتنصيب
//   .اضافة مطور مساعد 249xxxxxxxxx  يضيف مطور
//   .وضع الصيانة                    يقلب وضع الصيانة
//   .ايقاف وضع الصيانة              يطفي الصيانة
//   .تشغيل وضع الصيانة              يشغّل الصيانة
//   .اعلان نص                       يبعت الإعلان لكل البوتات المتصلة (في الخاص بتاعها)
//   .حظر مستخدم 249xxxxxxxxx        يحظر رقم
//   .فك حظر مستخدم 249xxxxxxxxx     يفك الحظر
//   .عرض الشكاوي                    آخر 10 شكاوي
//
// الأوامر المخفية (بتشتغل بس ما بتظهر في القائمة):
//   .ايقاف البوت عند الكل / .تشغيل البوت عند الكل / .حالة البوت عامتا

const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";
const BOX = "━━ ╼╃ ⌬〔 لوحة المطور 〕⌬ ╾✦ ━━";
const END = "╾❖ ━━";

const api = () => global.ricoDev;
const menuState = require("../menu/state");

// توحيد الكتابة للمقارنة فقط (الأطوال ما بتتغير)
const norm = s =>
  String(s || "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase();

const toLatinDigits = v => String(v).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
const phoneOf = arg => toLatinDigits(arg).replace(/\D/g, "");
const validPhone = p => p.length >= 10 && p.length <= 15 && !p.startsWith("0");

// خيارات اللوحة بالأرقام: cmd = الأمر اللي بينفذ، ask = سؤال لو محتاج إدخال
const DEV_MENU = [
  { label: "📊 حالة البوت", cmd: "حالة البوت عامتا" },
  { label: "📋 الشكاوي", cmd: "عرض الشكاوي" },
  { label: "➕ زيادة حد التنصيب", cmd: "زيادة حد التنصيب", ask: "اكتب العدد اللي تبي تزيدو، مثال: 5" },
  { label: "➖ تقليل حد التنصيب", cmd: "تقليل حد التنصيب", ask: "اكتب العدد اللي تبي تنقصو، مثال: 5" },
  { label: "👤 اضافة مطور مساعد", cmd: "اضافة مطور مساعد", ask: "اكتب رقم المطور بمفتاح الدولة، مثال: 249xxxxxxxxx" },
  { label: "🔒 تشغيل وضع الصيانة", cmd: "تشغيل وضع الصيانة" },
  { label: "🔓 ايقاف وضع الصيانة", cmd: "ايقاف وضع الصيانة" },
  { label: "📢 اعلان", cmd: "اعلان", ask: "اكتب نص الإعلان" },
  { label: "🚫 حظر مستخدم", cmd: "حظر مستخدم", ask: "اكتب الرقم اللي تبي تحظرو" },
  { label: "✅ فك حظر مستخدم", cmd: "فك حظر مستخدم", ask: "اكتب الرقم اللي تبي تفك حظرو" },
  { label: "⏸ ايقاف البوت عند الكل", cmd: "ايقاف البوت عند الكل" },
  { label: "▶️ تشغيل البوت عند الكل", cmd: "تشغيل البوت عند الكل" }
];

const panelText = a => {
  const rows = DEV_MENU.map((x, i) => `> ${i + 1}. ${x.label}`).join("\n");
  return (
    `${BOX}\n` +
    `> ├─ 📶 البوتات المتصلة : ${a.connectedCount()}\n` +
    `> └─ 🧮 الحد الأقصى للتنصيب : ${a.effectiveLimit()}\n` +
    `${END}\n` +
    `✦ *اختار رقم* ✦\n` +
    `${rows}\n` +
    `${END}\n` +
    `> اكتب الرقم وأنا أنفذ ✦\n` +
    `> ⦂ RICO BOT ╷`
  );
};

// كل أمر: اسمه (بعد التوحيد)، والدالة، وهل بيظهر في القائمة
const COMMANDS = [
  {
    name: "لوحة المطور",
    show: true,
    run: (ctx, a, arg, ctxKey) => {
      return ctx.reply(panelText(a)).then(res => {
        menuState.set(ctxKey, { kind: "dev", items: DEV_MENU, msgId: res?.key?.id });
        return res;
      });
    }
  },
  {
    name: "زيادة حد التنصيب",
    show: true,
    run: (ctx, a, arg) => {
      const n = parseInt(toLatinDigits(arg), 10);
      if (!Number.isFinite(n) || n <= 0) return ctx.reply("اكتب العدد، مثال:\n.زيادة حد التنصيب 5");
      a.db.installAdjust += n;
      a.save();
      return ctx.reply(`✅ الحد الأقصى للتنصيب الآن: ${a.effectiveLimit()}`);
    }
  },
  {
    name: "تقليل حد التنصيب",
    show: true,
    run: (ctx, a, arg) => {
      const n = parseInt(toLatinDigits(arg), 10);
      if (!Number.isFinite(n) || n <= 0) return ctx.reply("اكتب العدد، مثال:\n.تقليل حد التنصيب 5");
      a.db.installAdjust -= n;
      a.save();
      return ctx.reply(`✅ الحد الأقصى للتنصيب الآن: ${a.effectiveLimit()}`);
    }
  },
  {
    name: "اضافة مطور مساعد",
    show: true,
    run: (ctx, a, arg) => {
      const p = phoneOf(arg);
      if (!validPhone(p)) return ctx.reply("ادخل الرقم بمفتاح الدولة، مثال:\n.اضافة مطور مساعد 249××××××××××");
      if (!a.db.devs.includes(p)) a.db.devs.push(p);
      a.save();
      return ctx.reply(`✅ تمت إضافة المطور المساعد ${p}`);
    }
  },
  {
    name: "وضع الصيانة",
    show: true,
    run: (ctx, a) => {
      a.db.maintenance = !a.db.maintenance;
      a.save();
      return ctx.reply(a.db.maintenance ? "🛠 تم تفعيل وضع الصيانة" : "✅ تم إيقاف وضع الصيانة");
    }
  },
  {
    name: "ايقاف وضع الصيانة",
    show: true,
    run: (ctx, a) => {
      a.db.maintenance = false;
      a.save();
      return ctx.reply("✅ تم إيقاف وضع الصيانة");
    }
  },
  {
    name: "تشغيل وضع الصيانة",
    show: true,
    run: (ctx, a) => {
      a.db.maintenance = true;
      a.save();
      return ctx.reply("🛠 تم تفعيل وضع الصيانة");
    }
  },
  {
    name: "اعلان",
    show: true,
    run: async (ctx, a, arg) => {
      const text = String(arg || "").trim().slice(0, 2000);
      if (!text) return ctx.reply("اكتب نص الإعلان بعد الأمر، مثال:\n.اعلان البوت رجع يشتغل");
      const sent = await a.announce(text);
      return ctx.reply(`✅ تم إرسال الإعلان لـ ${sent} بوت متصل`);
    }
  },
  {
    name: "حظر مستخدم",
    show: true,
    run: (ctx, a, arg) => {
      const p = phoneOf(arg);
      if (!validPhone(p)) return ctx.reply("ادخل الرقم، مثال:\n.حظر مستخدم 249××××××××××");
      if (!a.db.bannedUsers.includes(p)) a.db.bannedUsers.push(p);
      a.save();
      return ctx.reply(`✅ تم حظر ${p}`);
    }
  },
  {
    name: "فك حظر مستخدم",
    show: true,
    run: (ctx, a, arg) => {
      const p = phoneOf(arg);
      if (!validPhone(p)) return ctx.reply("ادخل الرقم، مثال:\n.فك حظر مستخدم 249××××××××××");
      a.db.bannedUsers = a.db.bannedUsers.filter(x => x !== p);
      a.save();
      return ctx.reply(`✅ تم فك حظر ${p}`);
    }
  },
  {
    name: "عرض الشكاوي",
    show: true,
    run: (ctx, a) => {
      const last = a.db.complaints.slice(-10).reverse();
      if (!last.length) return ctx.reply("ما في شكاوي لسه ✅");
      return ctx.reply(
        `*⪩ الشكاوي ↯ •*\n${LINE}\n\n` +
        last.map((c, i) => `${i + 1}. ${c.from} — ${c.text}`).join("\n") +
        `\n\n${LINE}\n> ⦂ RICO BOT ╷`
      );
    }
  },
  {
    name: "ايقاف البوت عند الكل",
    show: false,
    run: (ctx, a) => {
      a.db.paused = true;
      a.save();
      return ctx.reply("⏸ تم إيقاف البوت عند الكل، المطور بس اللي يقدر يستخدمه.");
    }
  },
  {
    name: "تشغيل البوت عند الكل",
    show: false,
    run: (ctx, a) => {
      a.db.paused = false;
      a.save();
      return ctx.reply("▶️ البوت شغال عند الكل.");
    }
  },
  {
    name: "حالة البوت عامتا",
    show: false,
    run: (ctx, a) =>
      ctx.reply(
        `*⪩ حالة البوت عامتاً ↯ •*\n${LINE}\n\n` +
        `📶 المتصلون: ${a.connectedCount()}\n` +
        `⏸ الإيقاف عند الكل: ${a.db.paused ? "متوقف" : "شغال"}\n` +
        `🛠 الصيانة: ${a.db.maintenance ? "مفعّلة" : "متوقفة"}\n` +
        `🧮 الحد الأقصى: ${a.effectiveLimit()}\n` +
        `⏳ التشغيل: ${a.uptime()}\n\n${LINE}\n> ⦂ RICO BOT ╷`
      )
  }
];

// يرجّع الأمر اللي الرسالة بتبدأ بيهو، ومعاه باقي النص (بالكتابة الأصلية)
function matchOf(text) {
  const raw = String(text || "").trim().replace(/^[.!\/#]/, "").replace(/\s+/g, " ");
  const n = norm(raw);
  for (const cmd of COMMANDS) {
    const key = norm(cmd.name);
    if (n === key || n.startsWith(key + " ")) {
      return { cmd, arg: raw.slice(cmd.name.length).trim() };
    }
  }
  return null;
}

module.exports = {
  name: "developer",
  category: "developer",
  dev: true,
  commands: COMMANDS.filter(c => c.show).map(c => c.name), // للعرض في القائمة

  match: text => !!matchOf(text),

  async run(ctx) {
    if (ctx.isGroup) return ctx.reply("لوحة المطور في الخاص بس 🔒");
    const hit = matchOf(ctx.text);
    if (!hit) return;
    const a = api();
    if (!a) return ctx.reply("لوحة المطور غير جاهزة حالياً.");
    return hit.cmd.run(ctx, a, hit.arg, `${ctx.jid}|${ctx.sender}`);
  }
};
