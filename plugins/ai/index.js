// plugins/ai/index.js — قسم الذكاء الاصطناعي في RICO BOT
//
// الأوامر:
//   .ai سؤالك                → رد ذكي على أي سؤال
//   .ai بحث الموضوع          → بحث وشرح مفصل
//   .ai شخصية ميسي           → نبذة عن شخصية (قديمة أو مشهورة)
//   .ai تلخيص [نص]           → تلخيص (أو رد على رسالة واكتب .ai تلخيص)
//   .ai صياغة [نص]           → إعادة كتابة وتحسين الصياغة
//   .ai تشغيل / .ai ايقاف    → المحادثة الطبيعية بدون أوامر (لصاحب البوت بس)
//
// المزودات (كل واحد ملف لوحده):
//   claude.js     الذكاء الاصطناعي (يحتاج ANTHROPIC_API_KEY، والموديل من AI_MODEL)
//   wikipedia.js  نبذة الشخصيات والبحث بدون مفتاح
// المحادثة الطبيعية: في الخاص بيرد على أي رسالة، وفي القروبات بيرد بس لو
// منشنوه أو ردوا على رسالتو. وبتقف لو في لعبة شغالة في المحادثة (global.ricoGames).

const { CMD_RE, normAr, quotedText, naturalChatOn, settingsOf, writeSetting, panel } = require("./common");
// لو GEMINI_API_KEY موجود نستخدم Gemini، وإلا Claude
const claude = process.env.GEMINI_API_KEY ? require("./gemini") : require("./claude");
const wikipedia = require("./wikipedia");
const history = require("./history");
const { TASKS, help } = require("./tasks");

const MAX_INPUT = 2000;
const COOLDOWN_MS = 3000;
const cooldown = new Map();

module.exports = {
  name: "ai",
  category: "ai",
  commands: ["ai"], // للعرض في القائمة

  match(text, ctx) {
    const t = String(text || "").trim();
    if (CMD_RE.test(t)) return true;
    if (/^[.!\/#]/.test(t)) return false;
    if (t.length < 2) return false;
    return naturalChatOn(ctx);
  },

  async run(ctx) {
    const raw = String(ctx.text || "").trim();
    const isCmd = CMD_RE.test(raw);
    const settings = settingsOf(ctx.sock);

    if (isCmd && settings.mode === "private" && !ctx.isAdmin) return;

    // فاصل بين الطلبات
    const now = Date.now();
    if (now - (cooldown.get(ctx.sender) || 0) < COOLDOWN_MS) return;
    cooldown.set(ctx.sender, now);
    if (cooldown.size > 2000) cooldown.clear();

    const arg = isCmd ? raw.replace(CMD_RE, "").trim() : raw;

    // تشغيل وإيقاف المحادثة الطبيعية
    if (isCmd && /^(?:تشغيل|on)$/i.test(arg)) {
      if (!ctx.isAdmin) return ctx.reply("التشغيل والإيقاف لصاحب البوت بس 🔒");
      writeSetting(ctx.sock, "aiChat", true);
      return ctx.reply("✅ تم تشغيل الذكاء الاصطناعي، بقدر أرد على أي رسالة من غير أوامر.");
    }
    if (isCmd && /^(?:ايقاف|إيقاف|off)$/i.test(arg)) {
      if (!ctx.isAdmin) return ctx.reply("التشغيل والإيقاف لصاحب البوت بس 🔒");
      writeSetting(ctx.sock, "aiChat", false);
      return ctx.reply("⛔ تم إيقاف المحادثة الطبيعية. لسه بتقدر تستخدم .ai سؤالك");
    }

    if (!claude.hasKey()) {
      // من غير مفتاح: الشخصيات والبحث يجيبوا نبذة من ويكيبيديا
      if (isCmd) {
        const m = /^(?:شخصيه|نبذه|بحث|ابحث)(?=\s|$)/.exec(normAr(arg));
        if (m) {
          const topic = arg.slice(m[0].length).trim();
          if (!topic) return ctx.reply("اكتب اسم الشخصية أو الموضوع بعد الأمر، مثال:\n.ai شخصية ميسي");
          return ctx.reply(await wikipedia.summary(topic));
        }
      }
      return ctx.reply("الذكاء الاصطناعي غير مفعل حالياً. أوامر الشخصيات والبحث شغالة بدون مفتاح، جرب: .ai شخصية اسم");
    }

    let prompt = arg.slice(0, MAX_INPUT);
    let useHistory = true;

    // مهام خاصة: تلخيص، صياغة، شخصية، بحث
    if (isCmd) {
      const body = normAr(arg);
      for (const task of TASKS) {
        const m = task.re.exec(body);
        if (!m) continue;

        const text = arg.slice(m[0].length).trim() || quotedText(ctx.msg);
        if (task.needsText && !text) {
          return ctx.reply("اكتب النص بعد الأمر، أو رد على الرسالة المطلوبة.\n\n" + help());
        }
        prompt = task.build(text.slice(0, MAX_INPUT));
        useHistory = false;
        break;
      }

      // .ai بدون أي كلام: لو رد على رسالة نجاوب عليها، وإلا نعرض المساعدة
      if (!prompt) {
        const q = quotedText(ctx.msg);
        if (!q) return ctx.reply(help());
        prompt = q.slice(0, MAX_INPUT);
      }
    }

    const hKey = `${ctx.jid}|${ctx.sender}`;
    const messages = useHistory
      ? [...history.get(hKey), { role: "user", content: prompt }]
      : [{ role: "user", content: prompt }];

    try { await ctx.sock.sendPresenceUpdate("composing", ctx.jid); } catch {}

    try {
      const answer = await claude.ask(messages, useHistory ? 700 : 1000);
      if (useHistory) history.push(hKey, prompt, answer);
      await ctx.reply(answer);
    } catch (e) {
      console.error("AI PLUGIN ERROR", e.message);
      await ctx.reply("تعذر الرد الآن، حاول بعد شوية 🙏");
    }
  }
};
