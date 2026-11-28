// plugins/subbots/manage.js — إدارة البوتات الفرعية في RICO BOT
//
// الأوامر:
//   .بوتات                       قائمة البوتات الفرعية وحالتها
//   .احصائيات_فرعي               إحصائيات مختصرة (مطور)
//   .فرعي_حذف رقم | all          حذف بوت فرعي أو كلها (مطور)
//   .فولو رابط_القناة            متابعة قناة من كل البوتات المتصلة
//   .رياكت رابط_المنشور | ايموجي تفاعل على منشور قناة من كل البوتات المتصلة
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

const bots_ = {
  name: "subbots-list",
  category: "subbots",
  commands: ["بوتات", "subbots"],
  run: async ctx => {
    const list = api()?.list() || [];
    if (!list.length) return ctx.reply("مفيش بوتات فرعية مسجلة حالياً.");

    const connected = list.filter(b => b.connected).length;
    const rows = list.map((b, i) =>
      `*${i + 1}.* ${b.name || "بدون اسم"}\n` +
      `   📱 ${b.phone}\n` +
      `   📡 ${b.connected ? "متصل 🟢" : "غير متصل 🔴"}\n` +
      `   💬 الرسائل: ${b.messages}`
    ).join("\n\n");

    return ctx.reply(panel("البوتات الفرعية", `إجمالي: ${list.length} | متصل: ${connected}\n\n${rows}`));
  }
};

const stats_ = {
  name: "subbots-stats",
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

const react_ = {
  name: "subbots-react",
  category: "subbots",
  commands: ["رياكت"],
  run: async ctx => {
    const a = api();
    if (!a) return ctx.reply(NO_API);
    const body = ctx.text.replace(/^[.!\/#]\S+\s*/, "").trim();
    if (!body) return ctx.reply("طريقة الاستخدام:\n.رياكت https://whatsapp.com/channel/CODE/ID | ❤️");

    const [urlPart, emojiPart] = body.split("|").map(p => p.trim());
    const emoji = emojiPart || "❤️";
    const m = (urlPart || "").match(CHANNEL_RE);
    if (!m || !m[2]) return ctx.reply("رابط غير صالح، لازم يكون رابط منشور القناة: https://whatsapp.com/channel/CODE/ID");
    const code = m[1];
    const serverId = m[2];

    const list = a.list();
    if (!list.length) return ctx.reply("مفيش بوتات فرعية مسجلة.");

    const status = await ctx.reply(`⏳ جاري التفاعل بـ ${emoji} من ${list.length} حساب...`);
    const results = [];
    for (const b of list) {
      const sock = a.socket(b.phone);
      if (!sock) { results.push({ phone: b.phone, ok: false, err: "غير متصل" }); continue; }
      try {
        const meta = await sock.newsletterMetadata("invite", code);
        await sock.newsletterReactMessage(meta.id, serverId, emoji);
        results.push({ phone: b.phone, ok: true });
      } catch (e) {
        results.push({ phone: b.phone, ok: false, err: e.message });
      }
    }

    const ok = results.filter(r => r.ok).length;
    const details = results.map(r => (r.ok ? `✅ ${r.phone}` : `❌ ${r.phone} — ${r.err}`)).join("\n");
    const report = panel("نتيجة التفاعل",
      `القناة: ${code}\nالإيموجي: ${emoji}\nنجح: ${ok} | فشل: ${results.length - ok} | الإجمالي: ${results.length}\n\n${details}`);
    await showReport(ctx, status.key, report);
  }
};

module.exports = [bots_, stats_, remove_, follow_, react_];
