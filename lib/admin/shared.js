// plugins/subbots/manage.js — إدارة البوتات الفرعية في RICO BOT
//
// الأوامر:
//   .معلومات بوتي               معلومات البوت الفرعي بتاعك
//   .متين ربط رقمو              تاريخ ربط رقمك
//   .احصائيات_فرعي               إحصائيات مختصرة (مطور)
//   .فرعي_حذف رقم | all          حذف بوت فرعي أو كلها (مطور)
//   .فولو رابط_القناة            متابعة قناة من كل البوتات المتصلة
// (التفاعل على المنشورات بقى من لوحة المطور)
//
// ملاحظة: أمر الإذاعة (.اذاعه) ما موجود هنا عمداً.

const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";
const panel = (title, body) => `*⪩ ${title} ↯ •*\n${LINE}\n\n${body}\n\n${LINE}\n> ⦂ RICO BOT ╷`;
const api = () => global.ricoSubBots;
const NO_API = "نظام البوتات الفرعية غير جاهز حالياً.";

const CHANNEL_RE = /whatsapp\.com\/channel\/([A-Za-z0-9]+)(?:\/(\d+))?/;

// يعدّل رسالة الحالة لو أمكن، وإلا يرسل رسالة جديدة
async function showReport(ctx, statusKey, text) {
  try {
    await ctx.sock.sendMessage(ctx.jid, { text, edit: statusKey });
  } catch {
    await ctx.reply(text);
  }
}

const stats_ = {
  name: "subbots-stats",
  hidden: true,
  category: "subbots",
  dev: true,
  commands: ["احصائيات_فرعي"],
  run: async ctx => {
    const list = api()?.list() || [];
    const limit = api()?.limit() ?? 0;
    const total = list.length;
    const connected = list.filter(b => b.connected).length;
    const messages = list.reduce((n, b) => n + (b.messages || 0), 0);
    const status = total >= limit ? "🔴 ممتلئ" : "🟢 متاح";
    return ctx.reply(panel("إحصائيات البوتات الفرعية",
      `الإجمالي: ${total}\n` +
      `متصل: ${connected}\n` +
      `متوقف: ${total - connected}\n` +
      `الرسائل: ${messages}\n` +
      `الحد الأقصى: ${limit}\n` +
      `الحالة: ${status}`
    ));
  }
};

const remove_ = {
  name: "subbots-remove",
  hidden: true,
  category: "subbots",
  dev: true,
  commands: ["فرعي_حذف"],
  run: async ctx => {
    const a = api();
    if (!a) return ctx.reply(NO_API);
    const target = ctx.args.join("").replace(/\D/g, "");
    const raw = ctx.args.join(" ").trim().toLowerCase();
    if (!raw) {
      return ctx.reply("طريقة الاستخدام:\n.فرعي_حذف 249xxxxxxxxx\n.فرعي_حذف all");
    }

    const list = a.list();
    if (!list.length) return ctx.reply("مفيش بوتات فرعية.");

    if (raw === "all") {
      let deleted = 0;
      for (const b of list) {
        try { if (a.remove(b.phone)) deleted++; } catch (e) { console.error("SUB DELETE", b.phone, e.message); }
      }
      return ctx.reply(panel("نتيجة الحذف", `تم حذف ${deleted} من أصل ${list.length}`));
    }

    const bot = list.find(b => b.phone === target);
    if (!bot) return ctx.reply(`مفيش بوت فرعي بالرقم ${target || raw}`);
    a.remove(bot.phone);
    return ctx.reply(panel("تم الحذف", `الاسم: ${bot.name || "بدون اسم"}\nالرقم: ${bot.phone}`));
  }
};

