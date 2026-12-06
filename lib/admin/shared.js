// lib/admin/shared.js — الأدوات والإعدادات المشتركة لأوامر الأدمن (بيستخدمها plugins/admin/members.js و settings.js)

// plugins/admin.js — قسم الإدارة في RICO BOT
// الأوامر موضحة في قائمة القسم (main.js → addSection("admins")).
//
// ملاحظات:
// - الأوامر دي للأدمن في القروب (أو صاحب البوت) بس.
// - البوت لازم يكون أدمن في القروب عشان ينفذ (حذف، طرد، قفل، ترقية...).
// - الإعدادات بتتحفظ لكل رقم بوت في db.rico[رقم البوت][القروب].
// - أوامر الحماية (قفل الصور، حماية الروابط...) بتتطبق على الرسايل من غير الأدمن.

const PREFIX = /^[.!\/#]/;
const LINE = "── ⋅ ⋅ ── 🪻 ── ⋅ ⋅ ──";
const MAX_WARNS = 3;
const { card, field } = require("../style");
const SPAM_LIMIT = 6;      // عدد الرسائل
const SPAM_WINDOW = 8000;  // خلال كم ملي ثانية
const PENDING_MS = 2 * 60 * 1000;
const JOIN_CHECK_MS = 60 * 1000;
const LOG_KEEP = 50;

const LINK_RE = /(?:https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/|t\.me\/|\b[a-z0-9-]{2,}\.(?:com|net|org|io|me|gg|xyz|ly|info|app|site|link)\b)/i;

/* ================= أدوات ================= */

const panel = (title, body) => `*⪩ ${title} ↯ •*\n${LINE}\n\n${body}\n\n${LINE}\n> ⦂ RICO BOT ╷`;
const cleanNum = v => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");
const normAr = s => String(s || "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim();
const botNumber = sock => cleanNum(sock?.user?.id);
const save = () => { if (global.saveDB) global.saveDB(); };
const tag = jid => "@" + cleanNum(jid);
const settingsOf = sock => (global.db && global.db.settings && global.db.settings[botNumber(sock)]) || {};

function newCfg() {
  return {
    antiMode: 0,                       // 0 مقفول، 1 حذف+تحذير، 2 حذف+طرد، 3 تحذير فقط
    muted: [],
    warns: {},
    welcome: { on: false, text: null },
    bye: { on: false, text: null },
    joinAccept: 0,
    joinReject: 0,
    banned: [],
    prot: { links: false, spam: false, mentions: false, image: false, video: false, audio: false, sticker: false, document: false, words: false, add: false, calls: false, forward: false, emoji: false },
    linkAction: 1, // 1 حذف+تحذير، 2 حذف+طرد، 3 حذف+كتم
    words: [],
    rules: "",
    reports: [],
    log: []
  };
}

function peek(sock, jid) {
  return global.db?.rico?.[botNumber(sock)]?.[jid] || null;
}

function fillCfg(c) {
  const d = newCfg();
  for (const k of Object.keys(d)) if (c[k] === undefined) c[k] = d[k];
  for (const k of Object.keys(d.prot)) if (c.prot[k] === undefined) c.prot[k] = false;
  return c;
}

function cfg(sock, jid) {
  const root = (global.db.rico ||= {});
  const bot = (root[botNumber(sock)] ||= {});
  return fillCfg(bot[jid] ||= newCfg());
}

const idsOf = p => [p.id, p.jid, p.lid, p.phoneNumber].filter(Boolean).map(cleanNum).filter(Boolean);

function adminSet(meta) {
  const s = new Set();
  for (const p of meta.participants || []) {
    if (p.admin) idsOf(p).forEach(x => s.add(x));
  }
  return s;
}

function senderIds(ctx) {
  const k = ctx.msg?.key || {};
  return [...new Set([ctx.sender, cleanNum(k.participant), cleanNum(k.participantAlt)].filter(Boolean))];
}

function botIsAdmin(meta, sock) {
  const admins = adminSet(meta);
  return [botNumber(sock), cleanNum(sock.user?.lid)].filter(Boolean).some(x => admins.has(x));
}

async function metaOf(sock, jid, fresh) {
  const cache = (sock.__metaCache ||= new Map());
  const hit = cache.get(jid);
  if (!fresh && hit && Date.now() - hit.t < 30000) return hit.m;
  try {
    const m = await sock.groupMetadata(jid);
    cache.set(jid, { m, t: Date.now() });
    return m;
  } catch {
    return null;
  }
}

function getTargets(ctx, arg) {
  const ci = ctx.msg.message?.extendedTextMessage?.contextInfo || {};
  const out = new Set(ci.mentionedJid || []);
  if (ci.participant) out.add(ci.participant);
  for (const w of String(arg || "").split(/\s+/)) {
    const d = w.replace(/\D/g, "");
    if (d.length >= 7 && d.length <= 15) out.add(`${d}@s.whatsapp.net`);
  }
  return [...out];
}

// المنشن بس للأعضاء الفعليين في القروب (وبالـJID اللي واتساب عارفو)
const say = async (ctx, text, mentions = []) => {
  const ids = String(ctx.jid).endsWith("@g.us")
    ? await require("../mentions").groupMentions(ctx.sock, ctx.jid, mentions)
    : [];
  return ctx.sock.sendMessage(ctx.jid, { text, mentions: ids }, { quoted: ctx.msg });
};

function logAction(c, ctx, cmd, arg) {
  c.log.push({ t: Date.now(), by: cleanNum(ctx.sender), cmd, arg: String(arg || "").slice(0, 80) });
  if (c.log.length > LOG_KEEP) c.log.splice(0, c.log.length - LOG_KEEP);
}

/* ================= أسماء الأوامر ================= */

// كل اسم بيتحول لـ {id, key, on}. الأسماء المكررة بتتحول لنفس الأمر.
const PROT_NAMES = [
  ["الروابط", "links"], ["السبام", "spam"], ["المنشن", "mentions"], ["الصور", "image"],
  ["الفيديو", "video"], ["الصوت", "audio"], ["الملصقات", "sticker"], ["الملفات", "document"],
  ["الكلمات", "words"], ["الإضافة", "add"], ["المكالمات", "calls"],
  ["التوجيه", "forward"], ["الايموجي", "emoji"]
];

const NAMES = [
  ["طرد", "kick"], ["إزالة عضو", "kick"],
  ["حظر", "ban"], ["فك الحظر", "unban"], ["الممنوعين", "banList"], ["قائمة المحظورين", "banList"],
  ["كتم", "mute"], ["تقييد", "mute"], ["فك الكتم", "unmute"], ["إلغاء التقييد", "unmute"], ["قائمة المكتومين", "muteList"],
  ["تحذير", "warn"], ["سحب تحذير", "unwarn"], ["تحذيرات", "warns"], ["تصفير التحذيرات", "clearWarns"], ["سجل المخالفات", "warns"],
  ["ترقية", "promote"], ["رفع", "promote"], ["تعيين مشرف", "promote"],
  ["تنزيل", "demote"], ["انزال", "demote"], ["إزالة مشرف", "demote"],
  ["المشرفين", "admins"], ["قائمة المشرفين", "admins"],
  ["معلومات العضو", "memberInfo"], ["نشاط العضو", "memberAct"],
  ["قفل", "lock"], ["فتح", "open"],
  ["ترحيب", "welcome"], ["تعديل الترحيب", "welcomeText"], ["إيقاف الترحيب", "welcomeOff"], ["تشغيل الترحيب", "welcomeOn"],
  ["وداع", "bye"], ["تعديل الوداع", "byeText"], ["إيقاف الوداع", "byeOff"], ["تشغيل الوداع", "byeOn"],
  ["قوانين", "rules"], ["تعديل القوانين", "rulesText"],
  ["تثبيت", "pin"], ["إزالة التثبيت", "unpin"],
  ["مسح", "delete"], ["مسح الكل", "clearAll"], ["حذف", "delete"],
  ["رابط المجموعة", "link"], ["رابط", "link"],
  ["تغيير الاسم", "setName"], ["تغيير الوصف", "setDesc"],
  ["إحصائيات المجموعة", "groupStats"], ["معلومات المجموعة", "groupInfo"],
  ["إضافة كلمة", "wordAdd"], ["حذف كلمة", "wordDel"], ["قائمة الكلمات", "wordList"], ["تصفير الكلمات", "wordClear"],
  ["إعدادات الحماية", "protStatus"], ["إيقاف الحماية", "protAll"], ["تشغيل الحماية", "protAll"],
  ["سجل الادمن", "adminLog"], ["صلاحياتي", "myPerms"], ["إعدادات الادمن", "adminSettings"], ["صلاحيات المجموعة", "botPerms"],
  ["منشن مخفي", "hiddenTag"], ["منشن الكل", "tagall"], ["منشن", "tagall"],
  ["إحصائيات الأعضاء", "memberStats"], ["عدد الأعضاء", "count"], ["قائمة الأعضاء", "memberList"],
  ["بلاغ", "report"], ["تقرير المجموعة", "groupReport"],
  ["مانع", "anti"], ["قبول طلبات الانضمام", "acceptJoin"], ["قبول الطلبات", "acceptJoin"],
  ["رفض طلبات الانضمام", "rejectJoin"], ["رفض الطلبات", "rejectJoin"],
  ["اضافه حد", "addLimit"], ["زياده حد", "raiseLimit"],
  // أسماء القسم الجديد (مرادفات)
  ["رفع ادمن", "promote"], ["تنزيل ادمن", "demote"], ["فك كتم", "unmute"],
  ["انذار", "warn"], ["الانذارات", "warns"], ["المكتومين", "muteList"], ["المحظورين", "banList"],
  ["قائمة الادمن", "admins"], ["عدد الاعضاء", "count"], ["رسالة الترحيب", "welcomeText"],
  ["منع كلمة", "wordAdd"], ["سماح كلمة", "wordDel"]
];

// أوامر الحماية: قفل X / فتح X / حماية X، وكمان المنشن والإضافة
for (const [ar, key] of PROT_NAMES) {
  NAMES.push([`قفل ${ar}`, "prot", key, true]);
  NAMES.push([`فتح ${ar}`, "prot", key, false]);
  NAMES.push([`حماية ${ar}`, "prot", key, true]);
}
// .مانع السبام: يشغل حماية السبام (والإيقاف بـ .فتح مانع السبام)
NAMES.push(["مانع السبام", "prot", "spam", true]);
NAMES.push(["مانع الروابط", "prot", "links", true]);
NAMES.push(["مانع الروابط 1", "linkact", 1, true]);
NAMES.push(["مانع الروابط 2", "linkact", 2, true]);
NAMES.push(["مانع الروابط 3", "linkact", 3, true]);
NAMES.push(["فتح مانع السبام", "prot", "spam", false]);

const NAME_MAP = new Map();
for (const [name, id, key, on] of NAMES) {
  NAME_MAP.set(normAr(name), { id, key, on });
}
const NAME_KEYS = [...NAME_MAP.keys()].sort((a, b) => b.split(" ").length - a.split(" ").length);

// أوامر الأدمن اللي محتاجة البوت يكون أدمن
const NEEDS_BOT = new Set(["promote", "demote", "lock", "open", "kick", "ban", "unban", "link", "delete", "clearAll",
  "pin", "unpin", "setName", "setDesc", "acceptJoin", "rejectJoin", "addLimit", "raiseLimit"]);

// اختيارات معلقة: بعد .مانع مثلاً الزول يكتب .1 أو .2 أو .3
const pending = new Map(); // "jid|sender" -> { type, exp }
const pkey = ctx => `${ctx.jid}|${ctx.sender}`;

function hasPending(ctx) {
  const p = pending.get(pkey(ctx));
  if (!p) return false;
  if (p.exp < Date.now()) { pending.delete(pkey(ctx)); return false; }
  return true;
}

function parse(ctx) {
  const t = String(ctx.text || "").trim();
  if (!PREFIX.test(t)) return null;
  const raw = t.slice(1).trim();
  if (/^\d{1,3}$/.test(normAr(raw))) {
    return hasPending(ctx) ? { id: "digit", arg: normAr(raw) } : null;
  }
  const parts = raw.split(/\s+/);
  for (const k of NAME_KEYS) {
    const n = k.split(" ").length;
    if (normAr(parts.slice(0, n).join(" ")) === k) {
      const m = NAME_MAP.get(k);
      // نحافظ على أسطر النص (عشان رسالة الترحيب تطلع بنفس ترتيب الأدمن)
      let rest = raw;
      for (let i = 0; i < n; i++) rest = rest.replace(/^\s*\S+/, "");
      return { id: m.id, key: m.key, on: m.on, name: k, arg: rest.trim() };
    }
  }
  return null;
}

/* ================= المراقبة (الحماية + الكتم + المانع) ================= */

const spamLog = new Map(); // "jid|id" -> [timestamps]

function isSpam(jid, id) {
  const key = `${jid}|${id}`;
  const now = Date.now();
  const list = (spamLog.get(key) || []).filter(t => now - t < SPAM_WINDOW);
  list.push(now);
  spamLog.set(key, list);
  if (spamLog.size > 3000) spamLog.clear();
  return list.length >= SPAM_LIMIT;
}

const MEDIA_TYPES = {
  imageMessage: "image", videoMessage: "video", audioMessage: "audio",
  stickerMessage: "sticker", documentMessage: "document"
};

// يرجع سبب المخالفة، أو null لو الرسالة سليمة
const EMOJI_LIMIT = 6; // أكتر من كدا في الرسالة = سبام إيموجي

function violationOf(ctx, c) {
  const text = String(ctx.text || "");
  const msg = ctx.msg.message || {};
  const jid = ctx.jid;
  const ids = senderIds(ctx);

  const spam = (c.prot.spam || c.antiMode) ? isSpam(jid, ids[0] || ctx.sender) : false;
  if (c.prot.links && LINK_RE.test(text)) return "links";
  if (c.prot.spam && spam) return "spam";
  if (c.antiMode && (LINK_RE.test(text) || spam)) return "anti";

  const ci = msg.extendedTextMessage?.contextInfo || {};
  if (c.prot.mentions && (ci.mentionedJid || []).length) return "mentions";

  // التوجيه: أي رسالة معاد توجيهها (الحقل isForwarded في contextInfo)
  const anyCi = Object.values(msg).map(v => v?.contextInfo).find(Boolean) || {};
  if (c.prot.forward && (anyCi.isForwarded || anyCi.forwardingScore > 0)) return "forward";

  // الايموجي: لو الرسالة فيها أكتر من حد الإيموجي المسموح
  if (c.prot.emoji && (text.match(/\p{Extended_Pictographic}/gu) || []).length >= EMOJI_LIMIT) return "emoji";

  for (const [k, kind] of Object.entries(MEDIA_TYPES)) {
    if (msg[k] && c.prot[kind]) return kind;
  }

  if (c.prot.words && c.words.length) {
    const low = text.toLowerCase();
    if (c.words.some(w => w && low.includes(w))) return "words";
  }
  return null;
}

async function moderate(ctx) {
  const { sock, jid, msg } = ctx;
  if (!jid.endsWith("@g.us") || msg.key.fromMe) return;

  const raw = peek(sock, jid);
  if (!raw) return;
  const c = fillCfg(raw);

  // المكتوم: نحذف رسالتو فوراً من غير ما نستنى بيانات القروب (الأدمن ما بيتكتم أصلاً)
  if (!ctx.isAdmin && (c.muted || []).length && senderIds(ctx).some(x => c.muted.includes(x))) {
    await sock.sendMessage(jid, { delete: msg.key }).catch(() => {});
    return;
  }

  const anyProt = Object.values(c.prot || {}).some(Boolean);
  if (!c.antiMode && !(c.muted && c.muted.length) && !anyProt && !(c.words && c.words.length)) return;

  const meta = await metaOf(sock, jid, false);
  if (!meta) return;

  const ids = senderIds(ctx);
  if (ctx.isAdmin || ids.some(x => adminSet(meta).has(x))) return;
  if (!botIsAdmin(meta, sock)) return;

  const who = msg.key.participant || `${ctx.sender}@s.whatsapp.net`;
  const del = () => sock.sendMessage(jid, { delete: msg.key });

  // المكتومين: نحذف أي رسالة ليهم
  if (ids.some(x => (c.muted || []).includes(x))) {
    await del();
    return;
  }

  const reason = violationOf(ctx, c);
  if (!reason) return;

  await del();

  // مانع الروابط: إجراء مختار (1 تحذير، 2 طرد، 3 كتم)
  if (reason === "links" && (c.linkAction === 2 || c.linkAction === 3)) {
    const k = ids[0] || cleanNum(who);
    let action;
    if (c.linkAction === 2) {
      await sock.groupParticipantsUpdate(jid, [who], "remove");
      action = "حذف الرسالة وطرد المرسل";
    } else {
      c.muted = [...new Set([...(c.muted || []), k])];
      save();
      action = "حذف الرسالة وكتم المستخدم";
    }
    await sock.sendMessage(jid, {
      text: card("مانع الروابط 🔗", [
        field("المرسل", "👤", tag(who)),
        field("الإجراء", "⚙️", action),
        field("السبب", "📌", "ارسل رابط"),
      ]),
      mentions: [who]
    });
    return;
  }

  if (c.antiMode === 2) {
    await sock.groupParticipantsUpdate(jid, [who], "remove");
    await sock.sendMessage(jid, {
      text: `🚫 تم طرد ${tag(who)} بسبب مخالفة في القروب.`,
      mentions: [who]
    });
    return;
  }

  // الباقي: تحذير، وعند 3 تحذيرات يتطرد
  const key = ids[0] || cleanNum(who);
  const n = (c.warns[key] = (c.warns[key] || 0) + 1);
  if (n >= MAX_WARNS) {
    delete c.warns[key];
    save();
    await sock.groupParticipantsUpdate(jid, [who], "remove");
    await sock.sendMessage(jid, {
      text: `🚫 ${tag(who)} وصل ${MAX_WARNS} تحذيرات وتم طرده.`,
      mentions: [who]
    });
    return;
  }
  save();
  await sock.sendMessage(jid, {
    text: card("تحذير ⚠️", [
      field("المرسل", "👤", tag(who)),
      field("العدد", "🔢", `${n}/${MAX_WARNS}`),
      field("السبب", "📌", reason === "links" ? "ارسل رابط" : `مخالفة (${reason})`),
    ]),
    mentions: [who]
  });
}

/* ================= الترحيب والوداع + طلبات الانضمام ================= */

// قالب الترحيب الافتراضي (الأدمن يقدر يغيرو بـ .ترحيب نص)
const DEFAULT_WELCOME = [
  "━━ ╼╃ ⌬〔 اهلا وسهلا 〕⌬ ╾✦ ━━",
  "",
  "✦ نورتنا يا بطل في مملكة الانمي ✦",
  "",
  "👋 اهلاً @user",
  "🏯 انضممت لـ : [ {group} ]",
  "⚔️ رتبتك : عضو جديد - اوتاكو",
  "",
  "━━ ╼╃ ⌬〔 قوانين المملكة 〕⌬ ╾✦ ━━",
  "> 1 - ممنوع السب والشتم",
  "> 2 - ممنوع الحرق بدون تنبيه",
  "> 3 - ممنوع الروابط والخاص",
  "> 4 - احترم الكل، الكل يحترمك",
  "> 5 - تفاعل وشارك، لا تكون شبح 👻",
  "",
  "━━ ╼╃ ⌬〔 عرف بنفسك 〕⌬ ╾✦ ━━",
  "> ├─ اسمك :",
  "> ├─ عمرك :",
  "> ├─ انميك المفضل :",
  "> ├─ شخصيتك المفضلة :",
  "> └─ من وين :",
  "",
  "━━ ╼╃ ⌬〔 اوامر مهمة 〕⌬ ╾✦ ━━",
  "> .القوانين - عشان تعرف القوانين",
  "> .الاقسام - عشان تشوف الاقسام",
  "> .حزمة - عشان تاخد استيكرات",
  "",
  "╾❖ ━━ 𝐑𝐈𝐂𝐎 • 𝐁𝐎𝐓 ━━ ❖╼",
  "✦ استمتع، واهلا بيك في عائلتنا ✦",
].join("\n");
const DEFAULT_BYE = "الله معاك يا @user 🤍 ربنا يحفظك";

function fill(text, jid, group) {
  return String(text).replace(/@user/g, tag(jid)).replace(/\{group\}/g, group || "القروب");
}

async function checkJoinRequests(sock) {
  const all = global.db?.rico?.[botNumber(sock)];
  if (!all) return;

  for (const [jid, c] of Object.entries(all)) {
    if (!c.joinAccept && !c.joinReject) continue;
    try {
      const list = await sock.groupRequestParticipantsList(jid);
      const jids = list.map(r => r.jid || r.phone_number).filter(Boolean);
      const n = jids.length;
      if (!n) continue;

      if (c.joinAccept && n >= c.joinAccept) {
        await sock.groupRequestParticipantsUpdate(jid, jids, "approve");
        await sock.sendMessage(jid, { text: `✅ تم قبول ${n} طلب انضمام.` });
      } else if (c.joinReject && n >= c.joinReject) {
        await sock.groupRequestParticipantsUpdate(jid, jids, "reject");
        await sock.sendMessage(jid, { text: `❌ تم رفض ${n} طلب انضمام.` });
      }
    } catch {
      // البوت مش أدمن أو طلع من القروب، نتجاهل
    }
  }
}

// بنربط الأحداث أول مرة البوت يشوف رسالة بعد التشغيل
function hook(sock) {
  if (sock.__adminHooked) return;
  sock.__adminHooked = true;

  sock.ev.on("group-participants.update", async ev => {
    try {
      const c = peek(sock, ev.id);
      if (!c) return;

      const isAdd = ev.action === "add";
      const isLeave = ev.action === "remove";

      // المحظورين: لو رجعوا يتطردوا تاني
      if (isAdd && Array.isArray(c.banned) && c.banned.length) {
        const back = (ev.participants || []).map(p => (typeof p === "string" ? p : p.id || p.phoneNumber)).filter(Boolean);
        const bad = back.filter(j => c.banned.includes(cleanNum(j)));
        if (bad.length) await sock.groupParticipantsUpdate(ev.id, bad, "remove").catch(() => {});
      }

      if (!(isAdd && c.welcome?.on) && !(isLeave && c.bye?.on)) return;

      const meta = await metaOf(sock, ev.id, true);
      const subject = meta?.subject;
      const list = (ev.participants || [])
        .map(p => (typeof p === "string" ? p : p.id || p.phoneNumber))
        .filter(Boolean);

      for (const jid of list) {
        const tpl = isAdd ? c.welcome.text || DEFAULT_WELCOME : c.bye.text || DEFAULT_BYE;
        const text = fill(tpl, jid, subject);
        // الترحيب بصورة العضو الجديد (لو مخفية، بنرسل نص بس)
        const pic = isAdd
          ? await Promise.race([
              sock.profilePictureUrl(jid, "image").catch(() => null),
              new Promise(r => setTimeout(() => r(null), 4000)),
            ])
          : null;
        if (pic) await sock.sendMessage(ev.id, { image: { url: pic }, caption: text, mentions: [jid] });
        else await sock.sendMessage(ev.id, { text, mentions: [jid] });
      }
    } catch (e) {
      console.error("ADMIN EVENT ERROR", e.message);
    }
  });

  // المكالمات: لو فيه قروب قافل المكالمات، نرفض أي مكالمة واردة
  sock.ev.on("call", async calls => {
    try {
      const blocked = Object.values(global.db?.rico?.[botNumber(sock)] || {}).some(c => c?.prot?.calls);
      if (!blocked) return;
      for (const call of calls || []) {
        if (call.status === "offer") await sock.rejectCall(call.id, call.from).catch(() => {});
      }
    } catch (e) {
      console.error("ADMIN CALL ERROR", e.message);
    }
  });

  const timer = setInterval(() => checkJoinRequests(sock).catch(() => {}), JOIN_CHECK_MS);
  if (timer.unref) timer.unref();
  sock.ev.on("connection.update", u => {
    if (u.connection === "close") clearInterval(timer);
  });
}

/* ================= تنفيذ الأوامر ================= */

const isOn = s => /^(?:تشغيل|on)$/i.test(s);
const isOff = s => /^(?:ايقاف|إيقاف|off)$/i.test(s);

const ANTI_NAMES = {
  1: "حذف الرسالة وتحذير العضو",
  2: "حذف الرسالة وازالة العضو",
  3: "تحذير فقط"
};

const PROT_LABELS = {
  links: "الروابط", spam: "السبام", mentions: "المنشن", image: "الصور", video: "الفيديو",
  audio: "الصوت", sticker: "الملصقات", document: "الملفات", words: "الكلمات", add: "الإضافة", calls: "المكالمات", forward: "التوجيه", emoji: "الايموجي"
};

function protStatusText(c) {
  return Object.entries(PROT_LABELS)
    .map(([k, label]) => `${c.prot[k] ? "🔒" : "🔓"} ${label}`)
    .join("\n");
}

/* ================= الإضافة ================= */

// main.js بيستدعيها لكل رسالة في القروب (الحماية والكتم والمانع)
global.ricoModerate = ctx => { hook(ctx.sock); return moderate(ctx); };

// الأسماء اللي بتظهر في قائمة .اوامر (الأوامر دي كلها متوصلة للكود)
const ALL_NAMES = [...new Set(NAMES.map(n => n[0]))];


async function runAdmin(ctx, exec) {
  const p = parse(ctx);
  if (!p) return;
  const { sock, jid } = ctx;

  if (!jid.endsWith("@g.us")) {
    return ctx.reply("الأمر دا شغال في القروبات بس 👥");
  }
  if (settingsOf(sock).mode === "private" && !ctx.isAdmin) return;

  const meta = await metaOf(sock, jid, true);
  if (!meta) return ctx.reply("ما قدرت أقرأ بيانات القروب، جرب تاني.");

  const admins = adminSet(meta);
  const allowed = ctx.isAdmin || senderIds(ctx).some(x => admins.has(x));
  if (!allowed) return ctx.reply("الأمر دا للأدمن بس 🔒");

  if (NEEDS_BOT.has(p.id) && !botIsAdmin(meta, sock)) {
    return ctx.reply("خلّيني أدمن في القروب أول عشان أنفذ الأمر دا 🙏");
  }

  const c = cfg(sock, jid);
  try {
    await exec(ctx, p, meta, c);
    if (p.id !== "digit") {
      logAction(c, ctx, p.name || p.id, p.arg);
      save();
    }
  } catch (e) {
    console.error("ADMIN ERROR", p.id, e.message);
    await ctx.reply("حصل خطأ، اتأكد إني أدمن وجرب تاني.").catch(() => {});
  }
}

module.exports = { ALL_NAMES, ANTI_NAMES, DEFAULT_BYE, DEFAULT_WELCOME, JOIN_CHECK_MS, LINE, LINK_RE, LOG_KEEP, MAX_WARNS, MEDIA_TYPES, NAMES, NAME_KEYS, NAME_MAP, NEEDS_BOT, PENDING_MS, PREFIX, PROT_LABELS, PROT_NAMES, SPAM_LIMIT, SPAM_WINDOW, adminSet, botIsAdmin, botNumber, cfg, checkJoinRequests, cleanNum, fill, fillCfg, getTargets, hasPending, hook, idsOf, isOff, isOn, isSpam, logAction, metaOf, moderate, newCfg, normAr, panel, parse, peek, pending, pkey, protStatusText, save, say, senderIds, settingsOf, spamLog, tag, violationOf, runAdmin };
