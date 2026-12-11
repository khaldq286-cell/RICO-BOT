// plugins/admin/antitrap.js — مضاد فخ الباند
// جهات الاتصال المفخخة (contact cards) بتتحذف، والزول بيتطرد، والقروب بيتقفل 5 دقايق.
// الأوامر: .مضاد تفعيل | .مضاد ايقاف | .مضاد حالة
// بيشتغل بس لو البوت أدمن في القروب، وما بيلمس الأدمن.

const { botIsAdmin } = require("../../lib/admin/shared");

const LOCK_MS = 5 * 60 * 1000;
const TRAP_LIMIT = 2;               // بيتطرد الزول بعد كم جهة اتصال مفخخة (2 أو 3)
const TRAP_WINDOW_MS = 10 * 60 * 1000; // العداد بيتصفر بعد 10 دقايق
const counts = new Map();            // "jid|participant" -> { n, at }
const RE = /^[.!\/#]\s*مضاد(?:\s+(تفعيل|تشغيل|ايقاف|إيقاف|حالة))?\s*$/;

const store = () => (global.db.antitrap ||= {});

function unwrap(m) {
  return m?.viewOnceMessage?.message
    || m?.viewOnceMessageV2?.message
    || m?.viewOnceMessageV2Extension?.message
    || m || {};
}

const isTrap = msg => {
  const m = unwrap(msg);
  return !!(m.contactMessage || m.contactsArrayMessage);
};

const numOf = j => String(j || "").split("@")[0].split(":")[0];

// يتنفذ على كل رسالة في القروب (من main.js)
async function onMessage(ctx) {
  if (!ctx.isGroup || !ctx.msg?.message) return;
  if (!store()[ctx.jid]?.on) return;
  if (!isTrap(ctx.msg.message)) return;
  if (ctx.isAdmin) return;

  const sock = ctx.sock;
  const jid = ctx.jid;
  const participant = ctx.msg.key.participant || `${ctx.sender}@s.whatsapp.net`;
  const num = numOf(participant);

  // العداد: الزول لازم يبعث جهات مفخخة لحد TRAP_LIMIT قبل ما البوت يتحرك
  const ck = `${jid}|${participant}`;
  const now = Date.now();
  let c = counts.get(ck);
  if (!c || now - c.at > TRAP_WINDOW_MS) c = { n: 0, at: now };
  c.n += 1;
  c.at = now;
  counts.set(ck, c);
  if (c.n < TRAP_LIMIT) return;
  counts.delete(ck);

  const meta = await sock.groupMetadata(jid).catch(() => null);
  if (!meta || !botIsAdmin(meta, sock)) return; // لازم البوت يكون أدمن

  await sock.sendMessage(jid, { delete: ctx.msg.key }).catch(() => {});
  await sock.groupParticipantsUpdate(jid, [participant], "remove").catch(() => {});
  await sock.groupSettingUpdate(jid, "announcement").catch(() => {});
  await sock.sendMessage(jid, {
    text: `🛡️ *مضاد فخ الباند*\n━━━━━━━━━━━━━━━\nتم حذف جهة الاتصال المفخخة وطرد @${num}\n🔒 القروب مقفول 5 دقايق`,
    mentions: [participant]
  }).catch(() => {});

  setTimeout(() => {
    sock.groupSettingUpdate(jid, "not_announcement").catch(() => {});
  }, LOCK_MS);
}

global.ricoAntiTrap = onMessage;

module.exports = {
  name: "antitrap",
  category: "admins",
  commands: ["مضاد"],
  match: text => RE.test(String(text || "").trim()),
  run: async ctx => {
    if (!ctx.isGroup) return ctx.reply("🛡️ المضاد للقروبات بس.");
    if (!ctx.isAdmin) return ctx.reply("🛡️ الأمر ده للأدمن بس.");
    const m = RE.exec(String(ctx.text || "").trim());
    const action = m?.[1] || "";
    const cfg = (store()[ctx.jid] ||= { on: false });

    if (action === "تفعيل" || action === "تشغيل") {
      cfg.on = true;
      global.saveDB?.();
      return ctx.reply("🟢 مضاد فخ الباند شغال الحين.");
    }
    if (action === "ايقاف" || action === "إيقاف") {
      cfg.on = false;
      global.saveDB?.();
      return ctx.reply("🔴 مضاد فخ الباند اتوقف.");
    }
    return ctx.reply(`🛡️ *مضاد فخ الباند*\nالحالة: ${cfg.on ? "🟢 شغال" : "🔴 متوقف"}\n\n.مضاد تفعيل\n.مضاد ايقاف\n.مضاد حالة`);
  }
};