const follow_ = {
  name: "subbots-follow",
  hidden: true,
  category: "subbots",
  commands: ["فولو"],
  run: async ctx => {
    const a = api();
    if (!a) return ctx.reply(NO_API);
    const url = ctx.args.join(" ").trim();
    if (!url) return ctx.reply("طريقة الاستخدام:\n.فولو https://whatsapp.com/channel/CODE");

    const m = url.match(CHANNEL_RE);
    if (!m) return ctx.reply("رابط غير صالح، مثال: https://whatsapp.com/channel/CODE");
    const code = m[1];

    const list = a.list();
    if (!list.length) return ctx.reply("مفيش بوتات فرعية مسجلة.");

    const status = await ctx.reply(`⏳ جاري المتابعة من ${list.length} حساب...`);
    const results = [];
    for (const b of list) {
      const sock = a.socket(b.phone);
      if (!sock) { results.push({ phone: b.phone, ok: false, err: "غير متصل" }); continue; }
      try {
        const meta = await sock.newsletterMetadata("invite", code);
        await sock.newsletterFollow(meta.id);
        results.push({ phone: b.phone, ok: true });
      } catch (e) {
        results.push({ phone: b.phone, ok: false, err: e.message });
      }
    }

    const ok = results.filter(r => r.ok).length;
    const details = results.map(r => (r.ok ? `✅ ${r.phone}` : `❌ ${r.phone} — ${r.err}`)).join("\n");
    const report = panel("نتيجة المتابعة",
      `القناة: ${code}\nنجح: ${ok} | فشل: ${results.length - ok} | الإجمالي: ${results.length}\n\n${details}`);
    await showReport(ctx, status.key, report);
  }
};

const senderPhone = ctx => String(ctx.sender || "").split("@")[0].replace(/\D/g, "");
const fmtDate = t => t ? new Date(t).toLocaleString("ar-SD", { timeZone: "Africa/Khartoum" }) : "غير معروف";

// .معلومات بوتي  (البوت الفرعي اللي رقمه هو رقم اللي كتب الأمر)
const info_ = {
  name: "subbots-info",
  category: "subbots",
  commands: ["معلومات بوتي"],
  match: text => /^[.!\/#]?\s*معلومات\s+بوتي\s*$/.test(String(text || "").trim()),
  run: async ctx => {
    const bot = (api()?.list() || []).find(b => b.phone === senderPhone(ctx));
    if (!bot) return ctx.reply("رقمك ما مربوط كبوت فرعي. اكتب .تنصيب 249xxxxxxxxx");
    return ctx.reply(panel("معلومات بوتك",
      `الاسم: ${bot.name || "بدون اسم"}\n` +
      `الرقم: ${bot.phone}\n` +
      `الحالة: ${bot.connected ? "متصل 🟢" : "غير متصل 🔴"}\n` +
      `الرسائل: ${bot.messages}\n` +
      `تاريخ الربط: ${fmtDate(bot.linkedAt)}`
    ));
  }
};

// .متين ربط رقمو  (تاريخ ربط البوت الفرعي)
const linked_ = {
  name: "subbots-linked",
  category: "subbots",
  commands: ["متين ربط رقمو"],
  match: text => /^[.!\/#]?\s*متين\s+ربط\s+رقمو\s*$/.test(String(text || "").trim()),
  run: async ctx => {
    const bot = (api()?.list() || []).find(b => b.phone === senderPhone(ctx));
    if (!bot) return ctx.reply("رقمك ما مربوط كبوت فرعي. اكتب .تنصيب 249xxxxxxxxx");
    return ctx.reply(panel("ربط الرقم", `الرقم: ${bot.phone}\nتاريخ الربط: ${fmtDate(bot.linkedAt)}`));
  }
};

// .قطع الاتصال 249xxxxxxxxx  (مطور بس، ومخفي من القائمة، والبوتات الفرعية بتتدار من لوحة المطور)
const disc_ = {
  name: "subbots-disconnect",
  hidden: true,
  category: "subbots",
  dev: true,
  commands: ["قطع الاتصال"],
  match: text => /^[.!\/#]?\s*قطع\s+الاتصال(?:\s|$)/.test(String(text || "")),
  run: async ctx => {
    const a = api();
    if (!a) return ctx.reply(NO_API);
    const rest = String(ctx.text || "").replace(/^[.!\/#]?\s*قطع\s+الاتصال/, "");
    const target = rest.replace(/\D/g, "");
    if (!target) return ctx.reply("طريقة الاستخدام:\n.قطع الاتصال 249xxxxxxxxx");
    if (!a.disconnect(target)) return ctx.reply(`مفيش بوت فرعي متصل بالرقم ${target}`);
    return ctx.reply(panel("تم قطع الاتصال", `الرقم: ${target}`));
  }
};

module.exports = [stats_, remove_, follow_, info_, linked_, disc_];
