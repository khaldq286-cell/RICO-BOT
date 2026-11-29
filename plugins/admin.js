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
    prot: { links: false, spam: false, mentions: false, image: false, video: false, audio: false, sticker: false, document: false, words: false, add: false, calls: false },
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

const say = (ctx, text, mentions = []) =>
  ctx.sock.sendMessage(ctx.jid, { text, mentions }, { quoted: ctx.msg });

function logAction(c, ctx, cmd, arg) {
  c.log.push({ t: Date.now(), by: cleanNum(ctx.sender), cmd, arg: String(arg || "").slice(0, 80) });
  if (c.log.length > LOG_KEEP) c.log.splice(0, c.log.length - LOG_KEEP);
}

/* ================= أسماء الأوامر ================= */

// كل اسم بيتحول لـ {id, key, on}. الأسماء المكررة بتتحول لنفس الأمر.
const PROT_NAMES = [
  ["الروابط", "links"], ["السبام", "spam"], ["المنشن", "mentions"], ["الصور", "image"],
  ["الفيديو", "video"], ["الصوت", "audio"], ["الملصقات", "sticker"], ["الملفات", "document"],
  ["الكلمات", "words"], ["الإضافة", "add"], ["المكالمات", "calls"]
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
  ["حماية", "protStatus"], ["إعدادات الحماية", "protStatus"], ["إيقاف الحماية", "protAll"], ["تشغيل الحماية", "protAll"],
  ["سجل الادمن", "adminLog"], ["صلاحياتي", "myPerms"], ["إعدادات الادمن", "adminSettings"], ["صلاحيات المجموعة", "botPerms"],
  ["منشن مخفي", "hiddenTag"], ["منشن الكل", "tagall"], ["منشن", "tagall"],
  ["إحصائيات الأعضاء", "memberStats"], ["عدد الأعضاء", "count"], ["قائمة الأعضاء", "memberList"],
  ["بلاغ", "report"], ["تقرير المجموعة", "groupReport"],
  ["مانع", "anti"], ["قبول طلبات الانضمام", "acceptJoin"], ["قبول الطلبات", "acceptJoin"],
  ["رفض طلبات الانضمام", "rejectJoin"], ["رفض الطلبات", "rejectJoin"],
  ["اضافه حد", "addLimit"], ["زياده حد", "raiseLimit"]
];

// أوامر الحماية: قفل X / فتح X / حماية X، وكمان المنشن والإضافة
for (const [ar, key] of PROT_NAMES) {
  NAMES.push([`قفل ${ar}`, "prot", key, true]);
  NAMES.push([`فتح ${ar}`, "prot", key, false]);
  NAMES.push([`حماية ${ar}`, "prot", key, true]);
}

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
      return { id: m.id, key: m.key, on: m.on, name: k, arg: parts.slice(n).join(" ").trim() };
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
    text: `⚠️ ${tag(who)} تحذير ${n}/${MAX_WARNS}: مخالفة (${reason}) في القروب.`,
    mentions: [who]
  });
}

/* ================= الترحيب والوداع + طلبات الانضمام ================= */

const DEFAULT_WELCOME = "نورتنا يا @user 🌹 حبابك في {group}";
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
        await sock.sendMessage(ev.id, { text: fill(tpl, jid, subject), mentions: [jid] });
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
  audio: "الصوت", sticker: "الملصقات", document: "الملفات", words: "الكلمات", add: "الإضافة", calls: "المكالمات"
};

function protStatusText(c) {
  return Object.entries(PROT_LABELS)
    .map(([k, label]) => `${c.prot[k] ? "🔒" : "🔓"} ${label}`)
    .join("\n");
}

