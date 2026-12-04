// plugins/admin/members.js — أوامر الأعضاء والإشراف (طرد، حظر، كتم، تحذير، ترقية...)
const S = require("../../lib/admin/shared");
const { ALL_NAMES, ANTI_NAMES, DEFAULT_BYE, DEFAULT_WELCOME, JOIN_CHECK_MS, LINE, LINK_RE, LOG_KEEP, MAX_WARNS, MEDIA_TYPES, NAMES, NAME_KEYS, NAME_MAP, NEEDS_BOT, PENDING_MS, PREFIX, PROT_LABELS, PROT_NAMES, SPAM_LIMIT, SPAM_WINDOW, adminSet, botIsAdmin, botNumber, cfg, checkJoinRequests, cleanNum, fill, fillCfg, getTargets, hasPending, hook, idsOf, isOff, isOn, isSpam, logAction, metaOf, moderate, newCfg, normAr, panel, parse, peek, pending, pkey, protStatusText, save, say, senderIds, settingsOf, spamLog, tag, violationOf, runAdmin } = S;

// سيد البوت وأرقام الأدمن العامة (من RICO_ADMIN_NUMBERS) ما بتنكتم أبداً
const PROTECTED = new Set(
  [...String(process.env.RICO_ADMIN_NUMBERS || "").split(/[,\s]+/), "24926041710"].map(cleanNum).filter(Boolean)
);

const MEMBER_IDS = new Set(["kick", "ban", "unban", "banList", "mute", "unmute", "muteList", "warn", "unwarn", "warns", "clearWarns", "promote", "demote", "admins", "memberInfo", "memberAct"]);

// يحول الهدف للـJID اللي القروب عارفو (الرقم أو LID) عشان الطرد والكتم يشتغلو
function resolveAll(meta, targets) {
  const byNum = new Map();
  for (const p of meta.participants || []) for (const x of idsOf(p)) byNum.set(x, p.id);
  return [...new Set(targets.map(t => byNum.get(cleanNum(t)) || t))];
}

// كل الأرقام اللي ممكن تجي في الرسايل للعضو (رقم وLID) عشان الكتم يطابق
function memberNums(meta, targets) {
  const out = new Set();
  for (const t of resolveAll(meta, targets)) {
    out.add(cleanNum(t));
    const p = (meta.participants || []).find(x => x.id === t);
    if (p) idsOf(p).forEach(x => out.add(x));
  }
  return [...out].filter(Boolean);
}

async function execMembers(ctx, p, meta, c) {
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
    case "kick": {
      const targets = resolveAll(meta, getTargets(ctx, arg));
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      // نطرد، ونتأكد من القروب نفسو. لو لسه موجود نعيد المحاولة مرة وحدة قبل ما نقول فشل
      let pending = targets;
      for (let attempt = 1; attempt <= 2 && pending.length; attempt++) {
        try {
          await sock.groupParticipantsUpdate(jid, pending, "remove");
        } catch (e) {
          console.error("KICK ERROR", e.message);
          if (attempt === 2) return ctx.reply(`ما قدرت أطرد العضو: ${e.message}`);
        }
        await new Promise(r => setTimeout(r, 1500));
        const cur = await sock.groupMetadata(jid).catch(() => null);
        if (cur) pending = pending.filter(t => (cur.participants || []).some(p => p.id === t || idsOf(p).includes(cleanNum(t))));
        else pending = [];
      }
      if (pending.length) return ctx.reply("ما قدرت أطرد العضو، تأكد إن البوت أدمن وإن العضو مش أدمن 🙏");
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
      // ما بنكتم الأدمن، ولا البوت نفسو، ولا سيد البوت
      const admins = adminSet(meta);
      const botNum = botNumber(sock);
      const blocked = [];
      const allowed = [];
      for (const t of targets) {
        const n = cleanNum(t);
        if (n === botNum || PROTECTED.has(n)) blocked.push({ jid: t, why: n === botNum ? "me" : "owner" });
        else if (admins.has(n)) blocked.push({ jid: t, why: "admin" });
        else allowed.push(t);
      }
      if (allowed.length) {
        for (const n of memberNums(meta, allowed)) if (!c.muted.includes(n)) c.muted.push(n);
        save();
      }
      const lines = [];
      if (allowed.length) lines.push(`🔇 تم كتم ${allowed.map(tag).join(" ")}، رسايلو بتتحذف.`);
      for (const b of blocked) {
        if (b.why === "me") lines.push(`🙂 ما بقدر أكتم نفسي يا ${tag(b.jid)}`);
        else if (b.why === "owner") lines.push(`🙂 ما بقدر أكتم سيد البوت ${tag(b.jid)}`);
        else lines.push(`🙂 ما بقدر أكتم أدمن ${tag(b.jid)}`);
      }
      return say(ctx, lines.join("\n"), [...allowed, ...blocked.map(b => b.jid)]);
    }

    case "unmute": {
      const targets = getTargets(ctx, arg);
      if (!targets.length) return ctx.reply("منشن العضو أو رد على رسالتو.");
      const nums = memberNums(meta, targets);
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

  }
}

module.exports = {
  name: "admin-members",
  category: "admins",
  commands: [...new Set(NAMES.filter(n => MEMBER_IDS.has(n[1])).map(n => n[0]))],
  match(text, ctx) {
    hook(ctx.sock);
    const p = parse(ctx);
    return !!p && MEMBER_IDS.has(p.id);
  },
  run: ctx => runAdmin(ctx, execMembers)
};
