// plugins/admin/settings.js — إعدادات القروب والحماية والترحيب والكلمات والانضمام
const { card, field } = require("../../lib/style");
const S = require("../../lib/admin/shared");
const { ALL_NAMES, ANTI_NAMES, DEFAULT_BYE, DEFAULT_WELCOME, JOIN_CHECK_MS, LINE, LINK_RE, LOG_KEEP, MAX_WARNS, MEDIA_TYPES, NAMES, NAME_KEYS, NAME_MAP, NEEDS_BOT, PENDING_MS, PREFIX, PROT_LABELS, PROT_NAMES, SPAM_LIMIT, SPAM_WINDOW, adminSet, botIsAdmin, botNumber, cfg, checkJoinRequests, cleanNum, fill, fillCfg, getTargets, hasPending, hook, idsOf, isOff, isOn, isSpam, logAction, metaOf, moderate, newCfg, normAr, panel, parse, peek, pending, pkey, protStatusText, save, say, senderIds, settingsOf, spamLog, tag, violationOf, runAdmin } = S;

const MEMBER_IDS = new Set(["kick", "ban", "unban", "banList", "mute", "unmute", "muteList", "warn", "unwarn", "warns", "clearWarns", "promote", "demote", "admins", "memberInfo", "memberAct"]);

async function execSettings(ctx, p, meta, c) {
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
    /* ---- القروب ---- */
    case "lock":
      await sock.groupSettingUpdate(jid, "announcement");
      return ctx.reply("🔒 تم قفل القروب، الأدمن بس يقدر يرسل.");

    case "open":
      await sock.groupSettingUpdate(jid, "not_announcement");
      return ctx.reply("🔓 تم فتح القروب، الكل يقدر يرسل.");

    case "linkact": {
      const act = Number(p.key);
      c.linkAction = act;
      c.prot.links = true;
      save();
      const names = { 1: "حذف الرسالة وتحذير المرسل", 2: "حذف الرسالة وطرد المرسل", 3: "حذف الرسالة وكتم المستخدم" };
      return ctx.reply(card("مانع الروابط 🔗", [field("الإجراء", "⚙️", names[act] || "غير معروف")]));
    }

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
        slot.text = arg.slice(0, 1500);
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
      slot.text = arg.slice(0, 1500);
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
      return sock.sendMessage(jid, { text: "​", mentions: await require("../../lib/mentions").groupMentions(sock, jid, members) }, { quoted: ctx.msg });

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

module.exports = {
  name: "admin-settings",
  category: "admins",
  commands: [...new Set(NAMES.filter(n => !MEMBER_IDS.has(n[1])).map(n => n[0]))],
  match(text, ctx) {
    hook(ctx.sock);
    const p = parse(ctx);
    return !!p && !MEMBER_IDS.has(p.id);
  },
  run: ctx => runAdmin(ctx, execSettings)
};
