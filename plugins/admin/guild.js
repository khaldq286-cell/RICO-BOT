// plugins/admin/guild.js — أوامر النقابة (لصاحب النقابة / الأدمن)
//   .نقابة                          ← بداية الإعداد
//   .استقبال <رابط>                 ← قروب الاستقبال
//   .اساسي <رابط>                   ← القروب الأساسي
//   .الالقاب المستخدمة + الألقاب (كل لقب في سطر)
//   .كل الالقاب | .الالقاب الجديدة
//   .تشغيل الادارة التلقائية | .ايقاف الادارة | .ادارة القروب

const { st, codeOf, LINE } = require("../../lib/guild");

const OWNER = String(process.env.RICO_OWNER_NUMBER || "24926041710").replace(/\D/g, "");
const RE = /^[.!\/#]\s*(نقابة|استقبال|اساسي|الالقاب المستخدمة|القاب مستعملة|كل الالقاب|الالقاب الجديدة|تشغيل الادارة التلقائية|ايقاف الادارة|ادارة القروب)(?:\s+([\s\S]*))?$/;

const box = (title, items) =>
  [
    "⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹👑🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅",
    "┃  *𝑹𝑰𝑪𝑶 𝑩𝑶𝑻*  ┃",
    "⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹👑🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅",
    "",
    `˹ ${title} 👑 ˼`,
    "",
    "╭─ ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ ─╮",
    items.length ? items.map((t, i) => `│  ${i + 1}.  ┄ׅ━ׄ ${t} ━ׄ┄ׅ`).join("\n") : "│  (فاضية)",
    "╰─ ⋅━ׄ━ׄ━ׄ━ׄ┄ׅ━ׄ ˹🇸🇩˼ ━ׄ┄ׅ━ׄ━ׄ━ׄ━ׄ⋅ ─╯"
  ].join("\n");

module.exports = {
  name: "guild",
  category: "admins",
  commands: ["نقابة", "استقبال", "اساسي", "الالقاب المستخدمة", "القاب مستعملة", "كل الالقاب", "الالقاب الجديدة", "تشغيل الادارة التلقائية", "ايقاف الادارة", "ادارة القروب"],
  match: text => RE.test(String(text || "").trim()),
  run: async ctx => {
    const m = RE.exec(String(ctx.text || "").trim());
    if (!m) return;
    const cmd = m[1];
    const rest = (m[2] || "").trim();
    const g = st();
    const sock = ctx.sock;
    const reply = t => ctx.reply(t);

    // صاحب البوت الفرعي = الرقم اللي متصل بيهو الـ sock، والمطور الأساسي
    const subOwner = String(sock?.user?.id || "").split(":")[0].split("@")[0].replace(/\D/g, "");
    const sender = String(ctx.sender || "").replace(/\D/g, "");
    const isOwner = sender === OWNER || (!!subOwner && sender === subOwner) || !!ctx.isOwner || !!ctx.isDev;
    if (!isOwner) return reply("🔒 الأمر ده لصاحب البوت الفرعي بس.");

    if (cmd === "نقابة") {
      g.setup = { step: "reception" };
      return reply("👑 *إعداد النقابة*\nابعت: .استقبال + رابط قروب الاستقبال");
    }

    if (cmd === "استقبال") {
      const info = await sock.groupGetInviteInfo(codeOf(rest)).catch(() => null);
      if (!info?.id) return reply("❌ الرابط مش صالح، جرب تاني.");
      g.reception = info.id;
      g.setup = { step: "main" };
      global.saveDB?.();
      return reply("✅ تمام. هات رابط القروب الأساسي: .اساسي + رابط");
    }

    if (cmd === "اساسي") {
      const info = await sock.groupGetInviteInfo(codeOf(rest)).catch(() => null);
      if (!info?.id) return reply("❌ الرابط مش صالح، جرب تاني.");
      g.main = info.id;
      g.setup = { step: "titles" };
      global.saveDB?.();
      return reply("✅ تمام. ابعت: .الالقاب المستخدمة وبعدين كل لقب في سطر");
    }

    if (cmd === "الالقاب المستخدمة" || cmd === "القاب مستعملة") {
      const lines = rest.split("\n")
        .map(s => s.replace(/\.+\s*$/, "").trim())
        .filter(s => s && !/^\.+$/.test(s));
      if (!lines.length) return reply("اكتب الألقاب في سطور بعد الأمر.");
      g.used = [...new Set([...g.used, ...lines])];
      g.all = [...new Set([...g.all, ...lines])];
      global.saveDB?.();
      return reply(`✅ اتحفظ ${lines.length} لقب. البوت هيمنع استعمالها في قروب الاستقبال.`);
    }

    if (cmd === "كل الالقاب") return reply(box("كل الألقاب", g.all));
    if (cmd === "الالقاب الجديدة") return reply(box("الألقاب الجديدة", g.newTitles));

    if (cmd === "تشغيل الادارة التلقائية") {
      if (!g.reception || !g.main) return reply("⚠️ كمّل الإعداد الأول: .نقابة");
      g.on = true;
      g.lastDaily = Date.now();
      global.saveDB?.();
      return reply("✅ تم تشغيل الادارة التلقائية.");
    }

    if (cmd === "ايقاف الادارة") {
      g.on = false;
      global.saveDB?.();
      return reply("⏹️ تم إيقاف الادارة التلقائية.");
    }

    if (cmd === "ادارة القروب") {
      return reply(
        `👑 *النقابة*\n${LINE}\n` +
        `الحالة: ${g.on ? "🟢 شغالة" : "🔴 متوقفة"}\n` +
        `الاستقبال: ${g.reception ? "✅" : "❌"}\n` +
        `الأساسي: ${g.main ? "✅" : "❌"}\n` +
        `الألقاب المستخدمة: ${g.used.length}`
      );
    }
  }
};
