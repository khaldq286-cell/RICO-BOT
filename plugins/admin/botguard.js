// plugins/admin/botguard.js — حماية البوتات: .حماية (تشغيل بإجراء 1/2/3) و.حماية ايقاف، والفحص من .فحص في القروب
const S = require("../../lib/admin/shared");
const { cfg, save, metaOf, cleanNum, tag, idsOf } = S;

const BAILEYS_PREFIX = "3EB0"; // IDs الرسايل اللي بتطلعها مكتبة Baileys (تخمين، ممكن يغلط)
const HITS_NEEDED = 2;         // لازم يبعت رسالتين بالشكل ده قبل ما نعتبرو بوت
const TOP = "✦•┈┈┈┈┈┈┈┈┈┈┈┈•✦";
const FOOT = "『 ⦿⃟𝑹𝑰𝑪𝑶 𝑩𝑶𝑻 』";
const ACTIONS = { 1: "رصد فقط", 2: "رصد وحذف رسائل البوت", 3: "رصد البوت والازالة" };

const isSuspect = msg => String(msg?.key?.id || "").startsWith(BAILEYS_PREFIX);

async function isGroupAdmin(sock, jid, num) {
  const meta = await metaOf(sock, jid, false);
  return !!meta && (meta.participants || []).some(p => p.admin && idsOf(p).includes(num));
}

// كل رسالة في القروب: لو مشبوهة بنعدّها، ولو وصلت الحد بنتصرف
async function guard(ctx) {
  const { sock, jid, msg } = ctx;
  if (!jid.endsWith("@g.us") || msg.key.fromMe) return;
  const c = cfg(sock, jid);
  if (!c.botGuard || !isSuspect(msg)) return;

  const sender = msg.key.participant || `${ctx.sender}@s.whatsapp.net`;
  const num = cleanNum(sender);
  if (!num || ctx.isAdmin || (await isGroupAdmin(sock, jid, num))) return;

  c.botSeen = c.botSeen || {};
  c.botSeen[num] = (c.botSeen[num] || 0) + 1;
  save();
  if (c.botSeen[num] < HITS_NEEDED) return;

  // إجراء 2 و3: نحذف رسالة البوت
  if (c.botGuard >= 2) await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});

  // أول مرة بس نرسل الكارت (عشان ما يتكرر)
  if (c.botSeen[num] !== HITS_NEEDED) return;

  let action = ACTIONS[c.botGuard];
  if (c.botGuard === 3) {
    try {
      await sock.groupParticipantsUpdate(jid, [sender], "remove");
      action = "تم الطرد ✅";
    } catch (e) {
      console.error("BOTGUARD KICK ERROR", e.message);
      action = "ما قدرت أطرد، تأكد إن البوت أدمن";
    }
  }

  const text = [
    TOP,
    "🤖  مـضـاد الـبـوتـات",
    "⚠️  تـم اكـتـشـاف بـوت",
    TOP,
    `  👤 الـحـسـاب : @${num}`,
    "  🔍 الـنـوع : مكتبة Baileys (تخمين من شكل الرسالة)",
    `  🆔 الـبـصـمـة : ${String(msg.key.id).slice(0, 8)}`,
    `  ⚙️ الـاجـراء : ${action}`,
    TOP,
    FOOT
  ].join("\n");
  await sock.sendMessage(jid, { text, mentions: [sender] }, { quoted: msg }).catch(() => {});
}

// الحسابات اللي عندها أجهزة مربوطة زيادة (جهاز رقمو أكبر من 0). ممكن يكون بوت أو واتساب ويب/ديسكتوب
async function linkedSuspects(sock, jids) {
  if (typeof sock.getUSyncDevices !== "function") return { ok: false, list: [] };
  try {
    const devs = await Promise.race([
      sock.getUSyncDevices(jids, true, false),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 20000)),
    ]);
    const set = new Set();
    for (const d of devs || []) {
      const user = cleanNum(d.user || d.jid);
      const dev = Number(d.device ?? String(d.jid || "").split(":")[1]?.split("@")[0] ?? 0);
      if (user && dev > 0) set.add(user);
    }
    return { ok: true, list: [...set] };
  } catch (e) {
    console.error("BOTGUARD DEVICES ERROR", e.message);
    return { ok: false, list: [] };
  }
}

// .فحص في القروب: يعرض الحسابات المربوطة (بالأجهزة، أو اللي بعتت رسايل بشكل البوت)
async function scanGroup(ctx) {
  const { sock, jid } = ctx;
  await sock.sendMessage(jid, { text: "🔍 *_جـاري فحص القـروب_*" }, { quoted: ctx.msg }).catch(() => {});
  const c = cfg(sock, jid);
  const meta = await sock.groupMetadata(jid).catch(() => null);
  const jids = (meta?.participants || []).map(p => p.id).filter(Boolean);
  const dev = await linkedSuspects(sock, jids);
  const nums = new Set([
    ...Object.entries(c.botSeen || {}).filter(([, n]) => n >= HITS_NEEDED).map(([num]) => num),
    ...dev.list,
  ]);
  const suspects = [...nums].map(num => `${num}@s.whatsapp.net`);

  if (!suspects.length) {
    return sock.sendMessage(jid, { text: "✅ ما لقيت أي حساب مربوط ببوت في القروب." }, { quoted: ctx.msg });
  }
  const rows = suspects.map((j, i) => `  ${i === suspects.length - 1 ? "└" : "├"}─ ${tag(j)}`).join("\n");
  const text = [
    TOP,
    "🚨  تـم رصـد حـسـابـات مـربـوطـة بـ بـوتـات",
    TOP,
    "",
    "  👥 الـحـسـابـات :",
    rows,
    "",
    TOP,
    "  ⚙️ الـاجـراء : سـيـد الـبـوت يـقـرر",
    TOP,
    FOOT
  ].join("\n");
  return sock.sendMessage(jid, { text, mentions: suspects }, { quoted: ctx.msg });
}

module.exports = {
  name: "botguard",
  category: "admins",
  commands: ["حماية"],
  match: text => /^[.!\/#]\s*حماية(\s+\S+)?\s*$/.test(String(text || "").trim()),
  async run(ctx) {
    if (!ctx.isGroup) return ctx.reply("حماية البوتات للقروبات بس.");
    const isAdm = ctx.isAdmin || (await isGroupAdmin(ctx.sock, ctx.jid, cleanNum(ctx.sender)));
    if (!isAdm) return ctx.reply("الأمر ده للأدمن بس 🔒");

    const c = cfg(ctx.sock, ctx.jid);
    const arg = String(ctx.args[0] || "");

    if (arg === "ايقاف" || arg === "إيقاف") {
      c.botGuard = 0;
      save();
      return ctx.reply("⛔ تم إيقاف حماية البوتات.");
    }
    if (["1", "2", "3"].includes(arg)) {
      c.botGuard = Number(arg);
      c.botSeen = {};
      save();
      return ctx.reply(`✅ تم تشغيل امر حماية سيتم رصد البوتات\n\nالاجراء: ${ACTIONS[c.botGuard]}`);
    }
    return ctx.reply([
      TOP,
      "  اختار الاجراء:",
      "  1. رصد فقط",
      "  2. رصد وحذف رسائل البوت",
      "  3. رصد البوت والازالة",
      "",
      "  اكتب .حماية 1 أو 2 أو 3",
      "  للإيقاف: .حماية ايقاف",
      TOP,
      FOOT
    ].join("\n"));
  }
};

global.ricoBotGuard = guard;
module.exports.scanGroup = scanGroup;