async function execute(ctx, p, meta, c) {
  const { sock, jid } = ctx;
  const arg = p.arg;
  // المنشن لازم يكون برقم الهاتف، مش LID، عشان واتساب يعرض الاسم صح
  const members = (meta.participants || []).map(p => p.phoneNumber || p.id).filter(Boolean);
  const adminNums = new Set();
  for (const pp of meta.participants || []) if (pp.admin) idsOf(pp).forEach(x => adminNums.add(x));
  const isAdm = m => adminNums.has(cleanNum(m));
  const admins = members.filter(isAdm);
  const nonAdmins = members.filter(m => !isAdm(m));

  switch (p.id) {
    case "digit": {
      const n = Number(arg);
      const key = pkey(ctx);
      const pd = pending.get(key);

      if (pd.type === "anti") {
        if (n < 1 || n > 3) return ctx.reply("اختار .1 أو .2 أو .3");
        c.antiMode = n;
        pending.delete(key);
        save();
        return ctx.reply(`✅ تم تفعيل المانع: ${ANTI_NAMES[n]}`);
      }
      if (n < 1 || n > 1000) return ctx.reply("الحد لازم يكون بين 1 و 1000");
      if (pd.type === "joinAccept") {
        c.joinAccept = n;
        pending.delete(key);
        save();
        return ctx.reply(`✅ بقبل طلبات الانضمام لما توصل ${n} طلب.`);
      }
      c.joinReject = n;
      pending.delete(key);
      save();
      return ctx.reply(`✅ برفض طلبات الانضمام لما توصل ${n} طلب.`);
    }

    /* ---- الأعضاء ---- */
    case "kick": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      const res = await sock.groupParticipantsUpdate(jid, targets, "remove");
      const okCount = (res || []).filter(r => String(r.status) === "200").length;
      if (!okCount) return ctx.reply("ما قدرت أطرد العضو، تأكد إن البوت أدمن وإن العضو مش أدمن 🙏");
      const by = ctx.msg.key.participant || `${ctx.sender}@s.whatsapp.net`;
      return say(ctx, `🚫 تم طرد ${targets.map(tag).join(" ")} من القروب بواسطة ${tag(by)}`, [...targets, by]);
    }

    case "ban": {
      const targets = getTargets(ctx, arg).map(cleanNum);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      c.banned = [...new Set([...c.banned, ...targets])];
      save();
      const jids = targets.map(n => `${n}@s.whatsapp.net`);
      await sock.groupParticipantsUpdate(jid, jids, "remove").catch(() => {});
      return say(ctx, `⛔ تم حظر ${jids.map(tag).join(" ")} من القروب.`, jids);
    }

    case "unban": {
      const targets = getTargets(ctx, arg).map(cleanNum);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      c.banned = c.banned.filter(n => !targets.includes(n));
      save();
      return ctx.reply("✅ تم فك الحظر، يقدر يرجع بالرابط أو بالإضافة.");
    }

    case "banList":
      if (!c.banned.length) return ctx.reply("ما في زول محظور.");
      return say(ctx, panel("المحظورين", c.banned.map((n, i) => `${i + 1}. ${tag(n)}`).join("\n")),
        c.banned.map(n => `${n}@s.whatsapp.net`));

    case "mute": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      const nums = targets.map(cleanNum);
      for (const n of nums) if (!c.muted.includes(n)) c.muted.push(n);
      save();
      return say(ctx, `🔇 تم كتم ${targets.map(tag).join(" ")}، رسايلو بتتحذف.`, targets);
    }

    case "unmute": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      const nums = targets.map(cleanNum);
      c.muted = c.muted.filter(n => !nums.includes(n));
      save();
      return say(ctx, `🔊 تم فك الكتم عن ${targets.map(tag).join(" ")}`, targets);
    }

    case "muteList":
      if (!c.muted.length) return ctx.reply("ما في زول مكتوم.");
      return say(ctx, panel("المكتومين", c.muted.map((n, i) => `${i + 1}. ${tag(n)}`).join("\n")),
        c.muted.map(n => `${n}@s.whatsapp.net`));

    case "warn": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      for (const t of targets) {
        const n = cleanNum(t);
        c.warns[n] = (c.warns[n] || 0) + 1;
        if (c.warns[n] >= MAX_WARNS) {
          delete c.warns[n];
          await sock.groupParticipantsUpdate(jid, [t], "remove").catch(() => {});
          await say(ctx, `🚫 ${tag(t)} وصل ${MAX_WARNS} تحذيرات وتم طرده.`, [t]);
        } else {
          await say(ctx, `⚠️ ${tag(t)} تحذير ${c.warns[n]}/${MAX_WARNS}.`, [t]);
        }
      }
      save();
      return;
    }

    case "unwarn": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      for (const t of targets) {
        const n = cleanNum(t);
        if (c.warns[n]) c.warns[n] -= 1;
        if (c.warns[n] <= 0) delete c.warns[n];
      }
      save();
      return say(ctx, `✅ تم سحب تحذير من ${targets.map(tag).join(" ")}`, targets);
    }

    case "warns": {
      const targets = getTargets(ctx, arg);
      if (targets.length) {
        const lines = targets.map(t => `⦂ ${tag(t)}: ${c.warns[cleanNum(t)] || 0}/${MAX_WARNS}`).join("\n");
        return say(ctx, `*⚠️ التحذيرات*\n${LINE}\n${lines}`, targets);
      }
      const entries = Object.entries(c.warns);
      if (!entries.length) return ctx.reply("ما في زول عندو تحذيرات 👌");
      const jids = entries.map(([n]) => `${n}@s.whatsapp.net`);
      const lines = entries.map(([n, v]) => `⦂ @${n}: ${v}/${MAX_WARNS}`).join("\n");
      return say(ctx, `*⚠️ التحذيرات*\n${LINE}\n${lines}`, jids);
    }

    case "clearWarns": {
      const targets = getTargets(ctx, arg).map(cleanNum);
      if (targets.length) targets.forEach(n => delete c.warns[n]);
      else c.warns = {};
      save();
      return ctx.reply("✅ تم تصفير التحذيرات.");
    }

    case "promote":
    case "demote": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      await sock.groupParticipantsUpdate(jid, targets, p.id);
      const word = p.id === "promote" ? "ترقية لأدمن 👑" : "إنزال من الإدارة ⬇️";
      return say(ctx, `✅ تم ${word}: ${targets.map(tag).join(" ")}`, targets);
    }

    case "admins":
      return say(ctx, `*👑 مشرفين القروب (${admins.length})*\n${LINE}\n` +
        admins.map(m => `⦂ ${tag(m)}`).join("\n"), admins);

    case "memberInfo": {
      const [t] = getTargets(ctx, arg);
      const target = t || `${cleanNum(ctx.sender)}@s.whatsapp.net`;
      const n = cleanNum(target);
      const act = global.db?.groupExtra?.[botNumber(sock)]?.[jid]?.act?.[n] || 0;
      return say(ctx, panel("معلومات العضو",
        `العضو: ${tag(target)}\n` +
        `الدور: ${isAdm(target) ? "أدمن 👑" : "عضو"}\n` +
        `التحذيرات: ${c.warns[n] || 0}/${MAX_WARNS}\n` +
        `مكتوم: ${c.muted.includes(n) ? "أيوه" : "لا"}\n` +
        `محظور: ${c.banned.includes(n) ? "أيوه" : "لا"}\n` +
        `الرسايل: ${act}`), [target]);
    }

    case "memberAct": {
      const [t] = getTargets(ctx, arg);
      const target = t || `${cleanNum(ctx.sender)}@s.whatsapp.net`;
      const act = global.db?.groupExtra?.[botNumber(sock)]?.[jid]?.act?.[cleanNum(target)] || 0;
      return say(ctx, `📊 نشاط ${tag(target)}: ${act} رسالة`, [target]);
    }

    /* ---- القروب ---- */
    case "lock":
      await sock.groupSettingUpdate(jid, "announcement");
      return ctx.reply("🔒 تم قفل القروب، الأدمن بس يقدر يرسل.");

    case "open":
      await sock.groupSettingUpdate(jid, "not_announcement");
      return ctx.reply("🔓 تم فتح القروب، الكل يقدر يرسل.");

    case "prot": {
      c.prot[p.key] = !!p.on;
      save();
      return ctx.reply(`${p.on ? "🔒 تم قفل" : "🔓 تم فتح"} ${PROT_LABELS[p.key]} في القروب.`);
    }

    case "protStatus":
      return ctx.reply(panel("إعدادات الحماية", protStatusText(c)));

    case "protAll": {
      const on = p.name === "تشغيل الحماية";
      for (const k of Object.keys(c.prot)) c.prot[k] = on;
      save();
      return ctx.reply(on ? "🔒 تم تشغيل كل الحماية." : "🔓 تم إيقاف كل الحماية.");
    }

    case "anti": {
      if (isOff(arg)) {
        c.antiMode = 0;
        pending.delete(pkey(ctx));
        save();
        return ctx.reply("⛔ تم إيقاف مانع الروابط والسبام.");
      }
      pending.set(pkey(ctx), { type: "anti", exp: Date.now() + PENDING_MS });
      return ctx.reply(panel("مانع الروابط والسبام",
        `الحالة: ${c.antiMode ? ANTI_NAMES[c.antiMode] : "موقوف"}\n\n` +
        `اختار:\n` +
        `.1 ⦂ ${ANTI_NAMES[1]}\n` +
        `.2 ⦂ ${ANTI_NAMES[2]}\n` +
        `.3 ⦂ ${ANTI_NAMES[3]}\n\n` +
        `للإيقاف: .مانع ايقاف`
      ));
    }

    case "welcome":
    case "bye": {
      const slot = p.id === "welcome" ? c.welcome : c.bye;
      const label = p.id === "welcome" ? "الترحيب" : "الوداع";
      const dflt = p.id === "welcome" ? DEFAULT_WELCOME : DEFAULT_BYE;

      if (isOn(arg)) { slot.on = true; save(); return ctx.reply(`✅ تم تشغيل ${label}.`); }
      if (isOff(arg)) { slot.on = false; save(); return ctx.reply(`⛔ تم إيقاف ${label}.`); }
      if (arg) {
        slot.text = arg.slice(0, 500);
        slot.on = true;
        save();
        return ctx.reply(`✅ تم حفظ رسالة ${label} وتشغيلها.`);
      }
      return ctx.reply(panel(label,
        `الحالة: ${slot.on ? "شغال ✅" : "موقوف ⛔"}\n` +
        `الرسالة: ${slot.text || dflt}\n\n` +
        `.${p.name} تشغيل\n.${p.name} ايقاف\n.${p.name} نص الرسالة\n` +
        `(استخدم @user للمنشن و{group} لاسم القروب)`
      ));
    }

    case "welcomeText":
    case "byeText": {
      const slot = p.id === "welcomeText" ? c.welcome : c.bye;
      if (!arg) return ctx.reply("اكتب النص الجديد بعد الأمر.");
      slot.text = arg.slice(0, 500);
      save();
      return ctx.reply("✅ تم تعديل النص.");
    }

    case "welcomeOn":
    case "welcomeOff":
    case "byeOn":
    case "byeOff": {
      const slot = p.id.startsWith("welcome") ? c.welcome : c.bye;
      slot.on = p.id.endsWith("On");
      save();
      return ctx.reply(slot.on ? "✅ تم التشغيل." : "⛔ تم الإيقاف.");
    }

    case "rules":
      return ctx.reply(panel("قوانين القروب", c.rules || "ما في قوانين مكتوبة لسة."));

    case "rulesText":
      if (!arg) return ctx.reply("اكتب القوانين بعد الأمر.");
      c.rules = arg.slice(0, 1500);
      save();
      return ctx.reply("✅ تم حفظ القوانين.");

    case "pin":
    case "unpin": {
      const ci = ctx.msg.message?.extendedTextMessage?.contextInfo;
      if (!ci?.stanzaId) return ctx.reply("رد على الرسالة اللي تبي تثبتها.");
      const key = { remoteJid: jid, fromMe: false, id: ci.stanzaId, participant: ci.participant };
      try {
        await sock.sendMessage(jid, { pin: key, type: p.id === "pin" ? 1 : 2, time: 604800 });
      } catch (e) {
        console.error("PIN ERROR", e.message);
        return ctx.reply("ما قدرت أغير حالة التثبيت.");
      }
      return;
    }

    case "delete": {
      const mm = ctx.msg.message || {};
      const ci = mm.extendedTextMessage?.contextInfo || mm.imageMessage?.contextInfo || mm.videoMessage?.contextInfo;
      if (!ci?.stanzaId) return ctx.reply("رد على الرسالة اللي تبي تحذفها بالأمر ده.");
      const fromBot = !!ci.participant && cleanNum(ci.participant) === botNumber(sock);
      try {
        await sock.sendMessage(jid, { delete: { remoteJid: jid, fromMe: fromBot, id: ci.stanzaId, participant: ci.participant } });
      } catch (e) {
        console.error("DELETE MSG ERROR", e.message);
        return ctx.reply("ما قدرت أحذف الرسالة، تأكد إن البوت أدمن في القروب.");
      }
      return;
    }

    case "clearAll":
      return ctx.reply("واتساب ما بيسمح للبوت يمسح كل رسايل القروب. استخدم .مسح على رسالة معينة.");

    case "link": {
      const code = await sock.groupInviteCode(jid);
      return ctx.reply(`🔗 رابط القروب:\nhttps://chat.whatsapp.com/${code}`);
    }

    case "setName":
      if (!arg) return ctx.reply("اكتب الاسم الجديد بعد الأمر.");
      await sock.groupUpdateSubject(jid, arg);
      return ctx.reply("✅ تم تغيير اسم القروب.");

    case "setDesc":
      if (!arg) return ctx.reply("اكتب الوصف الجديد بعد الأمر.");
      await sock.groupUpdateDescription(jid, arg);
      return ctx.reply("✅ تم تغيير وصف القروب.");

    case "groupStats":
      return ctx.reply(panel("إحصائيات المجموعة",
        `الأعضاء: ${members.length}\nالمشرفين: ${admins.length}\n` +
        `المكتومين: ${c.muted.length}\nالمحظورين: ${c.banned.length}\n` +
        `التحذيرات: ${Object.keys(c.warns).length}\nالكلمات الممنوعة: ${c.words.length}`));

    case "groupInfo":
      return ctx.reply(panel("معلومات المجموعة",
        `الاسم: ${meta.subject || "-"}\nالوصف: ${meta.desc || "-"}\n` +
        `الأعضاء: ${members.length}\nالمشرفين: ${admins.length}`));

    /* ---- الكلمات الممنوعة ---- */
    case "wordAdd": {
      const w = arg.toLowerCase().trim();
      if (!w) return ctx.reply("اكتب الكلمة بعد الأمر.");
      if (!c.words.includes(w)) c.words.push(w);
      save();
      return ctx.reply(`✅ اتضافت الكلمة: ${w}`);
    }

    case "wordDel": {
      const w = arg.toLowerCase().trim();
      c.words = c.words.filter(x => x !== w);
      save();
      return ctx.reply("✅ تم حذف الكلمة.");
    }

    case "wordList":
      if (!c.words.length) return ctx.reply("ما في كلمات ممنوعة.");
      return ctx.reply(panel("الكلمات الممنوعة", c.words.map((w, i) => `${i + 1}. ${w}`).join("\n")));

    case "wordClear":
      c.words = [];
      save();
      return ctx.reply("✅ تم تصفير الكلمات الممنوعة.");

    /* ---- الإدارة ---- */
    case "adminLog": {
      const rows = c.log.slice(-20).reverse();
      if (!rows.length) return ctx.reply("سجل الأدمن فاضي.");
      const lines = rows.map(r => `⦂ ${new Date(r.t).toISOString().slice(11, 16)} ${tag(r.by)}: ${r.cmd}${r.arg ? " " + r.arg : ""}`).join("\n");
      return ctx.reply(panel("سجل الأدمن", lines));
    }

    case "myPerms": {
      const me = cleanNum(ctx.sender);
      return ctx.reply(panel("صلاحياتك",
        `الأدمن في القروب: ${isAdm(me) ? "أيوه" : "لا"}\n` +
        `صاحب البوت: ${ctx.isDev ? "أيوه" : "لا"}`));
    }

    case "adminSettings":
      return ctx.reply(panel("إعدادات الأدمن",
        `المانع: ${c.antiMode ? ANTI_NAMES[c.antiMode] : "موقوف"}\n` +
        `الترحيب: ${c.welcome.on ? "شغال" : "موقوف"}\n` +
        `الوداع: ${c.bye.on ? "شغال" : "موقوف"}\n` +
        `قبول الطلبات: ${c.joinAccept || "موقوف"}\n` +
        `رفض الطلبات: ${c.joinReject || "موقوف"}`));

    case "botPerms":
      return ctx.reply(panel("صلاحيات المجموعة",
        `البوت أدمن: ${botIsAdmin(meta, sock) ? "أيوه" : "لا"}\n` +
        `القروب مقفول للأدمن بس: ${meta.announce ? "أيوه" : "لا"}`));

    /* ---- منشن وأعضاء ---- */
    case "hiddenTag":
      return sock.sendMessage(jid, { text: "​", mentions: members }, { quoted: ctx.msg });

    case "tagall":
      return say(ctx, `*📢 ${arg || "نداء للكل"}*\n${LINE}\n` + members.map(m => `⦂ ${tag(m)}`).join("\n"), members);

    case "memberStats":
      return ctx.reply(panel("إحصائيات الأعضاء",
        `الكل: ${members.length}\nالمشرفين: ${admins.length}\nالعادي: ${nonAdmins.length}\n` +
        `المكتومين: ${c.muted.length}\nالمحظورين: ${c.banned.length}`));

    case "count":
      return ctx.reply(`👥 عدد الأعضاء: ${members.length}`);

    case "memberList":
      return say(ctx, `*👥 أعضاء القروب (${members.length})*\n${LINE}\n` +
        members.map(m => `⦂ ${tag(m)}`).join("\n"), members);

    case "report": {
      if (!arg) return ctx.reply("اكتب سبب البلاغ بعد الأمر.");
      c.reports.push({ t: Date.now(), by: cleanNum(ctx.sender), text: arg.slice(0, 300) });
      if (c.reports.length > LOG_KEEP) c.reports.splice(0, c.reports.length - LOG_KEEP);
      save();
      return ctx.reply("✅ تم تسجيل البلاغ.");
    }

    case "groupReport":
      return ctx.reply(panel("تقرير المجموعة",
        `الأعضاء: ${members.length} (أدمن ${admins.length})\n` +
        `المكتومين: ${c.muted.length} | المحظورين: ${c.banned.length}\n` +
        `التحذيرات: ${Object.keys(c.warns).length}\n` +
        `البلاغات: ${c.reports.length}\n` +
        `الكلمات الممنوعة: ${c.words.length}\n\n` +
        `${protStatusText(c)}`));

    /* ---- طلبات الانضمام ---- */
    case "acceptJoin": {
      if (isOff(arg)) { c.joinAccept = 0; save(); return ctx.reply("⛔ تم إيقاف قبول الطلبات التلقائي."); }
      pending.set(pkey(ctx), { type: "joinAccept", exp: Date.now() + PENDING_MS });
      return ctx.reply(panel("قبول طلبات الانضمام",
        `لما طلبات الانضمام توصل الحد، بقبلها كلها.\n` +
        `الحد الحالي: ${c.joinAccept || "موقوف"}\n\n` +
        `اختار:\n.10\n.15\n.اضافة حد 20 (حد مخصص)\n\nللإيقاف: .قبول طلبات الانضمام ايقاف`
      ));
    }

    case "rejectJoin": {
      if (isOff(arg)) { c.joinReject = 0; save(); return ctx.reply("⛔ تم إيقاف رفض الطلبات التلقائي."); }
      pending.set(pkey(ctx), { type: "joinReject", exp: Date.now() + PENDING_MS });
      return ctx.reply(panel("رفض طلبات الانضمام",
        `لما طلبات الانضمام توصل الحد، برفضها كلها.\n` +
        `الحد الحالي: ${c.joinReject || "موقوف"}\n\n` +
        `اختار:\n.30\n.50\n.زيادة الحد 80 (حد مخصص)\n\nللإيقاف: .رفض الطلبات الانضمام ايقاف`
      ));
    }

    case "addLimit":
    case "raiseLimit": {
      const n = parseInt(arg, 10);
      if (!Number.isInteger(n) || n < 1 || n > 1000) {
        return ctx.reply(`اكتب الرقم بعد الأمر، مثال: .${p.id === "addLimit" ? "اضافة حد 20" : "زيادة الحد 80"}`);
      }
      if (p.id === "addLimit") {
        c.joinAccept = n;
        save();
        return ctx.reply(`✅ بقبل طلبات الانضمام لما توصل ${n} طلب.`);
      }
      c.joinReject = n;
      save();
      return ctx.reply(`✅ برفض طلبات الانضمام لما توصل ${n} طلب.`);
    }
  }
}

/* ================= الإضافة ================= */

// main.js بيستدعيها لكل رسالة في القروب (الحماية والكتم والمانع)
global.ricoModerate = ctx => { hook(ctx.sock); return moderate(ctx); };

// الأسماء اللي بتظهر في قائمة .اوامر (الأوامر دي كلها متوصلة للكود)
const ALL_NAMES = [...new Set(NAMES.map(n => n[0]))];

module.exports = {
  name: "admin",
  category: "admins",

  commands: ALL_NAMES,

  // match هنا بيعمل مراقبة كل رسالة من غير ما يمنع باقي الـ plugins
  match(text, ctx) {
    hook(ctx.sock);
    return !!parse(ctx);
  },

  async run(ctx) {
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
      await execute(ctx, p, meta, c);
      if (p.id !== "digit") {
        logAction(c, ctx, p.name || p.id, p.arg);
        save();
      }
    } catch (e) {
      console.error("ADMIN ERROR", p.id, e.message);
      await ctx.reply("حصل خطأ، اتأكد إني أدمن وجرب تاني.").catch(() => {});
    }
  }
};
