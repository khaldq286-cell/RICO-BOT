// plugins/group.js — قسم القروب في RICO BOT
// الأوامر موضحة في plugins/group.md
//
// ملاحظات:
// - الأوامر دي شغالة في القروبات بس.
// - الإدارية (اسم، وصف، إنشاء تصويت، تنبيه جماعي، إعلانات، تصفير...) للأدمن بس.
// - بيانات القروب (تفاعل، تسجيل، اقتراحات، تصويت...) بتتحفظ في db.groupExtra[رقم البوت][القروب].
// - عداد التفاعل بيحسب الرسايل اللي بتوصل للـ plugins (الأوامر نفسها ما بتتحسب).

const PREFIX = /^[.!\/#]/;
const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";
const REG_CAP = 20;      // عدد الأماكن في التسجيل، الباقي بيكون في قائمة الانتظار
const SUGG_KEEP = 30;    // آخر كم اقتراح نحفظ

const cleanNum = v => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");
const normAr = s => String(s || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
const botNumber = sock => cleanNum(sock?.user?.id);
const save = () => { if (global.saveDB) global.saveDB(); };
const panel = (title, body) => `*⪩ ${title} ↯ •*\n${LINE}\n\n${body}\n\n${LINE}\n> ⦂ RICO BOT ╷`;
const tag = jid => "@" + cleanNum(jid);
const dayKey = () => new Date().toISOString().slice(0, 10);
const weekKey = () => {
  const d = new Date();
  const y = d.getUTCFullYear();
  const doy = Math.floor((d - Date.UTC(y, 0, 1)) / 86400000);
  return `${y}-${Math.floor(doy / 7)}`;
};

/* ================= التخزين ================= */

function newG() {
  return {
    act: {},          // إجمالي الرسايل لكل عضو
    day: "", today: {},
    week: "", weekAct: {},
    reg: [],          // المسجلين
    sugg: [],         // الاقتراحات
    poll: null,       // { q, opts: [], votes: { رقم: index } }
    rules: "", topic: "", gmsg: "", remind: "",
    schedule: "",     // جدول القروب (نص)
    appts: [],        // جدول المواعيد
    guest: null       // { day, num } ضيف اليوم
  };
}

function gdb(sock, jid) {
  const root = (global.db.groupExtra ||= {});
  const bot = (root[botNumber(sock)] ||= {});
  const g = (bot[jid] ||= newG());
  if (g.day !== dayKey()) { g.day = dayKey(); g.today = {}; }
  if (g.week !== weekKey()) { g.week = weekKey(); g.weekAct = {}; }
  return g;
}

// عداد التفاعل
let dirty = 0;
function track(ctx) {
  const { sock, jid, msg } = ctx;
  if (!jid.endsWith("@g.us") || msg.key.fromMe) return;
  const who = cleanNum(ctx.sender) || cleanNum(msg.key.participant);
  if (!who) return;
  const g = gdb(sock, jid);
  g.act[who] = (g.act[who] || 0) + 1;
  g.today[who] = (g.today[who] || 0) + 1;
  g.weekAct[who] = (g.weekAct[who] || 0) + 1;
  if (++dirty % 20 === 0) save();
}

/* ================= أدوات ================= */

// المنشن لازم يكون برقم الهاتف، مش LID، عشان واتساب يعرض الاسم صح
const membersOf = meta => (meta.participants || []).map(p => p.phoneNumber || p.id).filter(Boolean);

function adminNumsOf(meta) {
  const s = new Set();
  for (const p of meta.participants || []) {
    if (!p.admin) continue;
    [p.id, p.phoneNumber, p.jid].filter(Boolean).map(cleanNum).filter(Boolean).forEach(x => s.add(x));
  }
  return s;
}

function targetsOf(ctx, arg) {
  const ci = ctx.msg.message?.extendedTextMessage?.contextInfo || {};
  const out = new Set(ci.mentionedJid || []);
  if (ci.participant) out.add(ci.participant);
  for (const w of String(arg || "").split(/\s+/)) {
    const d = w.replace(/\D/g, "");
    if (d.length >= 7 && d.length <= 15) out.add(`${d}@s.whatsapp.net`);
  }
  return [...out];
}

// واتساب لازم يستقبل الـ JID كامل (رقم@s.whatsapp.net) عشان يحول المنشن لاسم حقيقي
// المنشن بس للأعضاء الفعليين في القروب (وبالـJID اللي واتساب عارفو)
const say = async (ctx, text, mentions = []) => {
  const ids = String(ctx.jid).endsWith("@g.us")
    ? await require("../lib/mentions").groupMentions(ctx.sock, ctx.jid, mentions)
    : [];
  return ctx.sock.sendMessage(ctx.jid, { text, mentions: ids }, { quoted: ctx.msg });
};

const pick = list => list[Math.floor(Math.random() * list.length)];

// ترتيب الأعضاء حسب قيمة معينة (تنازلي)
function ranked(obj) {
  return Object.entries(obj).sort((a, b) => b[1] - a[1]);
}

/* ================= الأوامر ================= */

// [الاسم، المعرّف]
const CMD_LIST = [
  ["القروب", "info"], ["معلومات القروب", "info"],
  ["اسم القروب", "name"], ["وصف القروب", "desc"], ["رابط القروب", "link"],
  ["عدد الأعضاء", "count"], ["أعضاء القروب", "members"], ["مشرفين القروب", "admins"],
  ["قوانين القروب", "rules"], ["إحصائيات القروب", "stats"],
  ["نشاط القروب", "activity"], ["تفاعل اليوم", "today"], ["أكثر عضو", "top1"],
  ["أقل عضو", "low1"], ["ترتيب التفاعل", "rank"], ["متصدر التفاعل", "leader"],
  ["نقاط التفاعل", "points"], ["تصفير التفاعل", "resetAct"],
  ["رسالة القروب", "gmsg"], ["صندوق الاقتراحات", "suggBox"], ["اقتراح", "suggest"],
  ["تصويت", "vote"], ["إنشاء تصويت", "makePoll"],
  ["جدول القروب", "schedule"], ["جدول المواعيد", "appts"],
  ["إعلانات القروب", "announce"], ["موضوع القروب", "topic"],
  ["تسجيل", "reg"], ["تسجيل خروج", "unreg"], ["قائمة المسجلين", "regList"],
  ["حذف تسجيل", "regDel"], ["تصفير التسجيل", "regReset"], ["قائمة الانتظار", "waitList"],
  ["تذكير القروب", "remind"], ["تنبيه جماعي", "alert"],
  ["منشن الأعضاء", "mentMembers"], ["منشن المشرفين", "mentAdmins"], ["منشن الكل", "mentAll"],
  ["منشن عشوائي", "mentRandom"], ["عضو عشوائي", "randMember"], ["اختيار عضو", "pick"],
  ["ضيف اليوم", "guestDay"], ["عضو الأسبوع", "weekTop"], ["تقييم القروب", "rateGroup"],
  ["نشاط الأعضاء", "memberAct"]
];

const CMD = new Map(CMD_LIST.map(([n, id]) => [normAr(n), id]));
const KEYS = [...CMD.keys()].sort((a, b) => b.split(" ").length - a.split(" ").length);

// الأوامر الإدارية دايماً
const ALWAYS_ADMIN = new Set(["name", "desc", "resetAct", "makePoll", "regDel", "regReset", "alert", "announce"]);
// الأوامر دي إدارية بس لو فيها نص (يعني تعديل، مش عرض)
const ARG_ADMIN = new Set(["gmsg", "topic", "rules", "schedule", "remind", "appts"]);
// الأوامر اللي محتاجة البوت يكون أدمن
const NEEDS_BOT = new Set(["name", "desc", "link"]);

function parse(ctx) {
  const t = String(ctx.text || "").trim();
  if (!PREFIX.test(t)) return null;
  const raw = t.slice(1).trim();
  const parts = raw.split(/\s+/);
  for (const k of KEYS) {
    const n = k.split(" ").length;
    if (normAr(parts.slice(0, n).join(" ")) === k) {
      return { id: CMD.get(k), arg: parts.slice(n).join(" ").trim() };
    }
  }
  return null;
}

async function execute(ctx, p, meta, g) {
  const { sock, jid } = ctx;
  const arg = p.arg;
  const members = membersOf(meta);
  const adminNums = adminNumsOf(meta);
  const isAdminMember = jid2 => adminNums.has(cleanNum(jid2));
  const nonAdmins = members.filter(m => !isAdminMember(m));
  const admins = members.filter(isAdminMember);

  switch (p.id) {
    /* ---- معلومات ---- */
    case "info":
      return ctx.reply(panel("معلومات القروب",
        `الاسم: ${meta.subject || "-"}\n` +
        `الأعضاء: ${members.length}\n` +
        `المشرفين: ${admins.length}\n` +
        `المسجلين: ${g.reg.length}\n` +
        `الوصف: ${meta.desc || "-"}`));

    case "name":
      await sock.groupUpdateSubject(jid, arg);
      return ctx.reply(`✅ تم تغيير اسم القروب إلى: ${arg}`);

    case "desc":
      await sock.groupUpdateDescription(jid, arg);
      return ctx.reply("✅ تم تغيير وصف القروب.");

    case "link": {
      const code = await sock.groupInviteCode(jid);
      return ctx.reply(`🔗 رابط القروب:\nhttps://chat.whatsapp.com/${code}`);
    }

    case "count":
      return ctx.reply(`👥 عدد الأعضاء: ${members.length}`);

    case "members":
      return say(ctx, `*👥 أعضاء القروب (${members.length})*\n${LINE}\n` +
        members.map(m => `⦂ ${tag(m)}`).join("\n"), members);

    case "admins":
      return say(ctx, `*👑 مشرفين القروب (${admins.length})*\n${LINE}\n` +
        admins.map(m => `⦂ ${tag(m)}`).join("\n"), admins);

    case "rules":
      if (arg) { g.rules = arg.slice(0, 1500); save(); return ctx.reply("✅ تم حفظ قوانين القروب."); }
      return ctx.reply(panel("قوانين القروب", g.rules || "ما في قوانين مكتوبة لسة."));

    case "stats": {
      const total = Object.values(g.act).reduce((a, b) => a + b, 0);
      return ctx.reply(panel("إحصائيات القروب",
        `الأعضاء: ${members.length}\n` +
        `المشرفين: ${admins.length}\n` +
        `إجمالي الرسايل: ${total}\n` +
        `المسجلين: ${g.reg.length}\n` +
        `الاقتراحات: ${g.sugg.length}\n` +
        `تصويت شغال: ${g.poll ? "أيوه" : "لا"}`));
    }

    /* ---- التفاعل ---- */
    case "activity": {
      const total = Object.values(g.act).reduce((a, b) => a + b, 0);
      const top = ranked(g.act).slice(0, 3);
      const lines = top.map(([n, v], i) => `${i + 1}. ${tag(n)} ⦂ ${v}`).join("\n") || "ما في تفاعل لسة";
      return say(ctx, panel("نشاط القروب", `إجمالي الرسايل: ${total}\n\n${lines}`), top.map(([n]) => `${n}@s.whatsapp.net`));
    }

    case "today": {
      const list = ranked(g.today).slice(0, 10);
      if (!list.length) return ctx.reply("ما في تفاعل النهاردة لسة.");
      const lines = list.map(([n, v], i) => `${i + 1}. ${tag(n)} ⦂ ${v}`).join("\n");
      return say(ctx, panel("تفاعل اليوم", lines), list.map(([n]) => `${n}@s.whatsapp.net`));
    }

    case "top1": {
      const [top] = ranked(g.act);
      if (!top) return ctx.reply("ما في تفاعل لسة.");
      return say(ctx, `🏆 أكثر عضو تفاعلاً: ${tag(top[0])} (${top[1]} رسالة)`, [`${top[0]}@s.whatsapp.net`]);
    }

    case "low1": {
      if (!nonAdmins.length) return ctx.reply("ما في أعضاء.");
      let low = null, lowN = Infinity;
      for (const m of nonAdmins) {
        const v = g.act[cleanNum(m)] || 0;
        if (v < lowN) { low = m; lowN = v; }
      }
      return say(ctx, `📉 أقل عضو تفاعلاً: ${tag(low)} (${lowN} رسالة)`, [low]);
    }

    case "rank": {
      const list = ranked(g.act).slice(0, 10);
      if (!list.length) return ctx.reply("ما في تفاعل لسة.");
      const lines = list.map(([n, v], i) => `${i + 1}. ${tag(n)} ⦂ ${v}`).join("\n");
      return say(ctx, panel("ترتيب التفاعل", lines), list.map(([n]) => `${n}@s.whatsapp.net`));
    }

    case "leader": {
      const list = ranked(g.act).slice(0, 3);
      if (!list.length) return ctx.reply("ما في تفاعل لسة.");
      const medals = ["🥇", "🥈", "🥉"];
      const lines = list.map(([n, v], i) => `${medals[i]} ${tag(n)} ⦂ ${v}`).join("\n");
      return say(ctx, panel("متصدر التفاعل", lines), list.map(([n]) => `${n}@s.whatsapp.net`));
    }

    case "points": {
      const [t] = targetsOf(ctx, arg);
      const num = t ? cleanNum(t) : cleanNum(ctx.sender);
      const v = g.act[num] || 0;
      return say(ctx, `⭐ نقاط ${tag(num)}: ${v}`, [`${num}@s.whatsapp.net`]);
    }

    case "resetAct":
      g.act = {}; g.today = {}; g.weekAct = {};
      save();
      return ctx.reply("✅ تم تصفير التفاعل.");

    case "memberAct": {
      const rows = members
        .map(m => [cleanNum(m), g.act[cleanNum(m)] || 0])
        .sort((a, b) => b[1] - a[1]);
      const lines = rows.map(([n, v]) => `⦂ ${tag(n)}: ${v}`).join("\n");
      return say(ctx, panel("نشاط الأعضاء", lines), rows.map(([n]) => `${n}@s.whatsapp.net`));
    }

    case "weekTop": {
      const [top] = ranked(g.weekAct);
      if (!top) return ctx.reply("ما في تفاعل الأسبوع ده لسة.");
      return say(ctx, `🌟 عضو الأسبوع: ${tag(top[0])} (${top[1]} رسالة)`, [`${top[0]}@s.whatsapp.net`]);
    }

    /* ---- رسايل وإعلانات ---- */
    case "gmsg":
      if (arg) { g.gmsg = arg.slice(0, 1000); save(); return ctx.reply("✅ تم حفظ رسالة القروب."); }
      return ctx.reply(panel("رسالة القروب", g.gmsg || "ما في رسالة محفوظة."));

    case "topic":
      if (arg) { g.topic = arg.slice(0, 200); save(); return ctx.reply("✅ تم حفظ موضوع القروب."); }
      return ctx.reply(panel("موضوع القروب", g.topic || "ما في موضوع محدد."));

    case "announce":
      return say(ctx, `*📢 إعلان*\n${LINE}\n${arg}`, members);

    case "alert":
      return say(ctx, `🔔 *تنبيه جماعي*\n${LINE}\n${arg || "انتباه!"}`, members);

    case "remind":
      if (arg) { g.remind = arg.slice(0, 500); save(); return ctx.reply("✅ تم حفظ التذكير."); }
      return ctx.reply(panel("تذكير القروب", g.remind || "ما في تذكير محفوظ."));

    case "schedule":
      if (arg) { g.schedule = arg.slice(0, 1500); save(); return ctx.reply("✅ تم حفظ جدول القروب."); }
      return ctx.reply(panel("جدول القروب", g.schedule || "ما في جدول محفوظ."));

    case "appts":
      if (arg) {
        g.appts.push(arg.slice(0, 200));
        if (g.appts.length > 50) g.appts.shift();
        save();
        return ctx.reply("✅ تم إضافة الموعد.");
      }
      if (!g.appts.length) return ctx.reply("ما في مواعيد محفوظة.");
      return ctx.reply(panel("جدول المواعيد", g.appts.map((a, i) => `${i + 1}. ${a}`).join("\n")));

    /* ---- اقتراحات وتصويت ---- */
    case "suggBox":
      if (!g.sugg.length) return ctx.reply("صندوق الاقتراحات فاضي.");
      return ctx.reply(panel("صندوق الاقتراحات",
        g.sugg.slice(-SUGG_KEEP).map((s, i) => `${i + 1}. ${s.text}`).join("\n")));

    case "suggest":
      if (!arg) return ctx.reply("اكتب الاقتراح بعد الأمر، مثال: .اقتراح خليو يوم مسابقة");
      g.sugg.push({ by: cleanNum(ctx.sender), text: arg.slice(0, 300), t: Date.now() });
      if (g.sugg.length > SUGG_KEEP) g.sugg.shift();
      save();
      return ctx.reply("✅ اتسجل اقتراحك، شكراً.");

    case "makePoll": {
      const bits = arg.split("|").map(s => s.trim()).filter(Boolean);
      if (bits.length < 3) return ctx.reply("الصيغة: .إنشاء تصويت السؤال | خيار 1 | خيار 2");
      g.poll = { q: bits[0], opts: bits.slice(1, 11), votes: {} };
      save();
      return say(ctx, panel("تصويت جديد",
        `${g.poll.q}\n\n${g.poll.opts.map((o, i) => `${i + 1}. ${o}`).join("\n")}\n\nصوّت بكتابة: .تصويت رقم`), []);
    }

    case "vote": {
      if (!g.poll) return ctx.reply("ما في تصويت شغال.");
      const voter = cleanNum(ctx.sender);
      if (!arg) {
        const counts = g.poll.opts.map((_, i) => Object.values(g.poll.votes).filter(v => v === i).length);
        const lines = g.poll.opts.map((o, i) => `${i + 1}. ${o} ⦂ ${counts[i]}`).join("\n");
        return ctx.reply(panel(g.poll.q, lines));
      }
      const n = parseInt(arg, 10);
      if (!(n >= 1 && n <= g.poll.opts.length)) return ctx.reply(`اختار رقم من 1 لـ ${g.poll.opts.length}`);
      g.poll.votes[voter] = n - 1;
      save();
      return ctx.reply(`✅ صوّتك اتسجل على: ${g.poll.opts[n - 1]}`);
    }

    /* ---- تسجيل ---- */
    case "reg": {
      const num = cleanNum(ctx.sender);
      if (g.reg.includes(num)) return ctx.reply("انت مسجل بالفعل.");
      g.reg.push(num);
      save();
      const pos = g.reg.indexOf(num) + 1;
      return ctx.reply(pos <= REG_CAP
        ? `✅ اتسجلت، ترتيبك ${pos} من ${REG_CAP}.`
        : `⏳ القائمة كاملة، انت في قائمة الانتظار ترتيب ${pos - REG_CAP}.`);
    }

    case "unreg": {
      const num = cleanNum(ctx.sender);
      if (!g.reg.includes(num)) return ctx.reply("انت مش مسجل أصلاً.");
      g.reg = g.reg.filter(x => x !== num);
      save();
      return ctx.reply("✅ اتشلت من التسجيل.");
    }

    case "regList":
      if (!g.reg.length) return ctx.reply("ما في زول مسجل لسة.");
      return say(ctx, panel("قائمة المسجلين",
        g.reg.slice(0, REG_CAP).map((n, i) => `${i + 1}. ${tag(n)}`).join("\n")),
        g.reg.slice(0, REG_CAP).map(n => `${n}@s.whatsapp.net`));

    case "waitList": {
      const wait = g.reg.slice(REG_CAP);
      if (!wait.length) return ctx.reply("قائمة الانتظار فاضية.");
      return say(ctx, panel("قائمة الانتظار",
        wait.map((n, i) => `${i + 1}. ${tag(n)}`).join("\n")),
        wait.map(n => `${n}@s.whatsapp.net`));
    }

    case "regDel": {
      const targets = targetsOf(ctx, arg).map(cleanNum);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      g.reg = g.reg.filter(n => !targets.includes(n));
      save();
      return ctx.reply("✅ اتحذف التسجيل.");
    }

    case "regReset":
      g.reg = [];
      save();
      return ctx.reply("✅ تم تصفير التسجيل.");

    /* ---- منشن واختيار ---- */
    case "mentMembers":
      return say(ctx, `*👥 منشن الأعضاء*\n${LINE}\n` + nonAdmins.map(m => `⦂ ${tag(m)}`).join("\n"), nonAdmins);

    case "mentAdmins":
      return say(ctx, `*👑 منشن المشرفين*\n${LINE}\n` + admins.map(m => `⦂ ${tag(m)}`).join("\n"), admins);

    case "mentAll":
      return say(ctx, `*📢 منشن الكل*\n${LINE}\n` + members.map(m => `⦂ ${tag(m)}`).join("\n"), members);

    case "mentRandom": {
      const m = pick(members);
      if (!m) return ctx.reply("ما في أعضاء.");
      return say(ctx, `🎲 العضو العشوائي: ${tag(m)}`, [m]);
    }

    case "randMember": {
      const m = pick(nonAdmins);
      if (!m) return ctx.reply("ما في أعضاء عاديين.");
      return say(ctx, `🎯 اخترنا ليك: ${tag(m)}`, [m]);
    }

    case "pick": {
      const opts = arg.split(/[،,\n]+|\s+/).map(s => s.trim()).filter(Boolean);
      if (opts.length < 2) return ctx.reply("اكتب الخيارات بعد الأمر، مثال: .اختيار بيتزا برجر شاورما");
      return ctx.reply(`🎯 الاختيار: ${pick(opts)}`);
    }

    case "guestDay": {
      const today = dayKey();
      if (!g.guest || g.guest.day !== today) {
        const m = pick(nonAdmins.length ? nonAdmins : members);
        if (!m) return ctx.reply("ما في أعضاء.");
        g.guest = { day: today, num: cleanNum(m) };
        save();
      }
      return say(ctx, `🌙 ضيف اليوم: ${tag(g.guest.num)}`, [`${g.guest.num}@s.whatsapp.net`]);
    }

    case "rateGroup": {
      const n = Math.floor(Math.random() * 10) + 1;
      return ctx.reply(panel("تقييم القروب", `التقييم: ${n}/10 ${"⭐".repeat(n)}`));
    }
  }
}

module.exports = {
  name: "group",
  category: "group",

  // للعرض في قائمة .اوامر
  commands: CMD_LIST.map(([n]) => n),

  // match بيعد التفاعل لكل رسالة في القروب، وبيرجع true بس للأوامر
  match(text, ctx) {
    const isCmd = !!parse(ctx);
    if (!isCmd) track(ctx);
    return isCmd;
  },

  async run(ctx) {
    const p = parse(ctx);
    if (!p) return;

    const { sock, jid } = ctx;
    if (!jid.endsWith("@g.us")) {
      return ctx.reply("الأمر دا شغال في القروبات بس 👥");
    }

    const meta = await sock.groupMetadata(jid).catch(() => null);
    if (!meta) return ctx.reply("ما قدرت أقرأ بيانات القروب، جرب تاني.");

    const adminNums = adminNumsOf(meta);
    const senderIsAdmin = ctx.isAdmin || adminNums.has(cleanNum(ctx.sender));

    const adminOnly = ALWAYS_ADMIN.has(p.id) || (ARG_ADMIN.has(p.id) && !!p.arg);
    if (adminOnly && !senderIsAdmin) return ctx.reply("الأمر دا للأدمن بس 🔒");

    if (NEEDS_BOT.has(p.id)) {
      const botNum = botNumber(sock);
      const botIsAdmin = adminNums.has(botNum) || adminNums.has(cleanNum(sock.user?.lid));
      if (!botIsAdmin) return ctx.reply("خلّيني أدمن في القروب أول عشان أنفذ الأمر دا 🙏");
    }

    try {
      await execute(ctx, p, meta, gdb(sock, jid));
    } catch (e) {
      console.error("GROUP ERROR", p.id, e.message);
      await ctx.reply("حصل خطأ، جرب تاني.").catch(() => {});
    }
  }
};
