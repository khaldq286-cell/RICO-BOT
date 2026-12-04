// plugins/edit/index.js — أمر .ايديت في RICO BOT
// .ايديت كيلوا   → البوت يجيب 4 ايديتات (فيديوهات قصيرة) للاسم.
//
// كل مزود في ملف لوحده داخل هذا الفولدر:
//   tiktok.js     تيك توك (مجاني)
//   instagram.js  إنستغرام وتطبيقات تانية (يحتاج EDIT_IG_API_URL و EDIT_IG_API_KEY)
//   youtube.js    يوتيوب (fallback، يحتاج المكتبات)
// زيادة تطبيق جديد: ضيف ملف جديد بنفس شكل المزودات واضيفو في PROVIDERS تحت.
// لو مصدر وقع، اللوغ بيطلع سطر "EDIT SEARCH ERROR (اسم المصدر)" فيهو السبب.

const { WANTED, MAX_ATTEMPTS, sleep, queriesFor, shuffle } = require("./common");

const PROVIDERS = [require("./tiktok"), require("./instagram")]; // يوتيوب متوقف: Render ممنوع من تحميل الفيديوهات (403)
const cooldown = new Map();
const COOLDOWN_MS = 20 * 1000; // لكل زول

const CMD_RE = /^[.!\/#](?:[اإأ]يديت|[اإأ]ديت|edit)(?=\s|$)/i;

// البوت بيستنى لحد دقيقة ونص يجيب الفيديوهات: بيعيد البحث كل 8 ثواني لحد ما يكمل 4 أو الوقت يخلص
async function gather(name) {
  const WAIT_MS = 90 * 1000;
  const RETRY_MS = 8 * 1000;
  const deadline = Date.now() + WAIT_MS;
  const queries = queriesFor(name);
  const errors = [];
  const seen = new Set();
  const list = [];

  for (;;) {
    const results = await Promise.all(
      PROVIDERS.map(async p => {
        try {
          return await p.search(queries);
        } catch (e) {
          errors.push(p.id);
          console.error(`EDIT SEARCH ERROR (${p.id})`, e.message);
          return [];
        }
      })
    );

    for (const v of shuffle(results.flat())) {
      const key = v.url || v.yt;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push(v);
    }

    if (list.length >= WANTED) break;
    if (Date.now() + RETRY_MS >= deadline) break;
    await sleep(RETRY_MS);
  }

  const failed = !list.length && errors.length > 0;
  return { list: list.slice(0, MAX_ATTEMPTS), failed };
}

const searchingText = name =>
  `╭━━━━━━━━━━━━━━╮\n` +
  `  جــــاري الـبحث عـــن ايـديت ${name}...\n` +
  `  ايديات ${WANTED} 🎬\n` +
  `╰━━━━━━━━━━━━━━╯`;

const doneText = (name, seconds, sent, total) =>
  `╭━━━ تـم البحث ✅ ━━━╮\n\n` +
  `➤ السـرعة الـتي اخـذها البـوت: ${seconds} ثانية\n\n` +
  `➤ اسـم الشخصـية: ${name}\n\n` +
  `➤ ${sent}/${total}\n\n` +
  `╰─⟡ 𝐑𝐈𝐂𝐎 𝐁𝐎𝐓 ⟡─╯`;

const youtube = PROVIDERS.find(p => p.id === "youtube");

module.exports = {
  name: "edit",
  category: "edit",
  commands: ["ايديت"],

  match: text => CMD_RE.test(String(text || "").trim()),

  async run(ctx) {
    const name = ctx.args.join(" ").trim().slice(0, 60);
    if (!name) {
      return ctx.reply("اكتب الاسم بعد الأمر، مثال:\n.ايديت كيلوا\n.ايديت كرستيانو");
    }

    const now = Date.now();
    const last = cooldown.get(ctx.sender) || 0;
    if (now - last < COOLDOWN_MS) {
      const wait = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
      return ctx.reply(`استنى ${wait} ثانية وجرب تاني ⏳`);
    }
    cooldown.set(ctx.sender, now);
    if (cooldown.size > 2000) cooldown.clear();

    const t0 = Date.now();
    await ctx.reply(searchingText(name));

    const { list, failed } = await gather(name);
    if (!list.length) {
      return ctx.reply(failed ? "تعذر البحث الآن، جرب بعد شوية 🙏" : `ما لقيت ايديتات لـ *${name}*، جرب اسم تاني.`);
    }

    // نرسل المتاح بس (1 لحد 4)، والعدد في الكابشن يطابق الفيديوهات الفعلية
    // لو لقى فيديو واحد بس بيرسلو. ولو فيديو فشل في الإرسال بنجرب الجاي بدلو
    const total = Math.min(WANTED, list.length);
    let sent = 0;
    for (const v of list) {
      if (sent >= WANTED) break;
      try {
        const video = { url: v.url };
        await ctx.sock.sendMessage(
          ctx.jid,
          { video, caption: `🎬 ${sent + 1}/${total} ⦂ ${name}\n> ⦂ RICO BOT ╷` },
          { quoted: ctx.msg }
        );
        sent++;
        await sleep(1200);
      } catch (e) {
        console.error("EDIT SEND ERROR", e.message);
      }
    }
    if (!sent) return ctx.reply("ما قدرت أرسل الفيديوهات، جرب تاني بعد شوية 🙏");

    const seconds = ((Date.now() - t0) / 1000).toFixed(1);
    await ctx.reply(doneText(name, seconds, sent, total));
  }
};
